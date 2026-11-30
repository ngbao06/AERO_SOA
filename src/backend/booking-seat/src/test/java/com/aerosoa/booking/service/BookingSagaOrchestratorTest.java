package com.aerosoa.booking.service;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import com.aerosoa.booking.model.entity.SagaInstanceState;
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
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class BookingSagaOrchestratorTest {
    private final BookingRepository bookings = mock(BookingRepository.class);
    private final SeatRepository seats = mock(SeatRepository.class);
    private final TicketRepository tickets = mock(TicketRepository.class);
    private final SagaInstanceStateRepository sagas = mock(SagaInstanceStateRepository.class);
    private final BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
    private final BookingInboxRepository inbox = mock(BookingInboxRepository.class);
    private final SeatLockManager locks = mock(SeatLockManager.class);
    private final TicketQrCodeService qrCodes = mock(TicketQrCodeService.class);
    private final FlightCatalogGrpcClient flightCatalog = mock(FlightCatalogGrpcClient.class);
    private final ObjectMapper mapper = new ObjectMapper();
    private final UUID lockOwner = UUID.randomUUID();
    private final UUID voucherId = UUID.randomUUID();
    private final UUID paymentId = UUID.randomUUID();
    private final Booking booking = Booking.builder()
            .id(UUID.randomUUID()).sagaId(UUID.randomUUID()).userId(UUID.randomUUID())
            .flightId(UUID.randomUUID()).status(BookingStatus.PENDING_PAYMENT)
            .subtotalAmount(new BigDecimal("100.00")).totalAmount(new BigDecimal("100.00"))
            .discountAmount(BigDecimal.ZERO).expiresAt(OffsetDateTime.now().plusMinutes(15)).build();
    private final Seat seat = Seat.builder()
            .id(UUID.randomUUID()).flightId(booking.getFlightId()).seatNumber("1A")
            .cabinClass(CabinClass.ECONOMY).status(SeatStatus.LOCKED).lockToken(lockOwner)
            .lockedUntil(booking.getExpiresAt()).build();
    private SagaInstanceState storedSaga;

    @BeforeEach
    void setUp() {
        when(sagas.save(any(SagaInstanceState.class))).thenAnswer(invocation -> {
            storedSaga = invocation.getArgument(0);
            return storedSaga;
        });
        when(sagas.findById(booking.getSagaId())).thenAnswer(ignored -> Optional.ofNullable(storedSaga));
        when(bookings.findBySagaIdAndDeletedAtIsNullForUpdate(booking.getSagaId()))
                .thenReturn(Optional.of(booking));
    }

    @Test
    void registersSagaCleanupBeforeOutboxWriteCanFail() {
        TransactionSynchronizationManager.initSynchronization();
        org.mockito.Mockito.doThrow(new IllegalStateException("outbox unavailable")).when(outbox).save(any());
        assertThatThrownBy(() -> orchestrator(PaymentMethod.STRIPE)
                .start(booking, lockOwner, List.of(seat), null))
                .isInstanceOf(IllegalStateException.class);
        TransactionSynchronizationManager.getSynchronizations().forEach(
                synchronization -> synchronization.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(sagas).deleteById(booking.getSagaId());
    }

    @AfterEach
    void clearTransactionSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @ParameterizedTest
    @EnumSource(PaymentMethod.class)
    void withoutVoucherSnapshotsConfiguredMethodAndQueuesPayment(PaymentMethod method) throws Exception {
        orchestrator(method).start(booking, lockOwner, List.of(seat), null);

        assertThat(storedSaga.getStepHistory()).extracting("step").startsWith("STARTED", "SEATS_LOCKED");
        assertThat(storedSaga.getPaymentMethod()).isEqualTo(method.name());
        assertThat(storedSaga.getState()).isEqualTo("PAYMENT_PROCESSING");
        assertThat(storedSaga.getStepHistory().get(2).getPayload()).containsEntry("method", method.name());
        ArgumentCaptor<BookingOutboxMessage> messages = ArgumentCaptor.forClass(BookingOutboxMessage.class);
        verify(outbox, times(2)).save(messages.capture());
        BookingOutboxMessage created = messages.getAllValues().get(0);
        assertThat(created.getEventType()).isEqualTo("BookingCreated");
        assertThat(created.getRoutingKey()).isEqualTo("booking.created");
        JsonNode payload = mapper.readTree(created.getPayload()).path("payload");
        assertThat(payload.path("bookingId").asText()).isEqualTo(booking.getId().toString());
        assertThat(payload.path("flightId").asText()).isEqualTo(booking.getFlightId().toString());
        assertThat(payload.path("amountSnapshot").asText()).isEqualTo("100.00");
        assertPaymentCommand(messages.getAllValues().get(1), method, "100.00");
    }

    @ParameterizedTest
    @EnumSource(PaymentMethod.class)
    void withVoucherUsesSnapshotAndAuthoritativeDiscountedAmount(PaymentMethod method) throws Exception {
        BookingSagaOrchestrator orchestrator = orchestrator(method);
        orchestrator.start(booking, lockOwner, List.of(seat), "DEMO10");
        assertThat(storedSaga.getState()).isEqualTo("SEATS_LOCKED");
        assertThat(storedSaga.getStepHistory()).extracting("step").startsWith("STARTED", "SEATS_LOCKED");
        assertThat(storedSaga.getPaymentMethod()).isEqualTo(method.name());
        BookingOutboxMessage voucherCommand = lastMessage(2);
        assertThat(voucherCommand.getEventType()).isEqualTo("ApplyVoucherCommand");
        assertThat(voucherCommand.getRoutingKey()).isEqualTo("loyalty.command.apply_voucher");
        assertThat(mapper.readTree(voucherCommand.getPayload()).path("payload").path("amountSnapshot").asText())
                .isEqualTo("100.00");

        ObjectNode event = voucherApplied();
        acceptFirstDelivery(event, "VoucherApplied");
        orchestrator.onVoucherApplied(event);

        assertThat(booking.getTotalAmount()).isEqualByComparingTo("90.00");
        assertThat(booking.getVoucherId()).isEqualTo(voucherId);
        assertThat(storedSaga.getState()).isEqualTo("PAYMENT_PROCESSING");
        assertThat(storedSaga.getAmountSnapshot()).isEqualByComparingTo("90.00");
        assertPaymentCommand(lastMessage(3), method, "90.00");
    }

    @Test
    void restartingWithDifferentConfigurationPreservesExistingSagaMethod() throws Exception {
        orchestrator(PaymentMethod.STRIPE).start(booking, lockOwner, List.of(seat), "DEMO10");
        ObjectNode event = voucherApplied();
        acceptFirstDelivery(event, "VoucherApplied");

        orchestrator(PaymentMethod.MOMO).onVoucherApplied(event);

        assertThat(storedSaga.getPaymentMethod()).isEqualTo("STRIPE");
        assertPaymentCommand(lastMessage(3), PaymentMethod.STRIPE, "90.00");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "CASH"})
    void invalidLegacySnapshotFailsWithoutQueuingPayment(String snapshot) {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.STRIPE);
        orchestrator.start(booking, lockOwner, List.of(seat), "DEMO10");
        storedSaga.setPaymentMethod(snapshot);
        clearInvocations(outbox, bookings);
        ObjectNode event = voucherApplied();
        acceptFirstDelivery(event, "VoucherApplied");

        assertThatThrownBy(() -> orchestrator.onVoucherApplied(event))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("payment method")
                .hasMessageContaining(booking.getSagaId().toString());

        verifyNoInteractions(outbox);
        verify(bookings, never()).save(any(Booking.class));
    }

    @Test
    void duplicateVoucherEventDoesNotQueueAnotherPaymentOrDuplicateHistory() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), "DEMO10");
        ObjectNode event = voucherApplied();
        acceptFirstDelivery(event, "VoucherApplied");
        orchestrator.onVoucherApplied(event);
        int historySize = storedSaga.getStepHistory().size();
        clearInvocations(outbox, bookings);

        orchestrator.onVoucherApplied(event);

        verifyNoInteractions(outbox);
        verify(bookings, never()).save(any(Booking.class));
        assertThat(storedSaga.getStepHistory()).hasSize(historySize);
        assertThat(booking.getTotalAmount()).isEqualByComparingTo("90.00");
    }

    @Test
    void paymentSuccessUpdatesLocalEntitiesThenDefersAuditAndLockReleaseUntilCommit() throws Exception {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        Ticket ticket = prepareLockedTicket();
        ObjectNode event = paymentCompleted();
        acceptFirstDelivery(event, "PaymentCompleted");
        clearInvocations(outbox, sagas);
        TransactionSynchronizationManager.initSynchronization();

        orchestrator.onPaymentCompleted(event);

        assertThat(ticket.getStatus()).isEqualTo(TicketStatus.ISSUED);
        assertThat(ticket.getIssuedAt()).isNotNull();
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
        verify(tickets).save(ticket);
        verify(seats).transitionLockedSeat(seat.getId(), lockOwner, seat.getVersion(), SeatStatus.SOLD.name());
        verify(bookings).save(booking);
        assertThat(storedSaga.getState()).isEqualTo("PAYMENT_PROCESSING");
        verify(sagas, never()).save(any(SagaInstanceState.class));
        verify(locks, never()).release(any());
        BookingOutboxMessage issued = lastMessage(1);
        assertThat(issued.getEventType()).isEqualTo("TicketIssued");
        assertThat(issued.getRoutingKey()).isEqualTo("ticket.issued");
        assertThat(mapper.readTree(issued.getPayload()).at("/payload/tickets/0/ticketId").asText())
                .isEqualTo(ticket.getId().toString());

        // These callbacks exercise application sequencing, not real database commit/rollback.
        TransactionSynchronizationManager.getSynchronizations()
                .forEach(TransactionSynchronization::afterCommit);

        assertThat(storedSaga.getState()).isEqualTo("CONFIRMED");
        assertThat(storedSaga.getPaymentId()).isEqualTo(paymentId);
        assertThat(storedSaga.getCompletedSteps())
                .contains("PAYMENT_COMPLETED", "TICKET_ISSUED", "CONFIRMED");
        assertThat(storedSaga.getStepHistory()).extracting("step").containsExactly(
                "STARTED", "SEATS_LOCKED", "PAYMENT_PROCESSING", "PAYMENT_COMPLETED", "TICKET_ISSUED", "CONFIRMED");
        verify(sagas).save(storedSaga);
        verify(locks).release(any(SeatLockManager.LockHandle.class));
    }

    @Test
    void duplicatePaymentEventDoesNotIssueTicketsOrPublishAgain() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        prepareLockedTicket();
        ObjectNode event = paymentCompleted();
        acceptFirstDelivery(event, "PaymentCompleted");
        orchestrator.onPaymentCompleted(event);
        int historySize = storedSaga.getStepHistory().size();
        clearInvocations(outbox, tickets, seats, bookings, locks, qrCodes);

        orchestrator.onPaymentCompleted(event);

        verifyNoInteractions(outbox, tickets, seats, locks, qrCodes);
        verify(bookings, never()).save(any(Booking.class));
        assertThat(storedSaga.getStepHistory()).hasSize(historySize);
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
    }

    @Test
    void newPaymentEventIdDoesNotDuplicateSuccessfulHistory() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        prepareLockedTicket();
        ObjectNode event = paymentCompleted();
        acceptFirstDelivery(event, "PaymentCompleted");
        orchestrator.onPaymentCompleted(event);
        int historySize = storedSaga.getStepHistory().size();
        clearInvocations(outbox, tickets, seats, locks, qrCodes);
        event.put("eventId", UUID.randomUUID().toString());
        acceptFirstDelivery(event, "PaymentCompleted");
        orchestrator.onPaymentCompleted(event);
        assertThat(storedSaga.getStepHistory()).hasSize(historySize);
        verifyNoInteractions(outbox, tickets, seats, locks, qrCodes);
    }

    @Test
    void reconciliationRestoresMissingHistoryOnceAfterPaymentCommit() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        prepareLockedTicket();
        ObjectNode event = paymentCompleted();
        acceptFirstDelivery(event, "PaymentCompleted");
        TransactionSynchronizationManager.initSynchronization();
        orchestrator.onPaymentCompleted(event);
        // Simulate a process stopping after SQL commit but before the Mongo callback.
        TransactionSynchronizationManager.clearSynchronization();
        clearInvocations(outbox, tickets, seats, locks, qrCodes);
        orchestrator.onPaymentCompleted(event);
        orchestrator.onPaymentCompleted(event);
        assertThat(storedSaga.getState()).isEqualTo("CONFIRMED");
        assertThat(storedSaga.getStepHistory()).extracting("step").containsExactly(
                "STARTED", "SEATS_LOCKED", "PAYMENT_PROCESSING", "PAYMENT_COMPLETED", "TICKET_ISSUED", "CONFIRMED");
        verifyNoInteractions(outbox, tickets, seats, locks, qrCodes);
    }

    @Test
    void voucherFlowKeepsOrderedHistoryAcrossNewEventIds() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), "DEMO10");
        ObjectNode voucher = voucherApplied();
        acceptFirstDelivery(voucher, "VoucherApplied");
        orchestrator.onVoucherApplied(voucher);
        int historySize = storedSaga.getStepHistory().size();
        voucher.put("eventId", UUID.randomUUID().toString());
        acceptFirstDelivery(voucher, "VoucherApplied");
        orchestrator.onVoucherApplied(voucher);
        assertThat(storedSaga.getStepHistory()).hasSize(historySize);
        prepareLockedTicket();
        ObjectNode payment = paymentCompleted();
        payment.withObject("/payload").put("amount", "90.00");
        acceptFirstDelivery(payment, "PaymentCompleted");
        orchestrator.onPaymentCompleted(payment);
        assertThat(storedSaga.getStepHistory()).extracting("step").containsExactly(
                "STARTED", "SEATS_LOCKED", "APPLY_VOUCHER_COMMAND", "VOUCHER_APPLIED",
                "PAYMENT_PROCESSING", "PAYMENT_COMPLETED", "TICKET_ISSUED", "CONFIRMED");
    }

    @Test
    void rollbackDoesNotConfirmSagaAuditOrReleaseLocks() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.STRIPE);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        prepareLockedTicket();
        ObjectNode event = paymentCompleted();
        acceptFirstDelivery(event, "PaymentCompleted");
        clearInvocations(sagas);
        TransactionSynchronizationManager.initSynchronization();

        orchestrator.onPaymentCompleted(event);
        TransactionSynchronizationManager.getSynchronizations()
                .forEach(callback -> callback.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));

        assertThat(storedSaga.getState()).isEqualTo("PAYMENT_PROCESSING");
        verify(sagas, never()).save(any(SagaInstanceState.class));
        verify(locks, never()).release(any());
    }

    @Test
    void paymentMismatchCannotIssueTickets() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        ObjectNode event = paymentCompleted();
        ((ObjectNode) event.get("payload")).put("amount", "1.00");
        acceptFirstDelivery(event, "PaymentCompleted");
        clearInvocations(outbox);

        assertThatThrownBy(() -> orchestrator.onPaymentCompleted(event))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("amount");

        verifyNoInteractions(tickets, seats, outbox);
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.PENDING_PAYMENT);
    }

    @Test
    void paymentInitiatedStoresPaymentIdAndCancelsPaymentOnExpiryOrLateArrival() {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        ObjectNode initiated = event("PaymentInitiated", "payment-service");
        initiated.withObject("/payload")
                .put("paymentId", paymentId.toString())
                .put("amount", "100.00")
                .put("method", "MOMO")
                .put("status", "PROCESSING");
        acceptFirstDelivery(initiated, "PaymentInitiated");

        orchestrator.onPaymentInitiated(initiated);

        assertThat(storedSaga.getPaymentId()).isEqualTo(paymentId);
        assertThat(storedSaga.getState()).isEqualTo("PAYMENT_PROCESSING");

        booking.setExpiresAt(OffsetDateTime.now().minusSeconds(5));
        when(bookings.findByIdAndDeletedAtIsNullForUpdate(booking.getId())).thenReturn(Optional.of(booking));
        when(bookings.expirePending(booking.getId(), booking.getExpiresAt().plusSeconds(10))).thenReturn(1);
        orchestrator.expireBooking(booking.getId(), booking.getExpiresAt().plusSeconds(10));

        ArgumentCaptor<BookingOutboxMessage> expiryCommands = ArgumentCaptor.forClass(BookingOutboxMessage.class);
        verify(outbox, times(2)).save(expiryCommands.capture());
        assertThat(expiryCommands.getAllValues()).extracting(BookingOutboxMessage::getEventType)
                .containsExactlyInAnyOrder("ReleaseSeatLocksCommand", "CancelPaymentCommand");
    }

    @Test
    void latePaymentInitiatedAfterTerminationQueuesCancelPaymentCommand() {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        booking.setStatus(BookingStatus.CANCELLED);
        ObjectNode initiated = event("PaymentInitiated", "payment-service");
        initiated.withObject("/payload")
                .put("paymentId", paymentId.toString())
                .put("amount", "100.00");
        acceptFirstDelivery(initiated, "PaymentInitiated");

        orchestrator.onPaymentInitiated(initiated);

        assertThat(storedSaga.getPaymentId()).isEqualTo(paymentId);
        assertThat(lastMessage(1).getEventType()).isEqualTo("CancelPaymentCommand");
    }

    @Test
    void paymentRefundedAndRefundFailedCloseLatePaymentRefundLifecycle() {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        booking.setStatus(BookingStatus.EXPIRED);
        storedSaga.getCompletedSteps().add("SEAT_LOCKS_RELEASED");

        ObjectNode latePaid = paymentCompleted();
        acceptFirstDelivery(latePaid, "PaymentCompleted");
        orchestrator.onPaymentCompleted(latePaid);
        assertThat(storedSaga.getState()).isEqualTo("REFUND_PENDING");
        assertThat(storedSaga.getCompensationState()).isEqualTo("REFUND_PENDING");
        assertThat(lastMessage(1).getEventType()).isEqualTo("RefundPaymentCommand");

        ObjectNode refundFailed = event("PaymentRefundFailed", "payment-service");
        refundFailed.withObject("/payload")
                .put("paymentId", paymentId.toString())
                .put("reason", "Gateway timeout");
        acceptFirstDelivery(refundFailed, "PaymentRefundFailed");
        orchestrator.onPaymentRefundFailed(refundFailed);
        assertThat(storedSaga.getState()).isEqualTo("MANUAL_REVIEW");
        assertThat(storedSaga.getCompensationState()).isEqualTo("MANUAL_REVIEW");

        ObjectNode refunded = event("PaymentRefunded", "payment-service");
        refunded.withObject("/payload")
                .put("paymentId", paymentId.toString())
                .put("amount", "100.00");
        acceptFirstDelivery(refunded, "PaymentRefunded");
        orchestrator.onPaymentRefunded(refunded);
        assertThat(storedSaga.getState()).isEqualTo("REFUNDED");
        assertThat(storedSaga.getCompensationState()).isEqualTo("COMPLETED");
    }

    @Test
    void flightDepartedAndCancelledTerminatePendingBookingsAndBlockOpenSeatsIdempotently() throws Exception {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        storedSaga.setPaymentId(paymentId);
        booking.setVoucherId(voucherId);
        when(bookings.findByFlightIdAndStatusAndDeletedAtIsNull(booking.getFlightId(), BookingStatus.PENDING_PAYMENT))
                .thenReturn(List.of(booking))
                .thenReturn(List.of());
        when(bookings.findByIdAndDeletedAtIsNullForUpdate(booking.getId())).thenReturn(Optional.of(booking));
        when(bookings.transitionPending(any(), any(), any())).thenReturn(1);
        when(seats.blockOpenSeatsByFlightId(booking.getFlightId())).thenReturn(2);

        UUID nilSaga = new UUID(0L, 0L);
        ObjectNode departed = event("FlightDeparted", "flight-catalog-service");
        departed.put("sagaId", nilSaga.toString());
        departed.withObject("/payload").put("flightId", booking.getFlightId().toString());
        UUID departedEventId = UUID.fromString(departed.get("eventId").asText());
        when(inbox.insertIfNew(departedEventId, nilSaga, "FlightDeparted")).thenReturn(1, 0);

        orchestrator.onFlightDeparted(departed);
        orchestrator.onFlightDeparted(departed);

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CANCELLED);
        verify(tickets, times(1)).voidLockedTickets(booking.getId());
        verify(seats, times(1)).blockOpenSeatsByFlightId(booking.getFlightId());
        ArgumentCaptor<BookingOutboxMessage> outboxCaptor = ArgumentCaptor.forClass(BookingOutboxMessage.class);
        verify(outbox, times(2)).save(outboxCaptor.capture());
        assertThat(outboxCaptor.getAllValues()).extracting(BookingOutboxMessage::getEventType)
                .containsExactlyInAnyOrder("RestoreVoucherCommand", "CancelPaymentCommand");

        ObjectNode cancelled = event("FlightStatusChanged", "flight-catalog-service");
        cancelled.put("sagaId", nilSaga.toString());
        cancelled.withObject("/payload")
                .put("flightId", booking.getFlightId().toString())
                .put("previousStatus", "SCHEDULED")
                .put("newStatus", "CANCELLED");
        UUID statusEventId = UUID.fromString(cancelled.get("eventId").asText());
        when(inbox.insertIfNew(statusEventId, nilSaga, "FlightStatusChanged")).thenReturn(1);

        orchestrator.onFlightStatusChanged(cancelled);
        verify(seats, times(2)).blockOpenSeatsByFlightId(booking.getFlightId());
        verify(outbox, times(2)).save(any());
    }

    @Test
    void recoverIncompleteSagasRequeuesMissingCommandsAndExpiresOverdueBookings() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.MOMO);
        storedSaga = SagaInstanceState.builder()
                .sagaId(booking.getSagaId())
                .bookingId(booking.getId())
                .userId(booking.getUserId())
                .flightId(booking.getFlightId())
                .state("SEATS_LOCKED")
                .voucherCode("DEMO10")
                .paymentMethod("MOMO")
                .seatLockOwner(lockOwner)
                .build();
        when(sagas.findByStateIn(BookingSagaOrchestrator.RECOVERABLE_STATES)).thenReturn(List.of(storedSaga));
        when(outbox.existsByMessageId(any())).thenReturn(false).thenReturn(true);

        int firstRun = orchestrator.recoverIncompleteSagas();
        int secondRun = orchestrator.recoverIncompleteSagas();

        assertThat(firstRun).isEqualTo(1);
        assertThat(secondRun).isZero();
        BookingOutboxMessage requeued = lastMessage(1);
        assertThat(requeued.getEventType()).isEqualTo("ApplyVoucherCommand");

        Booking overdueBooking = Booking.builder()
                .id(UUID.randomUUID()).sagaId(UUID.randomUUID()).userId(booking.getUserId())
                .flightId(booking.getFlightId()).status(BookingStatus.PENDING_PAYMENT)
                .subtotalAmount(new BigDecimal("100.00")).totalAmount(new BigDecimal("100.00"))
                .discountAmount(BigDecimal.ZERO).expiresAt(OffsetDateTime.now().minusMinutes(2)).build();
        SagaInstanceState overdueSaga = SagaInstanceState.builder()
                .sagaId(overdueBooking.getSagaId())
                .bookingId(overdueBooking.getId())
                .userId(overdueBooking.getUserId())
                .flightId(overdueBooking.getFlightId())
                .state("PAYMENT_PROCESSING")
                .paymentId(paymentId)
                .paymentMethod("MOMO")
                .seatLockOwner(lockOwner)
                .build();
        when(bookings.findBySagaIdAndDeletedAtIsNullForUpdate(overdueBooking.getSagaId()))
                .thenReturn(Optional.of(overdueBooking));
        when(bookings.expirePending(any(), any())).thenReturn(1);
        when(sagas.findById(overdueBooking.getSagaId())).thenReturn(Optional.of(overdueSaga));
        Ticket overdueTicket = Ticket.builder()
                .id(UUID.randomUUID()).bookingId(overdueBooking.getId()).seatId(seat.getId())
                .pnrCode("PNR999").status(TicketStatus.LOCKED).build();
        seat.setVersion(1L);
        when(tickets.findByBookingIdAndDeletedAtIsNull(overdueBooking.getId())).thenReturn(List.of(overdueTicket));
        when(seats.findById(seat.getId())).thenReturn(Optional.of(seat));

        boolean expiredRecovered = orchestrator.recoverSagaState(overdueSaga);
        assertThat(expiredRecovered).isTrue();
        assertThat(overdueBooking.getStatus()).isEqualTo(BookingStatus.EXPIRED);
    }

    @Test
    void orchestrationUsesSpringTransactionBoundaries() throws Exception {
        Transactional start = BookingSagaOrchestrator.class
                .getMethod("start", Booking.class, UUID.class, List.class, String.class)
                .getAnnotation(Transactional.class);
        assertThat(start).isNotNull();
        assertThat(start.propagation()).isEqualTo(Propagation.MANDATORY);
        for (String handler : List.of("onVoucherApplied", "onPaymentInitiated", "onPaymentCompleted",
                "onPaymentFailed", "onPaymentExpired", "onPaymentRefunded", "onPaymentRefundFailed",
                "onVoucherApplyFailed", "onVoucherRestored", "onFlightCreated", "onFlightDeparted",
                "onFlightStatusChanged", "onFlightCompleted", "releaseSeatLocks")) {
            Transactional transaction = BookingSagaOrchestrator.class.getMethod(handler, JsonNode.class)
                    .getAnnotation(Transactional.class);
            assertThat(transaction).isNotNull();
            assertThat(transaction.propagation()).isEqualTo(Propagation.REQUIRED);
        }
        Transactional recoverTx = BookingSagaOrchestrator.class
                .getMethod("recoverSagaState", SagaInstanceState.class)
                .getAnnotation(Transactional.class);
        assertThat(recoverTx).isNotNull();
        assertThat(recoverTx.propagation()).isEqualTo(Propagation.REQUIRED);
    }

    @Test
    void paymentFailureQueuesVoucherRestoreAndReleasesSeatsOnlyAfterCommit() throws Exception {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        booking.setVoucherId(voucherId);
        ObjectNode failure = paymentFailed();
        orchestrator.onPaymentFailed(failure);

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.PAYMENT_FAILED);
        assertThat(storedSaga.getState()).isEqualTo("COMPENSATING");
        ArgumentCaptor<BookingOutboxMessage> commands = ArgumentCaptor.forClass(BookingOutboxMessage.class);
        verify(outbox, times(2)).save(commands.capture());
        assertThat(commands.getAllValues()).extracting(BookingOutboxMessage::getEventType)
                .containsExactlyInAnyOrder("ReleaseSeatLocksCommand", "RestoreVoucherCommand");
        BookingOutboxMessage release = commands.getAllValues().stream()
                .filter(message -> message.getEventType().equals("ReleaseSeatLocksCommand")).findFirst().orElseThrow();
        BookingOutboxMessage restore = commands.getAllValues().stream()
                .filter(message -> message.getEventType().equals("RestoreVoucherCommand")).findFirst().orElseThrow();
        when(outbox.existsByMessageId(restore.getMessageId())).thenReturn(true);
        JsonNode command = mapper.readTree(release.getPayload());

        TransactionSynchronizationManager.initSynchronization();
        orchestrator.releaseSeatLocks(command);
        verify(seats).transitionLockedSeat(seat.getId(), lockOwner, seat.getVersion(), "AVAILABLE");
        verify(tickets).voidLockedTickets(booking.getId());
        verify(locks, never()).release(any());
        when(inbox.existsBySagaIdAndEventType(booking.getSagaId(), "ReleaseSeatLocksCommand")).thenReturn(true);
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        TransactionSynchronizationManager.clearSynchronization();
        verify(locks).release(new SeatLockManager.LockHandle(lockOwner, List.of("seat-lock")));
        assertThat(storedSaga.getCompensationState()).isEqualTo("PENDING");

        ObjectNode restored = event("VoucherRestored", "loyalty-voucher-service");
        restored.withObject("/payload").put("voucherId", voucherId.toString()).put("status", "AVAILABLE");
        when(inbox.existsBySagaIdAndEventType(booking.getSagaId(), "VoucherRestored")).thenReturn(true);
        orchestrator.onVoucherRestored(restored);
        assertThat(storedSaga.getCompensationState()).isEqualTo("COMPLETED");
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.PAYMENT_FAILED);

        clearInvocations(outbox);
        orchestrator.onPaymentFailed(failure);
        verify(outbox, never()).save(any());
        when(inbox.existsById(release.getMessageId())).thenReturn(true);
        orchestrator.releaseSeatLocks(command);
        verify(tickets, times(1)).voidLockedTickets(booking.getId());
        verify(seats, times(1)).transitionLockedSeat(seat.getId(), lockOwner, seat.getVersion(), "AVAILABLE");
        verify(locks, times(2)).release(any());
    }

    @Test
    void voucherFailureCancelsBookingWithoutRestoringUnappliedVoucher() {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        storedSaga.setState("SEATS_LOCKED");
        ObjectNode failure = event("VoucherApplyFailed", "loyalty-voucher-service");
        failure.withObject("/payload").put("code", "VOUCHER_NOT_FOUND").put("reason", "Unknown voucher");
        acceptFirstDelivery(failure, "VoucherApplyFailed");

        orchestrator.onVoucherApplyFailed(failure);

        assertThat(booking.getStatus()).isEqualTo(BookingStatus.CANCELLED);
        assertThat(storedSaga.getState()).isEqualTo("COMPENSATING");
        assertThat(lastMessage(1).getEventType()).isEqualTo("ReleaseSeatLocksCommand");
    }

    @Test
    void expiryUsesPersistedFiveMinuteDeadlineAndDoesNotExpireEarlyOrTwice() {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        OffsetDateTime createdAt = OffsetDateTime.now().minusMinutes(5);
        booking.setExpiresAt(createdAt.plusMinutes(5));
        when(bookings.findByIdAndDeletedAtIsNullForUpdate(booking.getId())).thenReturn(Optional.of(booking));
        when(bookings.expirePending(booking.getId(), booking.getExpiresAt())).thenReturn(1);

        orchestrator.expireBooking(booking.getId(), booking.getExpiresAt().minusNanos(1));
        verify(outbox, never()).save(any());
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.PENDING_PAYMENT);
        orchestrator.expireBooking(booking.getId(), booking.getExpiresAt());
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.EXPIRED);
        assertThat(storedSaga.getState()).isEqualTo("COMPENSATING");
        assertThat(lastMessage(1).getEventType()).isEqualTo("ReleaseSeatLocksCommand");
        orchestrator.expireBooking(booking.getId(), booking.getExpiresAt().plusSeconds(1));
        verify(outbox, times(1)).save(any());
    }

    @Test
    void changedSeatOwnerIsNeverReleased() throws Exception {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        orchestrator.onPaymentFailed(paymentFailed());
        JsonNode command = mapper.readTree(lastMessage(1).getPayload());
        seat.setLockToken(UUID.randomUUID());
        when(inbox.existsBySagaIdAndEventType(booking.getSagaId(), "SeatReleaseBlocked")).thenReturn(true);

        orchestrator.releaseSeatLocks(command);

        verify(seats, never()).transitionLockedSeat(any(), any(), any(), any());
        verify(tickets, never()).voidLockedTickets(any());
        verify(locks, never()).release(any());
        assertThat(storedSaga.getState()).isEqualTo("MANUAL_REVIEW");
    }

    @Test
    void failedSeatUpdateDoesNotReleaseRedisOrVoidTickets() throws Exception {
        BookingSagaOrchestrator orchestrator = prepareCompensation();
        orchestrator.onPaymentFailed(paymentFailed());
        JsonNode command = mapper.readTree(lastMessage(1).getPayload());
        when(seats.transitionLockedSeat(seat.getId(), lockOwner, seat.getVersion(), "AVAILABLE")).thenReturn(0);

        assertThatThrownBy(() -> orchestrator.releaseSeatLocks(command))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("changed concurrently");
        verify(tickets, never()).voidLockedTickets(any());
        verify(locks, never()).release(any());
    }

    private BookingSagaOrchestrator prepareCompensation() {
        BookingSagaOrchestrator orchestrator = orchestrator(PaymentMethod.STRIPE);
        orchestrator.start(booking, lockOwner, List.of(seat), null);
        prepareLockedTicket();
        seat.setVersion(1L);
        when(bookings.transitionPending(org.mockito.ArgumentMatchers.eq(booking.getId()), any(), any())).thenReturn(1);
        when(seats.transitionLockedSeat(seat.getId(), lockOwner, seat.getVersion(), "AVAILABLE")).thenReturn(1);
        when(flightCatalog.verifyFlightStatus(booking.getFlightId().toString())).thenReturn(
                com.aerosoa.flight.v1.VerifyFlightStatusResponse.newBuilder()
                        .setStatus(com.aerosoa.flight.v1.FlightStatus.SCHEDULED).build());
        clearInvocations(outbox);
        return orchestrator;
    }

    private ObjectNode paymentFailed() {
        ObjectNode failure = event("PaymentFailed", "payment-service");
        failure.withObject("/payload").put("paymentId", paymentId.toString())
                .put("code", "PAYMENT_DECLINED").put("reason", "Payment declined");
        acceptFirstDelivery(failure, "PaymentFailed");
        return failure;
    }

    private BookingSagaOrchestrator orchestrator(PaymentMethod method) {
        return new BookingSagaOrchestrator(bookings, seats, tickets, sagas, outbox, inbox,
                locks, qrCodes, mapper, method, flightCatalog);
    }

    private BookingOutboxMessage lastMessage(int total) {
        ArgumentCaptor<BookingOutboxMessage> messages = ArgumentCaptor.forClass(BookingOutboxMessage.class);
        verify(outbox, times(total)).save(messages.capture());
        return messages.getValue();
    }

    private void assertPaymentCommand(BookingOutboxMessage message, PaymentMethod method, String amount)
            throws Exception {
        assertThat(message.getEventType()).isEqualTo("InitiatePaymentCommand");
        assertThat(message.getExchangeName()).isEqualTo("aero.saga.commands");
        assertThat(message.getRoutingKey()).isEqualTo("payment.command.initiate_payment");
        JsonNode envelope = mapper.readTree(message.getPayload());
        assertThat(envelope.path("sagaId").asText()).isEqualTo(booking.getSagaId().toString());
        assertThat(envelope.path("commandId").asText()).isEqualTo(message.getMessageId().toString());
        JsonNode payload = envelope.path("payload");
        assertThat(payload.path("method").asText()).isEqualTo(method.name());
        assertThat(payload.path("amountSnapshot").asText()).isEqualTo(amount);
        assertThat(payload.path("bookingId").asText()).isEqualTo(booking.getId().toString());
        assertThat(payload.path("idempotencyKey").asText()).isEqualTo("booking-saga-" + booking.getSagaId());
        assertThat(payload.path("expiresAt").asText()).isEqualTo(booking.getExpiresAt().toInstant().toString());
    }

    private void acceptFirstDelivery(ObjectNode event, String type) {
        when(inbox.insertIfNew(UUID.fromString(event.path("eventId").asText()), booking.getSagaId(), type))
                .thenReturn(1, 0);
    }

    private ObjectNode voucherApplied() {
        ObjectNode event = event("VoucherApplied", "loyalty-voucher-service");
        event.withObject("/payload").put("voucherId", voucherId.toString())
                .put("discountAmount", "10.00").put("finalAmount", "90.00");
        return event;
    }

    private ObjectNode paymentCompleted() {
        ObjectNode event = event("PaymentCompleted", "payment-service");
        event.withObject("/payload").put("paymentId", paymentId.toString())
                .put("amount", "100.00").put("transactionReference", "bank-demo-reference");
        return event;
    }

    private ObjectNode event(String type, String producer) {
        ObjectNode event = mapper.createObjectNode()
                .put("eventId", UUID.randomUUID().toString()).put("eventType", type).put("eventVersion", 1)
                .put("occurredAt", OffsetDateTime.now().toInstant().toString()).put("producer", producer)
                .put("sagaId", booking.getSagaId().toString()).put("correlationId", booking.getSagaId().toString())
                .put("causationId", storedSaga.getLastCommandId().toString());
        event.putObject("payload").put("bookingId", booking.getId().toString());
        return event;
    }

    private Ticket prepareLockedTicket() {
        Ticket ticket = Ticket.builder().id(UUID.randomUUID()).bookingId(booking.getId())
                .seatId(seat.getId()).pnrCode("DEMO01").status(TicketStatus.LOCKED)
                .cabinClass(CabinClass.ECONOMY).build();
        when(tickets.findByBookingIdAndDeletedAtIsNull(booking.getId())).thenReturn(List.of(ticket));
        when(seats.findById(seat.getId())).thenReturn(Optional.of(seat));
        when(seats.transitionLockedSeat(seat.getId(), lockOwner, seat.getVersion(), SeatStatus.SOLD.name()))
                .thenReturn(1);
        when(qrCodes.issue(ticket, seat)).thenReturn("signed-ticket-qr");
        when(locks.handle(booking.getFlightId(), List.of("1A"), lockOwner))
                .thenReturn(new SeatLockManager.LockHandle(lockOwner, List.of("seat-lock")));
        return ticket;
    }
}
