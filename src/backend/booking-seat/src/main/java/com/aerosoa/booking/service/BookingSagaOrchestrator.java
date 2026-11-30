package com.aerosoa.booking.service;

import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import com.aerosoa.booking.model.entity.SagaInstanceState;
import com.aerosoa.booking.model.entity.SagaStepHistory;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.CabinClass;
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
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;

@Slf4j
@Service
public class BookingSagaOrchestrator {
    private static final String PRODUCER = "booking-seat-service";
    public static final List<String> RECOVERABLE_STATES = List.of(
            "STARTED", "SEATS_LOCKED", "VOUCHER_APPLIED", "PAYMENT_PROCESSING",
            "IN_PROGRESS", "COMPENSATING", "COMPENSATING_PAYMENT", "REFUND_PENDING", "MANUAL_REVIEW"
    );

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
    private final FlightCatalogGrpcClient flightCatalog;

    public BookingSagaOrchestrator(BookingRepository bookingRepository,
                                   SeatRepository seatRepository,
                                   TicketRepository ticketRepository,
                                   SagaInstanceStateRepository sagaRepository,
                                   BookingOutboxRepository outboxRepository,
                                   BookingInboxRepository inboxRepository,
                                   SeatLockManager seatLockManager,
                                   TicketQrCodeService ticketQrCodeService,
                                   ObjectMapper objectMapper,
                                   @Value("${booking.saga.payment-method}") PaymentMethod configuredPaymentMethod,
                                   FlightCatalogGrpcClient flightCatalog) {
        this.bookingRepository = bookingRepository;
        this.seatRepository = seatRepository;
        this.ticketRepository = ticketRepository;
        this.sagaRepository = sagaRepository;
        this.outboxRepository = outboxRepository;
        this.inboxRepository = inboxRepository;
        this.seatLockManager = seatLockManager;
        this.ticketQrCodeService = ticketQrCodeService;
        this.objectMapper = objectMapper;
        this.flightCatalog = flightCatalog;
        this.configuredPaymentMethod = Objects.requireNonNull(configuredPaymentMethod,
                "booking.saga.payment-method (BOOKING_SAGA_PAYMENT_METHOD) is required; "
                        + "expected MOMO or STRIPE");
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
                .completedSteps(new ArrayList<>(List.of("STARTED", "SEATS_LOCKED")))
                .stepHistory(new ArrayList<>())
                .seatLockOwner(seatLockOwner)
                .amountSnapshot(booking.getTotalAmount())
                .voucherCode(blankToNull(voucherCode))
                .paymentMethod(configuredPaymentMethod.name())
                .createdAt(now)
                .updatedAt(now)
                .build();
        appendHistory(saga, "STARTED", "SUCCESS", Map.of("bookingId", booking.getId()), null, null);
        appendHistory(saga, "SEATS_LOCKED", "SUCCESS", seatPayload, null, null);
        sagaRepository.save(saga);
        // Register before subsequent Mongo/Outbox writes can fail.
        deleteSagaIfBookingTransactionRollsBack(booking.getSagaId());

        UUID bookingCreatedId = stableMessageId(booking.getSagaId(), "BookingCreated");
        Map<String, Object> bookingCreatedPayload = new LinkedHashMap<>();
        bookingCreatedPayload.put("bookingId", booking.getId());
        bookingCreatedPayload.put("userId", booking.getUserId());
        bookingCreatedPayload.put("flightId", booking.getFlightId());
        bookingCreatedPayload.put("sagaId", booking.getSagaId());
        bookingCreatedPayload.put("status", booking.getStatus().name());
        bookingCreatedPayload.put("amountSnapshot", money(booking.getTotalAmount()));
        bookingCreatedPayload.put("expiresAt", booking.getExpiresAt().toString());
        enqueue(booking.getSagaId(), bookingCreatedId, "BookingCreated", "aero.saga.events",
                "booking.created", eventEnvelope("BookingCreated", bookingCreatedId,
                        booking.getSagaId(), booking.getId(), bookingCreatedPayload));

        if (voucherCode != null && !voucherCode.isBlank()) {
            ApplyVoucherCommand command = createApplyVoucherCommand(booking, voucherCode, booking.getSagaId());
            enqueue(booking.getSagaId(), command.commandId(), "ApplyVoucherCommand", "aero.saga.commands",
                    "loyalty.command.apply_voucher", command.envelope());
            saga.setLastCommandId(command.commandId());
            appendHistory(saga, "APPLY_VOUCHER_COMMAND", "QUEUED", command.payload(), null, command.commandId());
            saga.setUpdatedAt(Instant.now());
            sagaRepository.save(saga);
        } else {
            PaymentCommand command = createPaymentCommand(booking, savedPaymentMethod(saga), booking.getSagaId());
            enqueue(booking.getSagaId(), command.commandId(), "InitiatePaymentCommand", "aero.saga.commands",
                    "payment.command.initiate_payment", command.envelope());
            saga.setState("PAYMENT_PROCESSING");
            saga.setLastCommandId(command.commandId());
            appendHistory(saga, "PAYMENT_PROCESSING", "COMMAND_QUEUED", command.payload(), null,
                    command.commandId());
            saga.setUpdatedAt(Instant.now());
            sagaRepository.save(saga);
        }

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

        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);

        if (inboxRepository.insertIfNew(eventId, sagaId, "VoucherApplied") == 0) {
            recordVoucherAuditIfMissing(booking, eventId, payload, voucherId, finalAmount);
            return;
        }

        BigDecimal calculatedFinal = booking.getSubtotalAmount().subtract(discount);
        if (discount.signum() < 0 || discount.compareTo(booking.getSubtotalAmount()) > 0
                || calculatedFinal.compareTo(finalAmount) != 0) {
            throw new IllegalStateException("VoucherApplied amounts do not match booking snapshot " + bookingId);
        }

