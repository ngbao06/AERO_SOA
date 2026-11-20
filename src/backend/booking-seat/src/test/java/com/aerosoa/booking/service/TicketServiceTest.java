package com.aerosoa.booking.service;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.client.PaymentVerificationClient;
import com.aerosoa.booking.client.PaymentVerificationClient.VerifiedUpgradePayment;
import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.controller.TicketController;
import com.aerosoa.booking.dto.response.PnrTicketResponse;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.Money;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TicketServiceTest {
    private final TicketRepository ticketRepository = mock(TicketRepository.class);
    private final SeatRepository seatRepository = mock(SeatRepository.class);
    private final BookingRepository bookingRepository = mock(BookingRepository.class);
    private final TicketQrCodeService qrCodeService = mock(TicketQrCodeService.class);
    private final SeatLockManager seatLockManager = mock(SeatLockManager.class);
    private final FlightCatalogGrpcClient flightCatalogGrpcClient = mock(FlightCatalogGrpcClient.class);
    private final PaymentVerificationClient paymentVerificationClient = mock(PaymentVerificationClient.class);

    @AfterEach
    void cleanupSync() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void upgradeRejectsDepartedCancelledMissingForgedWrongAmountWrongOwnerAndReplayPayment() {
        TicketService service = new TicketService(
                ticketRepository, seatRepository, bookingRepository, qrCodeService,
                seatLockManager, flightCatalogGrpcClient, paymentVerificationClient);
        UUID flightId = UUID.randomUUID();
        UUID seatId = UUID.randomUUID();
        UUID bookingId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        Ticket ticket = Ticket.builder()
                .id(UUID.randomUUID())
                .bookingId(bookingId)
                .seatId(seatId)
                .pnrCode("PNR123")
                .cabinClass(CabinClass.ECONOMY)
                .status(TicketStatus.ISSUED)
                .build();
        Seat currentSeat = Seat.builder()
                .id(seatId)
                .flightId(flightId)
                .seatNumber("12A")
                .cabinClass(CabinClass.ECONOMY)
                .status(SeatStatus.SOLD)
                .version(1L)
                .build();
        Booking booking = Booking.builder().id(bookingId).userId(ownerId).flightId(flightId).build();

        when(ticketRepository.findByIdAndDeletedAtIsNull(ticket.getId())).thenReturn(Optional.of(ticket));
        when(seatRepository.findById(seatId)).thenReturn(Optional.of(currentSeat));
        when(bookingRepository.findByIdAndDeletedAtIsNull(bookingId)).thenReturn(Optional.of(booking));

        // 1. Departed / Cancelled flights rejected
        when(flightCatalogGrpcClient.verifyFlightStatus(flightId.toString()))
                .thenReturn(VerifyFlightStatusResponse.newBuilder().setStatus(FlightStatus.DEPARTED).build());
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "PAY-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("DEPARTED");

        when(flightCatalogGrpcClient.verifyFlightStatus(flightId.toString()))
                .thenReturn(VerifyFlightStatusResponse.newBuilder().setStatus(FlightStatus.CANCELLED).build());
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "PAY-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("CANCELLED");

        when(flightCatalogGrpcClient.verifyFlightStatus(flightId.toString()))
                .thenReturn(openFlight("100.00", "250.00"));

        // 2. Missing paymentReference
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("paymentReference");

        // 3. Forged / unknown paymentReference
        when(paymentVerificationClient.verifyPaymentReference("FORGED-REF")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "FORGED-REF"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("could not be verified");

        // 4. Unpaid / PROCESSING payment
        when(paymentVerificationClient.verifyPaymentReference("PENDING-REF")).thenReturn(Optional.of(
                new VerifiedUpgradePayment("p-1", bookingId, ownerId, new BigDecimal("150.00"), "VND", "PROCESSING", "PENDING-REF")));
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "PENDING-REF"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("not completed");

        // 5. Wrong bookingId
        when(paymentVerificationClient.verifyPaymentReference("OTHER-BOOKING")).thenReturn(Optional.of(
                new VerifiedUpgradePayment("p-2", UUID.randomUUID(), ownerId, new BigDecimal("150.00"), "VND", "COMPLETED", "OTHER-BOOKING")));
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "OTHER-BOOKING"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("does not belong to this ticket booking");

        // 6. Wrong owner
        when(paymentVerificationClient.verifyPaymentReference("OTHER-OWNER")).thenReturn(Optional.of(
                new VerifiedUpgradePayment("p-3", bookingId, UUID.randomUUID(), new BigDecimal("150.00"), "VND", "COMPLETED", "OTHER-OWNER")));
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "OTHER-OWNER"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("owner does not match");

        // 7. Amount must match exactly (both underpayment and unrelated overpayment are rejected)
        when(paymentVerificationClient.verifyPaymentReference("LOW-AMOUNT")).thenReturn(Optional.of(
                new VerifiedUpgradePayment("p-4", bookingId, ownerId, new BigDecimal("100.00"), "VND", "COMPLETED", "LOW-AMOUNT")));
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "LOW-AMOUNT"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("exactly match");

        when(paymentVerificationClient.verifyPaymentReference("HIGH-AMOUNT")).thenReturn(Optional.of(
                new VerifiedUpgradePayment("p-5", bookingId, ownerId, new BigDecimal("250.00"), "VND", "COMPLETED", "HIGH-AMOUNT")));
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "HIGH-AMOUNT"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("exactly match");

        // A client-provided reason is informational and can never bypass authoritative payment verification.
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "LOYALTY_BENEFIT", null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("paymentReference");

        // 8. Replay attack (reference already used on another ticket)
        when(ticketRepository.existsByUpgradePaymentReferenceAndDeletedAtIsNull("REPLAY-REF")).thenReturn(true);
        assertThatThrownBy(() -> service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "REPLAY-REF"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("already been used");

        verifyNoInteractions(seatLockManager);
    }

    @Test
    void upgradeSucceedsWithAuthoritativePaymentAndHoldsRedisLockUntilTransactionAfterCompletion() {
        TicketService service = new TicketService(
                ticketRepository, seatRepository, bookingRepository, qrCodeService,
                seatLockManager, flightCatalogGrpcClient, paymentVerificationClient);
        UUID flightId = UUID.randomUUID();
        UUID bookingId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        Seat oldSeat = Seat.builder()
                .id(UUID.randomUUID()).flightId(flightId).seatNumber("12A")
                .cabinClass(CabinClass.ECONOMY).status(SeatStatus.SOLD).version(1L).build();
        Seat businessSeat = Seat.builder()
                .id(UUID.randomUUID()).flightId(flightId).seatNumber("2A")
                .cabinClass(CabinClass.BUSINESS).status(SeatStatus.AVAILABLE).version(0L).build();
        Ticket ticket = Ticket.builder()
                .id(UUID.randomUUID()).bookingId(bookingId).seatId(oldSeat.getId())
                .pnrCode("PNR456").cabinClass(CabinClass.ECONOMY).status(TicketStatus.ISSUED).build();
        Booking booking = Booking.builder().id(bookingId).userId(ownerId).flightId(flightId).build();
        SeatLockManager.LockHandle lock = new SeatLockManager.LockHandle(UUID.randomUUID(), List.of("2A"));

        when(ticketRepository.findByIdAndDeletedAtIsNull(ticket.getId())).thenReturn(Optional.of(ticket));
        when(seatRepository.findById(oldSeat.getId())).thenReturn(Optional.of(oldSeat));
        when(bookingRepository.findByIdAndDeletedAtIsNull(bookingId)).thenReturn(Optional.of(booking));
        when(flightCatalogGrpcClient.verifyFlightStatus(flightId.toString()))
                .thenReturn(openFlight("100.00", "250.00"));
        when(ticketRepository.existsByUpgradePaymentReferenceAndDeletedAtIsNull("PAY-REF-99")).thenReturn(false);
        when(paymentVerificationClient.verifyPaymentReference("PAY-REF-99")).thenReturn(Optional.of(
                new VerifiedUpgradePayment("p-99", bookingId, ownerId, new BigDecimal("150.00"), "VND", "COMPLETED", "PAY-REF-99")));
        when(seatRepository.findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(flightId))
                .thenReturn(List.of(oldSeat, businessSeat));
        when(seatLockManager.getLockTtl()).thenReturn(java.time.Duration.ofMinutes(5));
        when(seatLockManager.tryAcquire(flightId, List.of("2A"))).thenReturn(lock);
        when(seatRepository.lockIfAvailable(eq(businessSeat.getId()), eq("LOCKED"), eq(lock.ownerToken()), any(), any(), eq(0L)))
                .thenReturn(1);
        when(seatRepository.transitionLockedSeat(businessSeat.getId(), lock.ownerToken(), 1L, "SOLD"))
                .thenReturn(1);

        TransactionSynchronizationManager.initSynchronization();
        Map<String, Object> result = service.upgrade(ticket.getId(), CabinClass.BUSINESS, "PAID_UPGRADE", "PAY-REF-99");
        assertThat(result.get("seatNumber")).isEqualTo("2A");
        assertThat(result.get("upgradeFee")).isEqualTo("150.00");
        assertThat(ticket.getUpgradePaymentReference()).isEqualTo("PAY-REF-99");
        verify(seatLockManager, never()).release(any());

        TransactionSynchronizationManager.getSynchronizations()
                .forEach(sync -> sync.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(seatLockManager).release(lock);
    }

    @Test
    void ticketControllerAllowsOnlyAdminForOperationalActionsAndOwnerOrAdminForPnrLookup() throws Exception {
        TicketService service = mock(TicketService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new TicketController(service)).build();
        UUID ticketId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID flightId = UUID.randomUUID();
        String unknownRole = "UNKNOWN_ROLE";

        mvc.perform(post("/api/v1/tickets/verify")
                .header("X-User-Roles", unknownRole)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"pnrCode\":\"PNR1\",\"qrCode\":\"QR\",\"flightId\":\"" + flightId + "\"}"))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/v1/tickets/{id}/use", ticketId)
                .header("X-User-Roles", "PASSENGER"))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/v1/tickets/{id}/upgrade", ticketId)
                .header("X-User-Roles", "PASSENGER")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"targetCabinClass\":\"BUSINESS\",\"reason\":\"UPGRADE\"}"))
                .andExpect(status().isForbidden());

        when(service.getByPnr("PNR1", userId, false)).thenReturn(
                PnrTicketResponse.builder().ticketId(ticketId).pnrCode("PNR1").build());
        mvc.perform(get("/api/v1/tickets/pnr/PNR1")
                .header("X-User-Id", userId)
                .header("X-User-Roles", "PASSENGER"))
                .andExpect(status().isOk());

        String expectedRequestId = UUID.randomUUID().toString();
        when(service.use(ticketId)).thenReturn(Map.of("ticketId", ticketId, "status", TicketStatus.USED));
        mvc.perform(post("/api/v1/tickets/{id}/use", ticketId)
                .header("X-User-Roles", "ADMIN")
                .header("X-Request-Id", expectedRequestId))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.requestId").value(expectedRequestId));
    }

    @Test
    void verifyOwnerOnGetByPnrRejectsNonOwnerNonAdmin() {
        TicketService service = new TicketService(
                ticketRepository, seatRepository, bookingRepository, qrCodeService,
                seatLockManager, flightCatalogGrpcClient, paymentVerificationClient);
        UUID ownerId = UUID.randomUUID();
        UUID strangerId = UUID.randomUUID();
        Booking booking = Booking.builder().id(UUID.randomUUID()).userId(ownerId).build();
        Ticket ticket = Ticket.builder().id(UUID.randomUUID()).bookingId(booking.getId())
                .seatId(UUID.randomUUID()).pnrCode("PNR888").status(TicketStatus.ISSUED).cabinClass(CabinClass.ECONOMY).build();
        when(ticketRepository.findByPnrCodeAndDeletedAtIsNull("PNR888")).thenReturn(Optional.of(ticket));
        when(bookingRepository.findByIdAndDeletedAtIsNull(booking.getId())).thenReturn(Optional.of(booking));

        assertThatThrownBy(() -> service.getByPnr("PNR888", strangerId, false))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Ticket not found");
    }

    private VerifyFlightStatusResponse openFlight(String economy, String business) {
        return VerifyFlightStatusResponse.newBuilder()
                .setStatus(FlightStatus.SCHEDULED)
                .setBasePriceEconomy(Money.newBuilder().setCurrency("VND").setAmount(economy).build())
                .setBasePriceBusiness(Money.newBuilder().setCurrency("VND").setAmount(business).build())
                .build();
    }
}
