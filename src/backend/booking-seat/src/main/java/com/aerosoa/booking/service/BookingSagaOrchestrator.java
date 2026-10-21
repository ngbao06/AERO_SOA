package com.aerosoa.booking.service;

import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import com.aerosoa.booking.model.entity.SagaInstanceState;
import com.aerosoa.booking.model.entity.SagaStepHistory;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.PaymentMethod;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingInboxRepository;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Consumer;

@Slf4j
@Service
public class BookingSagaOrchestrator {
    private static final String PRODUCER = "booking-seat-service";

    private final BookingRepository bookingRepository;
    private final SeatRepository seatRepository;
    private final TicketRepository ticketRepository;
    private final SagaInstanceStateRepository sagaRepository;
    private final BookingOutboxRepository outboxRepository;
    private final BookingInboxRepository inboxRepository;
    private final SeatLockManager seatLockManager;
    private final TicketQrCodeService ticketQrCodeService;
    private final ObjectMapper objectMapper;
    private final PaymentMethod configuredPaymentMethod;

    public BookingSagaOrchestrator(BookingRepository bookingRepository,
                                   SeatRepository seatRepository,
                                   TicketRepository ticketRepository,
                                   SagaInstanceStateRepository sagaRepository,
                                   BookingOutboxRepository outboxRepository,
                                   BookingInboxRepository inboxRepository,
                                   SeatLockManager seatLockManager,
                                   TicketQrCodeService ticketQrCodeService,
                                   ObjectMapper objectMapper,
                                   @Value("${booking.saga.payment-method}") PaymentMethod configuredPaymentMethod) {
        this.bookingRepository = bookingRepository;
        this.seatRepository = seatRepository;
        this.ticketRepository = ticketRepository;
        this.sagaRepository = sagaRepository;
        this.outboxRepository = outboxRepository;
        this.inboxRepository = inboxRepository;
        this.seatLockManager = seatLockManager;
        this.ticketQrCodeService = ticketQrCodeService;
        this.objectMapper = objectMapper;
        this.configuredPaymentMethod = Objects.requireNonNull(configuredPaymentMethod,
                "booking.saga.payment-method (BOOKING_SAGA_PAYMENT_METHOD) is required; "
                        + "expected BANK_TRANSFER, VNPAY or MOMO");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void start(Booking booking, UUID seatLockOwner, List<Seat> lockedSeats,
                      String voucherCode) {
        Instant now = Instant.now();
        Map<String, Object> seatPayload = new LinkedHashMap<>();
        seatPayload.put("bookingId", booking.getId());
        seatPayload.put("flightId", booking.getFlightId());
        seatPayload.put("seatLockOwner", seatLockOwner);
        seatPayload.put("seatIds", lockedSeats.stream().map(Seat::getId).toList());
        seatPayload.put("amountSnapshot", money(booking.getTotalAmount()));

        SagaInstanceState saga = SagaInstanceState.builder()
                .sagaId(booking.getSagaId())
                .bookingId(booking.getId())
                .userId(booking.getUserId())
                .flightId(booking.getFlightId())
                .state("SEATS_LOCKED")
                .completedSteps(new ArrayList<>(List.of("SEATS_LOCKED")))
                .stepHistory(new ArrayList<>())
                .seatLockOwner(seatLockOwner)
                .amountSnapshot(booking.getTotalAmount())
                .voucherCode(blankToNull(voucherCode))
                .paymentMethod(configuredPaymentMethod.name())
                .createdAt(now)
                .updatedAt(now)
                .build();
        appendHistory(saga, "SEATS_LOCKED", "SUCCESS", seatPayload, null, null);
        sagaRepository.save(saga);

        if (voucherCode != null && !voucherCode.isBlank()) {
            UUID commandId = stableMessageId(booking.getSagaId(), "ApplyVoucherCommand");
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("bookingId", booking.getId());
            payload.put("userId", booking.getUserId());
            payload.put("voucherCode", voucherCode);
            payload.put("amountSnapshot", money(booking.getSubtotalAmount()));
            Map<String, Object> envelope = commandEnvelope("ApplyVoucherCommand", commandId,
                    booking.getSagaId(), booking.getSagaId(), payload);
            enqueue(booking.getSagaId(), commandId, "ApplyVoucherCommand", "aero.commands",
                    "loyalty.command.apply_voucher", envelope);
            saga.setLastCommandId(commandId);
            appendHistory(saga, "APPLY_VOUCHER_COMMAND", "QUEUED", payload, null, commandId);
            saga.setUpdatedAt(Instant.now());
            sagaRepository.save(saga);
        } else {
            PaymentCommand command = createPaymentCommand(booking, savedPaymentMethod(saga), booking.getSagaId());
            enqueue(booking.getSagaId(), command.commandId(), "InitiatePaymentCommand", "aero.commands",
                    "payment.command.initiate_payment", command.envelope());
            saga.setState("PAYMENT_PROCESSING");
            saga.setLastCommandId(command.commandId());
            appendHistory(saga, "PAYMENT_PROCESSING", "COMMAND_QUEUED", command.payload(), null,
                    command.commandId());
            saga.setUpdatedAt(Instant.now());
            sagaRepository.save(saga);
        }

        deleteSagaIfBookingTransactionRollsBack(booking.getSagaId());
    }

    @Transactional
    public void onVoucherApplied(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID voucherId = requiredUuid(payload, "voucherId");
        BigDecimal discount = requiredMoney(payload, "discountAmount");
        BigDecimal finalAmount = requiredMoney(payload, "finalAmount");

        SagaInstanceState saga = findSaga(sagaId);
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        verifySagaBooking(saga, booking, bookingId);

        if (inboxRepository.insertIfNew(eventId, sagaId, "VoucherApplied") == 0) {
            recordVoucherAuditIfMissing(sagaId, eventId, payload, voucherId, finalAmount);
            return;
        }

        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT) {
            throw new IllegalStateException("VoucherApplied received for non-pending booking " + bookingId);
        }
        BigDecimal calculatedFinal = booking.getSubtotalAmount().subtract(discount);
        if (discount.signum() < 0 || discount.compareTo(booking.getSubtotalAmount()) > 0
                || calculatedFinal.compareTo(finalAmount) != 0) {
            throw new IllegalStateException("VoucherApplied amounts do not match booking snapshot " + bookingId);
        }

        if ("PAYMENT_PROCESSING".equals(saga.getState())) {
            if (!voucherId.equals(saga.getVoucherId()) || finalAmount.compareTo(booking.getTotalAmount()) != 0) {
                throw new IllegalStateException("Conflicting VoucherApplied event for saga " + sagaId);
            }
            recordVoucherAuditIfMissing(sagaId, eventId, payload, voucherId, finalAmount);
            return;
        }

        if (!"SEATS_LOCKED".equals(saga.getState())) {
            throw new IllegalStateException("Saga is not waiting for VoucherApplied: " + saga.getState());
        }
        PaymentMethod method = savedPaymentMethod(saga);

        booking.setVoucherId(voucherId);
        booking.setDiscountAmount(discount);
        booking.setTotalAmount(finalAmount);
        bookingRepository.save(booking);

        PaymentCommand command = createPaymentCommand(booking, method, eventId);
        enqueue(sagaId, command.commandId(), "InitiatePaymentCommand", "aero.commands",
                "payment.command.initiate_payment", command.envelope());

        Map<String, Object> voucherPayload = objectMapper.convertValue(payload, Map.class);
        afterCommit(sagaId, state -> {
            if (containsEvent(state, eventId)) return;
            state.setVoucherId(voucherId);
            state.setAmountSnapshot(finalAmount);
            state.setState("PAYMENT_PROCESSING");
            state.setLastEventId(eventId);
            state.setLastCommandId(command.commandId());
            addCompletedStep(state, "VOUCHER_APPLIED");
            appendHistory(state, "VOUCHER_APPLIED", "SUCCESS", voucherPayload, eventId, null);
            appendHistory(state, "PAYMENT_PROCESSING", "COMMAND_QUEUED", command.payload(), null,
                    command.commandId());
            state.setUpdatedAt(Instant.now());
        });
    }