        if (isCompensating(booking)) {
            // An apply result can arrive after expiry. Restore the actual voucher without restarting payment.
            if (booking.getVoucherId() != null && !voucherId.equals(booking.getVoucherId())) {
                throw new IllegalStateException("Conflicting voucher for terminated booking " + bookingId);
            }
            booking.setVoucherId(voucherId);
            bookingRepository.save(booking);
            enqueueVoucherRestore(booking, voucherId, eventId);
            afterCommit(sagaId, state -> {
                state.setVoucherId(voucherId);
                appendHistoryOnce(state, "VOUCHER_APPLIED", "LATE_RESTORE_QUEUED", payload, eventId);
                projectCompensation(state, booking);
            });
            return;
        }
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT) {
            log.info("Ignoring VoucherApplied eventId={} for bookingId={} status={}", eventId, bookingId, booking.getStatus());
            return;
        }

        if ("PAYMENT_PROCESSING".equals(saga.getState())) {
            if (!voucherId.equals(saga.getVoucherId()) || finalAmount.compareTo(booking.getTotalAmount()) != 0) {
                throw new IllegalStateException("Conflicting VoucherApplied event for saga " + sagaId);
            }
            recordVoucherAuditIfMissing(booking, eventId, payload, voucherId, finalAmount);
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
        enqueue(sagaId, command.commandId(), "InitiatePaymentCommand", "aero.saga.commands",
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

        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);

        if (inboxRepository.insertIfNew(eventId, sagaId, "PaymentCompleted") == 0) {
            recordPaymentAuditIfMissing(booking, eventId, payload, paymentId);
            return;
        }

        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            if (saga.getPaymentId() != null && !paymentId.equals(saga.getPaymentId())) {
                throw new IllegalStateException("Different payment completed for confirmed booking " + bookingId);
            }
            recordPaymentAuditIfMissing(booking, eventId, payload, paymentId);
            return;
        }
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT) {
            // Payment is real, but a terminated booking must never issue tickets or reopen seats.
            UUID commandId = stableMessageId(sagaId, "RefundPaymentCommand");
            Map<String, Object> refund = Map.of("bookingId", bookingId, "paymentId", paymentId,
                    "reason", "Payment completed after booking termination");
            enqueue(sagaId, commandId, "RefundPaymentCommand", "aero.saga.commands",
                    "payment.command.refund_payment", commandEnvelope("RefundPaymentCommand", commandId,
                            sagaId, eventId, refund));
            afterCommit(sagaId, state -> {
                state.setPaymentId(paymentId);
                state.setCompensationState("REFUND_PENDING");
                state.setState("REFUND_PENDING");
                appendHistoryOnce(state, "PAYMENT_COMPLETED", "LATE_REFUND_QUEUED", payload, eventId);
                projectCompensation(state, booking);
            });
            return;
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

            if (seatRepository.transitionLockedSeat(seat.getId(), saga.getSeatLockOwner(),
                    seat.getVersion(), SeatStatus.SOLD.name()) != 1) {
                throw new IllegalStateException("Seat lock expired or changed for ticket " + ticket.getId());
            }
            soldSeats.add(seat);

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
        enqueue(sagaId, ticketIssuedId, "TicketIssued", "aero.saga.events", "ticket.issued",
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

    @Transactional
    public void onPaymentInitiated(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID paymentId = requiredUuid(payload, "paymentId");
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);
        if (payload.hasNonNull("amount") && requiredMoney(payload, "amount").compareTo(booking.getTotalAmount()) != 0) {
            throw new IllegalStateException("PaymentInitiated amount does not match booking amount snapshot " + bookingId);
        }
        if (saga.getPaymentId() != null && !paymentId.equals(saga.getPaymentId())) {
            throw new IllegalStateException("Payment does not belong to current saga " + sagaId);
        }
        boolean fresh = inboxRepository.insertIfNew(eventId, sagaId, "PaymentInitiated") == 1;
        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            afterCommit(sagaId, state -> {
                if (state.getPaymentId() == null) state.setPaymentId(paymentId);
                appendHistoryOnce(state, "PAYMENT_INITIATED", "DUPLICATE_AFTER_CONFIRMATION", payload, eventId);
            });
            return;
        }
        if (isCompensating(booking)) {
            if (fresh && !outboxRepository.existsByMessageId(stableMessageId(sagaId, "RefundPaymentCommand"))) {
                enqueueCancelPayment(booking, paymentId, eventId, "Booking already terminated");
            }
            afterCommit(sagaId, state -> {
                state.setPaymentId(paymentId);
                appendHistoryOnce(state, "PAYMENT_INITIATED", "LATE_CANCEL_QUEUED", payload, eventId);
                projectCompensation(state, booking);
            });
            return;
        }
        if (!fresh) {
            afterCommit(sagaId, state -> {
                if (state.getPaymentId() == null) state.setPaymentId(paymentId);
                appendHistoryOnce(state, "PAYMENT_INITIATED", "PROCESSING", payload, eventId);
            });
            return;
        }
        afterCommit(sagaId, state -> {
            state.setPaymentId(paymentId);
            if (!"CONFIRMED".equals(state.getState())) {
                state.setState("PAYMENT_PROCESSING");
            }
            addCompletedStep(state, "PAYMENT_INITIATED");
            appendHistoryOnce(state, "PAYMENT_INITIATED", "PROCESSING", payload, eventId);
        });
    }

    @Transactional
    public void onPaymentFailed(JsonNode envelope) {
        JsonNode payload = requiredObject(envelope, "payload");
        requiredUuid(payload, "paymentId");
        requireCode(payload, Set.of("PAYMENT_DECLINED", "AMOUNT_MISMATCH", "PAYMENT_GATEWAY_ERROR"));
        requiredText(payload, "reason");
        terminateFromEvent(envelope, "PaymentFailed", BookingStatus.PAYMENT_FAILED);
    }

    @Transactional
    public void onPaymentExpired(JsonNode envelope) {
        JsonNode payload = requiredObject(envelope, "payload");
        requiredUuid(payload, "paymentId");
        OffsetDateTime.parse(requiredText(payload, "expiresAt"));
        terminateFromEvent(envelope, "PaymentExpired", BookingStatus.EXPIRED);
    }

    @Transactional
    public void onPaymentRefunded(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID paymentId = requiredUuid(payload, "paymentId");
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);
        if (saga.getPaymentId() != null && !paymentId.equals(saga.getPaymentId())) {
            throw new IllegalStateException("Payment does not belong to current saga " + sagaId);
        }
        inboxRepository.insertIfNew(eventId, sagaId, "PaymentRefunded");
        if (!isCompensating(booking)) {
            log.info("Ignoring out-of-order PaymentRefunded eventId={} bookingId={} status={}",
                    eventId, bookingId, booking.getStatus());
            return;
        }
        afterCommit(sagaId, state -> {
            state.setPaymentId(paymentId);
            addCompletedStep(state, "PAYMENT_REFUNDED");
            if (!hasStepHistory(state, "PAYMENT_REFUNDED")) {
                appendHistoryOnce(state, "PAYMENT_REFUNDED", "SUCCESS", payload, eventId);
            }
            projectCompensation(state, booking);
        });
    }

    @Transactional
    public void onPaymentRefundFailed(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID paymentId = requiredUuid(payload, "paymentId");
        requiredText(payload, "reason");
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);
        if (saga.getPaymentId() != null && !paymentId.equals(saga.getPaymentId())) {
            throw new IllegalStateException("Payment does not belong to current saga " + sagaId);
        }
        inboxRepository.insertIfNew(eventId, sagaId, "PaymentRefundFailed");
        if (!isCompensating(booking)) {
            log.info("Ignoring out-of-order PaymentRefundFailed eventId={} bookingId={} status={}",
                    eventId, bookingId, booking.getStatus());
            return;
        }
        afterCommit(sagaId, state -> {
            state.setPaymentId(paymentId);
            if (!hasAnyStepHistory(state, "PAYMENT_REFUND_FAILED")) {
                appendHistoryOnce(state, "PAYMENT_REFUND_FAILED", "FAILED", payload, eventId);
            }
            projectCompensation(state, booking);
        });
    }

    @Transactional
    public void onFlightCreated(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID flightId = requiredUuid(payload, "flightId");
        String flightNumber = requiredText(payload, "flightNumber");
        requiredUuid(payload, "planeId");
        JsonNode seatsNode = payload.get("seats");
        if (seatsNode == null || !seatsNode.isArray() || seatsNode.isEmpty()) {
            throw new IllegalArgumentException("FlightCreated payload seats must be a non-empty array");
        }
        List<SeatInitSpec> seats = new ArrayList<>();
        for (JsonNode seatNode : seatsNode) {
            if (!seatNode.isObject()) {
                throw new IllegalArgumentException("FlightCreated seat entry must be an object");
            }
            String seatNumber = requiredText(seatNode, "seatNumber");
            if (seatNumber.length() > 5) {
                throw new IllegalArgumentException("Seat number exceeds max length: " + seatNumber);
            }
            String cabinRaw = requiredText(seatNode, "cabinClass").toUpperCase(java.util.Locale.ROOT);
            CabinClass cabinClass = CabinClass.valueOf(cabinRaw);
            seats.add(new SeatInitSpec(seatNumber, cabinClass.name()));
        }

        if (inboxRepository.insertIfNew(eventId, sagaId, "FlightCreated") == 0) {
            return;
        }
        int inserted = 0;
        for (SeatInitSpec seat : seats) {
            inserted += seatRepository.insertIfAbsent(flightId, seat.seatNumber(), seat.cabinClass());
        }
        log.info("Initialized seats from FlightCreated eventId={} flightId={} flightNumber={} requested={} inserted={}",
                eventId, flightId, flightNumber, seats.size(), inserted);
    }

    private record SeatInitSpec(String seatNumber, String cabinClass) {
    }

    @Transactional
    public void onFlightDeparted(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID flightId = requiredUuid(payload, "flightId");
        handleFlightClosed(eventId, sagaId, flightId, payload, "FlightDeparted",
                "Flight departed before payment completion");
    }

    @Transactional
    public void onFlightStatusChanged(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID flightId = requiredUuid(payload, "flightId");
        JsonNode statusNode = payload.hasNonNull("newStatus") ? payload.get("newStatus") : payload.get("status");
        if (statusNode == null || !statusNode.isTextual() || statusNode.asText().isBlank()) {
            throw new IllegalArgumentException("FlightStatusChanged payload is missing status/newStatus");
        }
        String newStatus = statusNode.asText().trim().toUpperCase(java.util.Locale.ROOT);
        if ("DEPARTED".equals(newStatus) || "CANCELLED".equals(newStatus)) {
            handleFlightClosed(eventId, sagaId, flightId, payload, "FlightStatusChanged",
                    "Flight status changed to " + newStatus);
            return;
        }
        inboxRepository.insertIfNew(eventId, sagaId, "FlightStatusChanged");
        log.info("Ignored non-terminal FlightStatusChanged flightId={} newStatus={} eventId={}",
                flightId, newStatus, eventId);
    }

    @Transactional
    public void onFlightCompleted(JsonNode envelope) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID flightId = requiredUuid(payload, "flightId");
        if (inboxRepository.insertIfNew(eventId, sagaId, "FlightCompleted") == 0) {
            return;
        }
        int markedUsed = ticketRepository.markIssuedTicketsUsedByFlightId(flightId, OffsetDateTime.now());
        log.info("Recorded FlightCompleted eventId={} flightId={} markedUsedTickets={}", eventId, flightId, markedUsed);
    }

    private void handleFlightClosed(UUID eventId, UUID eventSagaId, UUID flightId, JsonNode payload,
                                    String eventType, String reason) {
        if (inboxRepository.insertIfNew(eventId, eventSagaId, eventType) == 0) {
            return;
        }
        List<Booking> pendingBookings = bookingRepository.findByFlightIdAndStatusAndDeletedAtIsNull(
                flightId, BookingStatus.PENDING_PAYMENT);
        int cancelledCount = 0;
        for (Booking candidate : pendingBookings) {
            Booking booking = bookingRepository.findByIdAndDeletedAtIsNullForUpdate(candidate.getId()).orElse(null);
            if (booking == null || booking.getStatus() != BookingStatus.PENDING_PAYMENT) {
                continue;
            }
            if (bookingRepository.transitionPending(booking.getId(), BookingStatus.CANCELLED, OffsetDateTime.now()) != 1) {
                continue;
            }
            booking.setStatus(BookingStatus.CANCELLED);
            cancelledCount++;
            ticketRepository.voidLockedTickets(booking.getId());
            UUID bookingSagaId = booking.getSagaId();
            SagaInstanceState saga = bookingSagaId != null ? sagaRepository.findById(bookingSagaId).orElse(null) : null;
            if (saga != null && saga.getSeatLockOwner() != null) {
                List<String> seatNumbers = ticketRepository.findByBookingIdAndDeletedAtIsNull(booking.getId()).stream()
                        .map(ticket -> seatRepository.findById(ticket.getSeatId()).map(Seat::getSeatNumber).orElse(null))
                        .filter(Objects::nonNull)
                        .toList();
                if (!seatNumbers.isEmpty()) {
                    SeatLockManager.LockHandle lock = seatLockManager.handle(
                            flightId, seatNumbers, saga.getSeatLockOwner());
                    afterCommit(() -> seatLockManager.release(lock));
                }
            }
            if (bookingSagaId != null) {
                UUID releaseMarkerId = stableMessageId(bookingSagaId, "ReleaseSeatLocksCommand");
                inboxRepository.insertIfNew(releaseMarkerId, bookingSagaId, "ReleaseSeatLocksCommand");
                if (booking.getVoucherId() != null) {
                    enqueueVoucherRestore(booking, booking.getVoucherId(), eventId);
                }
                if (saga != null && saga.getPaymentId() != null) {
                    enqueueCancelPayment(booking, saga.getPaymentId(), eventId, reason);
                }
                if (saga != null) {
                    afterCommit(bookingSagaId, state -> {
                        addCompletedStep(state, "SEAT_LOCKS_RELEASED");
                        appendHistoryOnce(state, "FLIGHT_CLOSED", reason, payload, eventId);
                        projectCompensation(state, booking);
                    });
                }
            }
        }
        int blockedSeats = seatRepository.blockOpenSeatsByFlightId(flightId);
        log.info("Closed flight={} on {} cancelledPendingBookings={} blockedSeats={}",
                flightId, eventType, cancelledCount, blockedSeats);
    }

    @Transactional
    public void onVoucherApplyFailed(JsonNode envelope) {
        JsonNode payload = requiredObject(envelope, "payload");
        requireCode(payload, Set.of("VOUCHER_NOT_FOUND", "VOUCHER_EXPIRED", "VOUCHER_ALREADY_USED", "VOUCHER_NOT_ELIGIBLE"));
        requiredText(payload, "reason");
        optionalUuid(payload, "voucherId");
        terminateFromEvent(envelope, "VoucherApplyFailed", BookingStatus.CANCELLED);
    }

    private void terminateFromEvent(JsonNode envelope, String eventType, BookingStatus target) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);
        UUID paymentId = optionalUuid(payload, "paymentId");
        if (paymentId != null && saga.getPaymentId() != null && !paymentId.equals(saga.getPaymentId())) {
            throw new IllegalStateException("Payment does not belong to current saga " + sagaId);
        }
        boolean staleVoucherFailure = "VoucherApplyFailed".equals(eventType)
                && (booking.getVoucherId() != null || !"SEATS_LOCKED".equals(saga.getState()));
        boolean fresh = inboxRepository.insertIfNew(eventId, sagaId, eventType) == 1;
        if (!fresh || booking.getStatus() != BookingStatus.PENDING_PAYMENT || staleVoucherFailure) {
            log.info("Ignoring duplicate or out-of-order {} eventId={} bookingId={} status={}",
                    eventType, eventId, bookingId, booking.getStatus());
            if (isCompensating(booking)) afterCommit(sagaId, state -> {
                appendHistoryOnce(state, eventType, "RECONCILED", payload, eventId);
                projectCompensation(state, booking);
            });
            return;
        }
        if (bookingRepository.transitionPending(bookingId, target, OffsetDateTime.now()) != 1) return;
        booking.setStatus(target);
        queueCompensation(booking, saga, eventId);
        afterCommit(sagaId, state -> {
            if (paymentId != null) state.setPaymentId(paymentId);
            appendHistoryOnce(state, eventType, "COMPENSATION_QUEUED", payload, eventId);
            projectCompensation(state, booking);
        });
    }

    @Transactional
    public void expireBooking(UUID bookingId, OffsetDateTime cutoff) {
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNullForUpdate(bookingId).orElse(null);
        if (booking == null || booking.getStatus() != BookingStatus.PENDING_PAYMENT
                || booking.getExpiresAt().isAfter(cutoff)) return;
        SagaInstanceState saga = findSaga(booking.getSagaId());
        verifySagaBooking(saga, booking, bookingId);
        expirePendingBooking(booking, saga, cutoff);
    }

    private boolean expirePendingBooking(Booking booking, SagaInstanceState saga, OffsetDateTime cutoff) {
        UUID bookingId = booking.getId();
        UUID sagaId = booking.getSagaId();
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT || booking.getExpiresAt().isAfter(cutoff)) {
            return false;
        }
        if (bookingRepository.expirePending(bookingId, cutoff) != 1) return false;
        booking.setStatus(BookingStatus.EXPIRED);
        UUID expiryId = stableMessageId(sagaId, "ExpireBookingCommand");
        inboxRepository.insertIfNew(expiryId, sagaId, "ExpireBookingCommand");
        queueCompensation(booking, saga, expiryId);
        if (saga.getPaymentId() != null) {
            enqueueCancelPayment(booking, saga.getPaymentId(), expiryId, "Booking hold expired");
        }
        afterCommit(sagaId, state -> {
            appendHistoryOnce(state, "BOOKING_EXPIRED", "COMPENSATION_QUEUED",
                    objectMapper.valueToTree(Map.of("bookingId", bookingId, "expiresAt", booking.getExpiresAt().toString())), expiryId);
            projectCompensation(state, booking);
        });
        return true;
    }

    private void enqueueCancelPayment(Booking booking, UUID paymentId, UUID causationId, String reason) {
        UUID sagaId = booking.getSagaId();
        UUID cancelId = stableMessageId(sagaId, "CancelPaymentCommand");
        Map<String, Object> cancel = Map.of("bookingId", booking.getId(), "paymentId", paymentId,
                "reason", reason == null || reason.isBlank() ? "Booking cancelled" : reason);
        enqueue(sagaId, cancelId, "CancelPaymentCommand", "aero.saga.commands",
                "payment.command.cancel_payment", commandEnvelope("CancelPaymentCommand", cancelId,
                        sagaId, causationId, cancel));
    }

    @Transactional
    public Booking cancelBooking(UUID bookingId, String reason) {
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNullForUpdate(bookingId)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "Booking not found"));
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT,
                    "Only pending bookings can be cancelled");
        }
        FlightStatus currentStatus = flightCatalog.verifyFlightStatus(booking.getFlightId().toString()).getStatus();
        if (currentStatus == FlightStatus.DEPARTED || currentStatus == FlightStatus.COMPLETED) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY,
                    "Cannot cancel booking after flight departure");
        }
        SagaInstanceState saga = findSaga(booking.getSagaId());
        verifySagaBooking(saga, booking, bookingId);
        if (bookingRepository.transitionPending(bookingId, BookingStatus.CANCELLED, OffsetDateTime.now()) != 1) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT,
                    "Booking status changed during cancellation");
        }
        booking.setStatus(BookingStatus.CANCELLED);
        UUID cancelId = stableMessageId(booking.getSagaId(), "CancelBookingCommand");
        inboxRepository.insertIfNew(cancelId, booking.getSagaId(), "CancelBookingCommand");
        queueCompensation(booking, saga, cancelId);
        if (saga.getPaymentId() != null) {
            enqueueCancelPayment(booking, saga.getPaymentId(), cancelId, reason);
        }
        afterCommit(booking.getSagaId(), state -> projectCompensation(state, booking));
        return booking;
    }

    private void queueCompensation(Booking booking, SagaInstanceState saga, UUID causationId) {
        UUID owner = saga.getSeatLockOwner();
        if (owner == null) throw new IllegalStateException("Saga is missing seat lock ownership " + saga.getSagaId());
        List<Ticket> tickets = ticketRepository.findByBookingIdAndDeletedAtIsNull(booking.getId());
        if (tickets.isEmpty()) throw new IllegalStateException("Booking has no tickets to compensate " + booking.getId());
        List<Map<String, Object>> seats = new ArrayList<>();
        for (Ticket ticket : tickets) {
            Seat seat = seatRepository.findById(ticket.getSeatId())
                    .orElseThrow(() -> new IllegalStateException("Booking seat missing " + ticket.getSeatId()));
            if (!booking.getFlightId().equals(seat.getFlightId())) {
                throw new IllegalStateException("Booking seat belongs to another flight");
            }
            seats.add(Map.of("seatId", seat.getId(), "seatNumber", seat.getSeatNumber(),
                    "lockToken", owner, "expectedVersion", seat.getVersion()));
        }
        UUID releaseId = stableMessageId(booking.getSagaId(), "ReleaseSeatLocksCommand");
        Map<String, Object> release = Map.of("bookingId", booking.getId(), "flightId", booking.getFlightId(), "seats", seats);
        enqueue(booking.getSagaId(), releaseId, "ReleaseSeatLocksCommand", "aero.saga.commands",
                "booking.command.release_seat_locks", commandEnvelope("ReleaseSeatLocksCommand", releaseId,
                        booking.getSagaId(), causationId, release));
        if (booking.getVoucherId() != null) enqueueVoucherRestore(booking, booking.getVoucherId(), causationId);
    }

    private void enqueueVoucherRestore(Booking booking, UUID voucherId, UUID causationId) {
        UUID restoreId = stableMessageId(booking.getSagaId(), "RestoreVoucherCommand");
        Map<String, Object> restore = Map.of("bookingId", booking.getId(), "voucherId", voucherId,
                "operationKey", booking.getSagaId() + ":" + voucherId + ":RESTORE");
        enqueue(booking.getSagaId(), restoreId, "RestoreVoucherCommand", "aero.saga.commands",
                "loyalty.command.restore_voucher", commandEnvelope("RestoreVoucherCommand", restoreId,
                        booking.getSagaId(), causationId, restore));
    }

    @Transactional
    public void onVoucherRestored(JsonNode envelope) {
        JsonNode payload = requiredObject(envelope, "payload");
        String status = requiredText(payload, "status");
        if (!Set.of("AVAILABLE", "EXPIRED").contains(status)) throw new IllegalArgumentException("Invalid restored voucher status");
        recordVoucherCompensation(envelope, "VoucherRestored");
    }

    @Transactional
    public void onVoucherRestoreFailed(JsonNode envelope) {
        JsonNode payload = requiredObject(envelope, "payload");
        requireCode(payload, Set.of("VOUCHER_NOT_FOUND", "VOUCHER_NOT_ELIGIBLE"));
        requiredText(payload, "reason");
        recordVoucherCompensation(envelope, "VoucherRestoreFailed");
    }

    private void recordVoucherCompensation(JsonNode envelope, String eventType) {
        UUID eventId = requiredUuid(envelope, "eventId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID voucherId = requiredUuid(payload, "voucherId");
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);
        if (!isCompensating(booking)) {
            log.info("Ignoring out-of-order {} eventId={} bookingId={} status={}", eventType, eventId, bookingId, booking.getStatus());
            return;
        }
        if (!voucherId.equals(booking.getVoucherId())
                || !outboxRepository.existsByMessageId(stableMessageId(sagaId, "RestoreVoucherCommand"))) {
            throw new IllegalStateException("Voucher compensation response has no matching command " + sagaId);
        }
        inboxRepository.insertIfNew(eventId, sagaId, eventType);
        afterCommit(sagaId, state -> {
            appendHistoryOnce(state, eventType, "VoucherRestored".equals(eventType) ? "SUCCESS" : "FAILED", payload, eventId);
            if ("VoucherRestored".equals(eventType)) addCompletedStep(state, "VOUCHER_RESTORED");
            projectCompensation(state, booking);
        });
    }

    @Transactional
    public void releaseSeatLocks(JsonNode envelope) {
        UUID commandId = requiredUuid(envelope, "commandId");
        UUID sagaId = requiredUuid(envelope, "sagaId");
        JsonNode payload = requiredObject(envelope, "payload");
        UUID bookingId = requiredUuid(payload, "bookingId");
        UUID flightId = requiredUuid(payload, "flightId");
        JsonNode seatPayload = payload.get("seats");
        if (seatPayload == null || !seatPayload.isArray() || seatPayload.isEmpty()) {
            throw new IllegalArgumentException("ReleaseSeatLocksCommand requires seats");
        }
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId)
                .orElseThrow(() -> new IllegalStateException("Booking missing for saga " + sagaId));
        SagaInstanceState saga = findSaga(sagaId);
        verifySagaBooking(saga, booking, bookingId);
        if (!flightId.equals(booking.getFlightId()) || !commandId.equals(stableMessageId(sagaId, "ReleaseSeatLocksCommand"))) {
            throw new IllegalStateException("Seat release command does not match booking ownership");
        }
        if (!isCompensating(booking)) {
            log.info("Ignoring seat release for bookingId={} status={}", bookingId, booking.getStatus());
            return;
        }
        List<SeatRelease> releases = new ArrayList<>();
        Set<UUID> ticketSeats = ticketRepository.findByBookingIdAndDeletedAtIsNull(bookingId).stream()
                .map(Ticket::getSeatId).collect(java.util.stream.Collectors.toSet());
        Set<UUID> commandSeats = new java.util.HashSet<>();
        for (JsonNode item : seatPayload) {
            UUID seatId = requiredUuid(item, "seatId");
            UUID owner = requiredUuid(item, "lockToken");
            String number = requiredText(item, "seatNumber");
            JsonNode version = item.get("expectedVersion");
            if (version == null || !version.isIntegralNumber() || !version.canConvertToLong() || version.asLong() < 0) {
                throw new IllegalArgumentException("Seat expectedVersion must be a non-negative integer");
            }
            if (!owner.equals(saga.getSeatLockOwner()) || !ticketSeats.contains(seatId) || !commandSeats.add(seatId)) {
                throw new IllegalStateException("Seat release payload does not match booking tickets/owner");
            }
            releases.add(new SeatRelease(seatId, number, owner, version.asLong()));
        }
        if (!commandSeats.equals(ticketSeats)) throw new IllegalStateException("Seat release must include every booking seat");
        if (inboxRepository.existsById(commandId)) {
            if (inboxRepository.existsBySagaIdAndEventType(sagaId, "ReleaseSeatLocksCommand")) {
                afterCommit(() -> releaseRedisLocks(flightId, releases));
            }
            afterCommit(sagaId, state -> projectCompensation(state, booking));
            return;
        }
        FlightStatus flightStatus = flightCatalog.verifyFlightStatus(flightId.toString()).getStatus();
        if (flightStatus == FlightStatus.DEPARTED || flightStatus == FlightStatus.COMPLETED) {
            inboxRepository.insertIfNew(commandId, sagaId, "SeatReleaseBlocked");
            afterCommit(sagaId, state -> {
                appendHistoryOnce(state, "RELEASE_SEAT_LOCKS", "FLIGHT_DEPARTED", payload, commandId);
                projectCompensation(state, booking);
            });
            return;
        }
        // Validate the whole command before changing any seat; a different owner is never released.
        for (SeatRelease release : releases) {
            Seat seat = seatRepository.findById(release.seatId())
                    .orElseThrow(() -> new IllegalStateException("Seat missing " + release.seatId()));
            if (!flightId.equals(seat.getFlightId()) || !release.seatNumber().equals(seat.getSeatNumber())) {
                throw new IllegalStateException("Seat release coordinates do not match persisted seat");
            }
            if (seat.getStatus() != SeatStatus.LOCKED || !release.owner().equals(seat.getLockToken())
                    || !Objects.equals(release.version(), seat.getVersion())) {
                inboxRepository.insertIfNew(commandId, sagaId, "SeatReleaseBlocked");
                afterCommit(sagaId, state -> {
                    appendHistoryOnce(state, "RELEASE_SEAT_LOCKS", "OWNERSHIP_CHANGED", payload, commandId);
                    projectCompensation(state, booking);
                });
                return;
            }
        }
        for (SeatRelease release : releases) {
            if (seatRepository.transitionLockedSeat(release.seatId(), release.owner(), release.version(), SeatStatus.AVAILABLE.name()) != 1) {
                throw new IllegalStateException("Seat changed concurrently during compensation " + release.seatId());
            }
        }
        ticketRepository.voidLockedTickets(bookingId);
        inboxRepository.insertIfNew(commandId, sagaId, "ReleaseSeatLocksCommand");
        afterCommit(() -> releaseRedisLocks(flightId, releases));
        afterCommit(sagaId, state -> {
            addCompletedStep(state, "SEAT_LOCKS_RELEASED");
            appendHistoryOnce(state, "RELEASE_SEAT_LOCKS", "SUCCESS", payload, commandId);
            projectCompensation(state, booking);
        });
    }

    private void releaseRedisLocks(UUID flightId, List<SeatRelease> releases) {
        seatLockManager.release(seatLockManager.handle(flightId,
                releases.stream().map(SeatRelease::seatNumber).toList(), releases.get(0).owner()));
        log.info("Seat compensation committed flightId={} seats={} ticketStatus=VOIDED; Redis owner-checked release completed",
                flightId, releases.stream().map(SeatRelease::seatNumber).toList());
    }

    private boolean isCompensating(Booking booking) {
        return booking.getStatus() == BookingStatus.PAYMENT_FAILED || booking.getStatus() == BookingStatus.EXPIRED
                || booking.getStatus() == BookingStatus.CANCELLED;
    }

    private void projectCompensation(SagaInstanceState state, Booking booking) {
        if (!isCompensating(booking)) return;
        UUID sagaId = booking.getSagaId();
        state.setCompensationReason(booking.getStatus().name());
        state.setVoucherId(booking.getVoucherId());
        boolean released = inboxRepository.existsBySagaIdAndEventType(sagaId, "ReleaseSeatLocksCommand")
                || containsCompletedStep(state, "SEAT_LOCKS_RELEASED");
        boolean restored = inboxRepository.existsBySagaIdAndEventType(sagaId, "VoucherRestored")
                || containsCompletedStep(state, "VOUCHER_RESTORED");
        boolean restoreRequired = outboxRepository.existsByMessageId(stableMessageId(sagaId, "RestoreVoucherCommand"))
                || booking.getVoucherId() != null;
        boolean awaitingVoucher = outboxRepository.existsByMessageId(stableMessageId(sagaId, "ApplyVoucherCommand"))
                && !inboxRepository.existsBySagaIdAndEventType(sagaId, "VoucherApplied")
                && !inboxRepository.existsBySagaIdAndEventType(sagaId, "VoucherApplyFailed");
        boolean paymentRefunded = inboxRepository.existsBySagaIdAndEventType(sagaId, "PaymentRefunded")
                || containsCompletedStep(state, "PAYMENT_REFUNDED");
        boolean paymentRefundFailed = !paymentRefunded
                && (inboxRepository.existsBySagaIdAndEventType(sagaId, "PaymentRefundFailed")
                || hasAnyStepHistory(state, "PAYMENT_REFUND_FAILED"));
        boolean refundRequested = outboxRepository.existsByMessageId(stableMessageId(sagaId, "RefundPaymentCommand"))
                || "REFUND_PENDING".equals(state.getState())
                || "REFUND_PENDING".equals(state.getCompensationState());
        boolean awaitingRefund = refundRequested && !paymentRefunded && !paymentRefundFailed;
        boolean manual = inboxRepository.existsBySagaIdAndEventType(sagaId, "SeatReleaseBlocked")
                || (!restored && inboxRepository.existsBySagaIdAndEventType(sagaId, "VoucherRestoreFailed"))
                || paymentRefundFailed;
        if (released) addCompletedStep(state, "SEAT_LOCKS_RELEASED");
        if (restored) addCompletedStep(state, "VOUCHER_RESTORED");
        if (paymentRefunded) addCompletedStep(state, "PAYMENT_REFUNDED");
        if (manual) {
            state.setCompensationState("MANUAL_REVIEW");
            state.setState("MANUAL_REVIEW");
        } else if (awaitingRefund) {
            state.setCompensationState("REFUND_PENDING");
            state.setState("REFUND_PENDING");
        } else if (released && (!restoreRequired || restored) && !awaitingVoucher) {
            state.setCompensationState("COMPLETED");
            state.setState(paymentRefunded ? "REFUNDED" : "COMPENSATED");
        } else {
            state.setCompensationState("PENDING");
            state.setState("COMPENSATING");
        }
        log.info("Booking compensation sagaId={} bookingId={} bookingStatus={} sagaState={} compensationState={}",
                sagaId, booking.getId(), booking.getStatus(), state.getState(), state.getCompensationState());
    }

    public int recoverIncompleteSagas() {
        List<SagaInstanceState> incomplete = sagaRepository.findByStateIn(RECOVERABLE_STATES);
        int recovered = 0;
        for (SagaInstanceState saga : incomplete) {
            if (recoverSagaState(saga)) {
                recovered++;
            }
        }
        return recovered;
    }

    @Transactional
    public boolean recoverSagaState(SagaInstanceState saga) {
        if (saga == null || saga.getSagaId() == null) {
            return false;
        }
        UUID sagaId = saga.getSagaId();
        Booking booking = bookingRepository.findBySagaIdAndDeletedAtIsNullForUpdate(sagaId).orElse(null);
        if (booking == null) {
            return false;
        }
        verifySagaBooking(saga, booking, booking.getId());
        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            if (!"CONFIRMED".equals(saga.getState())) {
                afterCommit(sagaId, state -> {
                    state.setState("CONFIRMED");
                    addCompletedStep(state, "CONFIRMED");
                });
                return true;
            }
            return false;
        }
        if (booking.getStatus() == BookingStatus.PENDING_PAYMENT) {
            OffsetDateTime now = OffsetDateTime.now();
            if (!booking.getExpiresAt().isAfter(now)) {
                return expirePendingBooking(booking, saga, now);
            }
            if (("STARTED".equals(saga.getState()) || "SEATS_LOCKED".equals(saga.getState()))
                    && saga.getVoucherCode() != null && !saga.getVoucherCode().isBlank()
                    && booking.getVoucherId() == null) {
                ApplyVoucherCommand voucherCommand = createApplyVoucherCommand(booking, saga.getVoucherCode(), sagaId);
                if (enqueueIfAbsent(sagaId, voucherCommand.commandId(), "ApplyVoucherCommand", "aero.saga.commands",
                        "loyalty.command.apply_voucher", voucherCommand.envelope())) {
                    afterCommit(sagaId, state -> {
                        state.setLastCommandId(voucherCommand.commandId());
                        appendHistory(state, "APPLY_VOUCHER_RECOVERY", "COMMAND_REQUEUED",
                                voucherCommand.payload(), null, voucherCommand.commandId());
                    });
                    return true;
                }
                return false;
            }
            if ("STARTED".equals(saga.getState()) || "SEATS_LOCKED".equals(saga.getState())
                    || "VOUCHER_APPLIED".equals(saga.getState()) || "PAYMENT_PROCESSING".equals(saga.getState())
                    || "IN_PROGRESS".equals(saga.getState())) {
                PaymentCommand paymentCommand = createPaymentCommand(booking, savedPaymentMethod(saga), sagaId);
                if (enqueueIfAbsent(sagaId, paymentCommand.commandId(), "InitiatePaymentCommand", "aero.saga.commands",
                        "payment.command.initiate_payment", paymentCommand.envelope())) {
                    afterCommit(sagaId, state -> {
                        state.setState("PAYMENT_PROCESSING");
                        state.setLastCommandId(paymentCommand.commandId());
                        appendHistory(state, "PAYMENT_PROCESSING", "COMMAND_REQUEUED",
                                paymentCommand.payload(), null, paymentCommand.commandId());
                    });
                    return true;
                }
                if (!"PAYMENT_PROCESSING".equals(saga.getState())) {
                    afterCommit(sagaId, state -> state.setState("PAYMENT_PROCESSING"));
                    return true;
                }
            }
            return false;
        }
        if (isCompensating(booking)) {
            boolean changed = false;
            boolean seatHandled = inboxRepository.existsBySagaIdAndEventType(sagaId, "ReleaseSeatLocksCommand")
                    || inboxRepository.existsBySagaIdAndEventType(sagaId, "SeatReleaseBlocked");
            if (!seatHandled && !outboxRepository.existsByMessageId(stableMessageId(sagaId, "ReleaseSeatLocksCommand"))) {
                queueCompensation(booking, saga, sagaId);
                changed = true;
            } else if (booking.getVoucherId() != null
                    && !inboxRepository.existsBySagaIdAndEventType(sagaId, "VoucherRestored")
                    && !inboxRepository.existsBySagaIdAndEventType(sagaId, "VoucherRestoreFailed")
                    && !outboxRepository.existsByMessageId(stableMessageId(sagaId, "RestoreVoucherCommand"))) {
                enqueueVoucherRestore(booking, booking.getVoucherId(), sagaId);
                changed = true;
            }
            if (saga.getPaymentId() != null
                    && !"REFUND_PENDING".equals(saga.getState())
                    && !outboxRepository.existsByMessageId(stableMessageId(sagaId, "RefundPaymentCommand"))
                    && !outboxRepository.existsByMessageId(stableMessageId(sagaId, "CancelPaymentCommand"))
                    && !inboxRepository.existsBySagaIdAndEventType(sagaId, "PaymentFailed")
                    && !inboxRepository.existsBySagaIdAndEventType(sagaId, "PaymentExpired")
                    && !inboxRepository.existsBySagaIdAndEventType(sagaId, "PaymentRefunded")) {
                enqueueCancelPayment(booking, saga.getPaymentId(), sagaId, "Saga startup compensation recovery");
                changed = true;
            }
            String previousState = saga.getState();
            String previousCompensationState = saga.getCompensationState();
            afterCommit(sagaId, state -> projectCompensation(state, booking));
            return changed || !Objects.equals(previousState, saga.getState())
                    || !Objects.equals(previousCompensationState, saga.getCompensationState());
        }
        return false;
    }

    private void appendHistoryOnce(SagaInstanceState state, String step, String result, JsonNode payload, UUID eventId) {
        if (containsEvent(state, eventId)) return;
        state.setLastEventId(eventId);
        appendHistory(state, step, result, objectMapper.convertValue(payload, Map.class), eventId, null);
    }

    private void requireCode(JsonNode payload, Set<String> codes) {
        if (!codes.contains(requiredText(payload, "code"))) throw new IllegalArgumentException("Unsupported failure code");
    }

    private UUID optionalUuid(JsonNode node, String field) {
        return node.hasNonNull(field) ? requiredUuid(node, field) : null;
    }

    private record SeatRelease(UUID seatId, String seatNumber, UUID owner, Long version) { }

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

    private ApplyVoucherCommand createApplyVoucherCommand(Booking booking, String voucherCode, UUID causationId) {
        UUID commandId = stableMessageId(booking.getSagaId(), "ApplyVoucherCommand");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("bookingId", booking.getId());
        payload.put("userId", booking.getUserId());
        payload.put("voucherCode", voucherCode);
        payload.put("amountSnapshot", money(booking.getSubtotalAmount()));
        return new ApplyVoucherCommand(commandId,
                commandEnvelope("ApplyVoucherCommand", commandId, booking.getSagaId(), causationId, payload),
                payload);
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
        enqueueIfAbsent(sagaId, messageId, eventType, exchange, routingKey, envelope);
    }

    private boolean enqueueIfAbsent(UUID sagaId, UUID messageId, String eventType, String exchange,
                                    String routingKey, Map<String, Object> envelope) {
        if (outboxRepository.existsByMessageId(messageId)) return false;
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
            return true;
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize Saga message " + eventType, exception);
        }
    }

    private void recordVoucherAuditIfMissing(Booking booking, UUID eventId, JsonNode payload,
                                             UUID voucherId, BigDecimal finalAmount) {
        UUID sagaId = booking.getSagaId();
        updateSagaDocument(sagaId, state -> {
            if (isCompensating(booking)) {
                appendHistoryOnce(state, "VOUCHER_APPLIED", "DUPLICATE_AFTER_TERMINATION", payload, eventId);
                projectCompensation(state, booking);
                return;
            }
            if (containsEvent(state, eventId)) return;
            if (booking.getStatus() == BookingStatus.CONFIRMED) {
                appendHistoryOnce(state, "VOUCHER_APPLIED", "DUPLICATE_AFTER_CONFIRMATION", payload, eventId);
                return;
            }
            if (hasStepHistory(state, "VOUCHER_APPLIED")) return;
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

    private void recordPaymentAuditIfMissing(Booking booking, UUID eventId, JsonNode payload, UUID paymentId) {
        UUID sagaId = booking.getSagaId();
        updateSagaDocument(sagaId, state -> {
            if (isCompensating(booking)) {
                state.setPaymentId(paymentId);
                appendHistoryOnce(state, "PAYMENT_COMPLETED", "DUPLICATE_AFTER_TERMINATION", payload, eventId);
                projectCompensation(state, booking);
                return;
            }
            if (containsEvent(state, eventId)) return;
            state.setPaymentId(paymentId);
            state.setLastEventId(eventId);
            state.setState("CONFIRMED");
            addCompletedStep(state, "PAYMENT_COMPLETED");
            addCompletedStep(state, "TICKET_ISSUED");
            addCompletedStep(state, "CONFIRMED");
            if (!hasStepHistory(state, "PAYMENT_COMPLETED")) {
                appendHistory(state, "PAYMENT_COMPLETED", "RECONCILED", objectMapper.convertValue(payload, Map.class),
                        eventId, null);
            }
            UUID ticketIssuedId = stableMessageId(sagaId, "TicketIssued");
            if (!hasStepHistory(state, "TICKET_ISSUED")) {
                appendHistory(state, "TICKET_ISSUED", "RECONCILED",
                        Map.of("bookingId", state.getBookingId(), "paymentId", paymentId), ticketIssuedId, null);
            }
            if (!hasStepHistory(state, "CONFIRMED")) {
                appendHistory(state, "CONFIRMED", "RECONCILED",
                        Map.of("bookingId", state.getBookingId()), null, null);
            }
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

    private boolean hasStepHistory(SagaInstanceState saga, String step) {
        return saga.getStepHistory() != null && saga.getStepHistory().stream()
                .anyMatch(entry -> step.equals(entry.getStep())
                        && ("SUCCESS".equals(entry.getResult()) || "RECONCILED".equals(entry.getResult())));
    }

    private boolean hasAnyStepHistory(SagaInstanceState saga, String step) {
        return saga.getStepHistory() != null && saga.getStepHistory().stream()
                .anyMatch(entry -> step.equals(entry.getStep()));
    }

    private boolean containsEvent(SagaInstanceState saga, UUID eventId) {
        return saga.getStepHistory() != null && saga.getStepHistory().stream()
                .anyMatch(entry -> eventId.equals(entry.getEventId()));
    }

    private boolean containsCompletedStep(SagaInstanceState saga, String step) {
        return saga.getCompletedSteps() != null && saga.getCompletedSteps().contains(step);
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

    private record ApplyVoucherCommand(UUID commandId, Map<String, Object> envelope, Map<String, Object> payload) {
    }

    private record PaymentCommand(UUID commandId, Map<String, Object> envelope, Map<String, Object> payload) {
    }
}