    @Transactional
    public void onPaymentCompleted(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID paymentId = requiredUuid(payload, "paymentId");
        BigDecimal amount = requiredMoney(payload, "amount");

        SagaInstanceState saga = findSaga(sagaId);
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        verifySagaBooking(saga, booking, bookingId);

        if (inboxRepository.insertIfNew(eventId, sagaId, "PaymentCompleted") == 0) {
            recordPaymentAuditIfMissing(sagaId, eventId, payload, paymentId);
            return;
        }

        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            if (saga.getPaymentId() != null && !paymentId.equals(saga.getPaymentId())) {
                throw new IllegalStateException("Different payment completed for confirmed booking " + bookingId);
            }
            recordPaymentAuditIfMissing(sagaId, eventId, payload, paymentId);
            return;
        }
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT) {
            throw new IllegalStateException("PaymentCompleted received for non-pending booking " + bookingId);
        }
        if (!"PAYMENT_PROCESSING".equals(saga.getState())) {
            throw new IllegalStateException("PaymentCompleted received while Saga is in " + saga.getState());
        }
        if (amount.compareTo(booking.getTotalAmount()) != 0) {
            throw new IllegalStateException("Payment amount does not match booking amount snapshot " + bookingId);
        }

        List<Ticket> tickets = ticketRepository.findByBookingIdAndDeletedAtIsNull(bookingId);
        if (tickets.isEmpty()) {
            throw new IllegalStateException("No locked tickets found for booking " + bookingId);
        }
        List<Seat> soldSeats = new ArrayList<>(tickets.size());
        List<Map<String, Object>> ticketPayloads = new ArrayList<>(tickets.size());
        for (Ticket ticket : tickets) {
            if (ticket.getStatus() != TicketStatus.LOCKED) {
                throw new IllegalStateException("Ticket is not LOCKED for booking " + bookingId);
            }
            Seat seat = seatRepository.findById(ticket.getSeatId())
                    .orElseThrow(() -> new IllegalStateException("Ticket seat missing: " + ticket.getSeatId()));
            if (seat.getStatus() != SeatStatus.LOCKED) {
                throw new IllegalStateException("Seat is not LOCKED for ticket " + ticket.getId());
            }
            if (saga.getSeatLockOwner() != null && !saga.getSeatLockOwner().equals(seat.getLockToken())) {
                throw new IllegalStateException("Seat lock owner differs from saga owner for seat " + seat.getId());
            }

            ticket.setStatus(TicketStatus.ISSUED);
            ticket.setIssuedAt(OffsetDateTime.now());
            ticketRepository.save(ticket);

            seat.setStatus(SeatStatus.SOLD);
            seat.setLockToken(null);
            seat.setLockedUntil(null);
            soldSeats.add(seatRepository.save(seat));

            Map<String, Object> issuedTicket = new LinkedHashMap<>();
            issuedTicket.put("ticketId", ticket.getId());
            issuedTicket.put("seatId", seat.getId());
            issuedTicket.put("pnrCode", ticket.getPnrCode());
            issuedTicket.put("qrCode", ticketQrCodeService.issue(ticket, seat));
            issuedTicket.put("cabinClass", ticket.getCabinClass().name());
            ticketPayloads.add(issuedTicket);
        }

        booking.setStatus(BookingStatus.CONFIRMED);
        bookingRepository.save(booking);

        UUID ticketIssuedId = stableMessageId(sagaId, "TicketIssued");
        Map<String, Object> ticketIssuedPayload = new LinkedHashMap<>();
        ticketIssuedPayload.put("bookingId", bookingId);
        ticketIssuedPayload.put("userId", booking.getUserId());
        ticketIssuedPayload.put("paymentId", paymentId);
        ticketIssuedPayload.put("tickets", ticketPayloads);
        Map<String, Object> ticketIssuedEnvelope = eventEnvelope("TicketIssued", ticketIssuedId,
                sagaId, eventId, ticketIssuedPayload);
        enqueue(sagaId, ticketIssuedId, "TicketIssued", "aero.events", "ticket.issued",
                ticketIssuedEnvelope);

        Map<String, Object> paymentPayload = objectMapper.convertValue(payload, Map.class);
        afterCommit(sagaId, state -> {
            if (containsEvent(state, eventId)) return;
            state.setPaymentId(paymentId);
            state.setLastEventId(eventId);
            state.setState("CONFIRMED");
            addCompletedStep(state, "PAYMENT_COMPLETED");
            addCompletedStep(state, "TICKET_ISSUED");
            addCompletedStep(state, "CONFIRMED");
            appendHistory(state, "PAYMENT_COMPLETED", "SUCCESS", paymentPayload, eventId, null);
            appendHistory(state, "TICKET_ISSUED", "SUCCESS", Map.of("tickets", ticketPayloads),
                    ticketIssuedId, null);
            appendHistory(state, "CONFIRMED", "SUCCESS", Map.of("bookingId", bookingId), null, null);
            state.setUpdatedAt(Instant.now());
        });

        if (saga.getSeatLockOwner() != null) {
            List<String> seatNumbers = soldSeats.stream().map(Seat::getSeatNumber).toList();
            SeatLockManager.LockHandle lock = seatLockManager.handle(booking.getFlightId(), seatNumbers,
                    saga.getSeatLockOwner());
            afterCommit(() -> seatLockManager.release(lock));
        }
    }

    private PaymentMethod savedPaymentMethod(SagaInstanceState saga) {
        String method = saga.getPaymentMethod();
        if (method == null || method.isBlank()) {
            throw new IllegalStateException("Saga " + saga.getSagaId() + " has no saved payment method");
        }
        try {
            return PaymentMethod.valueOf(method);
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("Saga " + saga.getSagaId() + " has an invalid saved payment method",
                    exception);
        }
    }

    private PaymentCommand createPaymentCommand(Booking booking, PaymentMethod method, UUID causationId) {
        UUID commandId = stableMessageId(booking.getSagaId(), "InitiatePaymentCommand");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("bookingId", booking.getId());
        payload.put("amountSnapshot", money(booking.getTotalAmount()));
        payload.put("method", method.name());
        payload.put("idempotencyKey", "booking-saga-" + booking.getSagaId());
        payload.put("expiresAt", booking.getExpiresAt().toInstant().toString());
        return new PaymentCommand(commandId,
                commandEnvelope("InitiatePaymentCommand", commandId, booking.getSagaId(), causationId, payload),
                payload);
    }

    private Map<String, Object> commandEnvelope(String type, UUID commandId, UUID sagaId,
                                                UUID causationId, Map<String, Object> payload) {
        Map<String, Object> envelope = baseEnvelope(type, sagaId, causationId, payload);
        envelope.put("commandId", commandId);
        return envelope;
    }

    private Map<String, Object> eventEnvelope(String type, UUID eventId, UUID sagaId,
                                             UUID causationId, Map<String, Object> payload) {
        Map<String, Object> envelope = baseEnvelope(type, sagaId, causationId, payload);
        envelope.put("eventId", eventId);
        return envelope;
    }

    private Map<String, Object> baseEnvelope(String type, UUID sagaId, UUID causationId,
                                             Map<String, Object> payload) {
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventType", type);
        envelope.put("eventVersion", 1);
        envelope.put("occurredAt", Instant.now().toString());
        envelope.put("producer", PRODUCER);
        envelope.put("sagaId", sagaId);
        envelope.put("correlationId", sagaId);
        envelope.put("causationId", causationId);
        envelope.put("payload", payload);
        return envelope;
    }

    private void enqueue(UUID sagaId, UUID messageId, String eventType, String exchange,
                         String routingKey, Map<String, Object> envelope) {
        try {
            BookingOutboxMessage message = BookingOutboxMessage.builder()
                    .messageId(messageId)
                    .sagaId(sagaId)
                    .eventType(eventType)
                    .exchangeName(exchange)
                    .routingKey(routingKey)
                    .payload(objectMapper.writeValueAsString(envelope))
                    .status("PENDING")
                    .nextAttemptAt(OffsetDateTime.now())
                    .build();
            outboxRepository.save(message);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize Saga message " + eventType, exception);
        }
    }

    private void recordVoucherAuditIfMissing(UUID sagaId, UUID eventId, JsonNode payload,
                                             UUID voucherId, BigDecimal finalAmount) {
        updateSagaDocument(sagaId, state -> {
            if (containsEvent(state, eventId)) return;
            if ("CONFIRMED".equals(state.getState())) {
                appendHistory(state, "VOUCHER_APPLIED", "DUPLICATE_AFTER_CONFIRMATION",
                        objectMapper.convertValue(payload, Map.class), eventId, null);
                return;
            }
            PaymentMethod method = savedPaymentMethod(state);
            state.setVoucherId(voucherId);
            state.setAmountSnapshot(finalAmount);
            state.setState("PAYMENT_PROCESSING");
            state.setLastEventId(eventId);
            addCompletedStep(state, "VOUCHER_APPLIED");
            appendHistory(state, "VOUCHER_APPLIED", "SUCCESS", objectMapper.convertValue(payload, Map.class),
                    eventId, null);
            UUID paymentCommandId = stableMessageId(sagaId, "InitiatePaymentCommand");
            state.setLastCommandId(paymentCommandId);
            appendHistory(state, "PAYMENT_PROCESSING", "COMMAND_QUEUED",
                    Map.of("bookingId", state.getBookingId(), "amountSnapshot", money(finalAmount),
                            "method", method.name()), null, paymentCommandId);
            state.setUpdatedAt(Instant.now());
        });
    }

    private void recordPaymentAuditIfMissing(UUID sagaId, UUID eventId, JsonNode payload, UUID paymentId) {
        updateSagaDocument(sagaId, state -> {
            if (containsEvent(state, eventId)) return;
            state.setPaymentId(paymentId);
            state.setLastEventId(eventId);
            state.setState("CONFIRMED");
            addCompletedStep(state, "PAYMENT_COMPLETED");
            addCompletedStep(state, "TICKET_ISSUED");
            addCompletedStep(state, "CONFIRMED");
            appendHistory(state, "PAYMENT_COMPLETED", "DUPLICATE", objectMapper.convertValue(payload, Map.class),
                    eventId, null);
            UUID ticketIssuedId = stableMessageId(sagaId, "TicketIssued");
            appendHistory(state, "TICKET_ISSUED", "RECONCILED",
                    Map.of("bookingId", state.getBookingId(), "paymentId", paymentId), ticketIssuedId, null);
            appendHistory(state, "CONFIRMED", "RECONCILED",
                    Map.of("bookingId", state.getBookingId()), null, null);
            state.setUpdatedAt(Instant.now());
        });
    }

    private void afterCommit(UUID sagaId, Consumer<SagaInstanceState> update) {
        afterCommit(() -> updateSagaDocument(sagaId, update));
    }

    private void afterCommit(Runnable callback) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            callback.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                callback.run();
            }
        });
    }

    private void updateSagaDocument(UUID sagaId, Consumer<SagaInstanceState> update) {
        SagaInstanceState state = findSaga(sagaId);
        update.accept(state);
        state.setUpdatedAt(Instant.now());
        sagaRepository.save(state);
    }

    private void deleteSagaIfBookingTransactionRollsBack(UUID sagaId) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != TransactionSynchronization.STATUS_COMMITTED) {
                    sagaRepository.deleteById(sagaId);
                }
            }
        });
    }

    private SagaInstanceState findSaga(UUID sagaId) {
        return sagaRepository.findById(sagaId)
                .orElseThrow(() -> new IllegalStateException("Saga not found: " + sagaId));
    }

    private void verifySagaBooking(SagaInstanceState saga, Booking booking, UUID eventBookingId) {
        if (!booking.getId().equals(eventBookingId) || !booking.getId().equals(saga.getBookingId())
                || !booking.getSagaId().equals(saga.getSagaId())) {
            throw new IllegalStateException("Event booking/saga identifiers do not match persisted ownership");
        }
    }

    private void appendHistory(SagaInstanceState saga, String step, String result,
                               Map<String, Object> payload, UUID eventId, UUID commandId) {
        if (saga.getStepHistory() == null) saga.setStepHistory(new ArrayList<>());
        saga.getStepHistory().add(SagaStepHistory.builder()
                .step(step)
                .timestamp(Instant.now())
                .result(result)
                .payload(payload)
                .eventId(eventId)
                .commandId(commandId)
                .build());
    }

    private boolean containsEvent(SagaInstanceState saga, UUID eventId) {
        return saga.getStepHistory() != null && saga.getStepHistory().stream()
                .anyMatch(entry -> eventId.equals(entry.getEventId()));
    }

    private void addCompletedStep(SagaInstanceState saga, String step) {
        if (saga.getCompletedSteps() == null) saga.setCompletedSteps(new ArrayList<>());
        if (!saga.getCompletedSteps().contains(step)) saga.getCompletedSteps().add(step);
    }

    private UUID requiredUuid(JsonNode node, String field) {
        String value = requiredText(node, field);
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Saga envelope field " + field + " must be a UUID", exception);
        }
    }

    private String requiredText(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull() || !value.isTextual() || value.asText().isBlank()) {
            throw new IllegalArgumentException("Saga message is missing required field " + field);
        }
        return value.asText();
    }

    private BigDecimal requiredMoney(JsonNode node, String field) {
        String value = requiredText(node, field);
        try {
            return new BigDecimal(value);
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException("Saga payload field " + field + " is not a valid money value", exception);
        }
    }

    private JsonNode requiredObject(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || !value.isObject()) {
            throw new IllegalArgumentException("Saga message field " + field + " must be an object");
        }
        return value;
    }

    private UUID stableMessageId(UUID sagaId, String messageType) {
        return UUID.nameUUIDFromBytes((sagaId + ":" + messageType).getBytes(StandardCharsets.UTF_8));
    }

    private String money(BigDecimal amount) {
        return amount.setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString();
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private record PaymentCommand(UUID commandId, Map<String, Object> envelope, Map<String, Object> payload) {
    }
}
