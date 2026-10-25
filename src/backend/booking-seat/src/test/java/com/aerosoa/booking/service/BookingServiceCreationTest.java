package com.aerosoa.booking.service;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.config.SensitiveDataEncryptionService;
import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.request.BookingInitiateRequest;
import com.aerosoa.booking.dto.request.PassengerRequest;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.Money;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BookingServiceCreationTest {
    @Mock BookingRepository bookings;
    @Mock SeatRepository seats;
    @Mock TicketRepository tickets;
    @Mock SeatLockManager locks;
    @Mock SagaInstanceStateRepository sagas;
    @Mock SensitiveDataEncryptionService encryption;
    @Mock FlightCatalogGrpcClient flights;
    @Mock BookingSagaOrchestrator orchestrator;
    private BookingService service;
    private final UUID flightId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final UUID owner = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new BookingService(bookings, seats, tickets, locks, sagas, encryption, flights, orchestrator);
    }

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "abc", "0", "-1", "0.00"})
    void malformedOrNonpositivePriceIs422WithFlightAndFareContext(String amount) {
        assertThatThrownBy(() -> ReflectionTestUtils.invokeMethod(service, "parsePrice", amount, flightId, CabinClass.ECONOMY))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> {
                    assertThat(exception.getStatusCode().value()).isEqualTo(422);
                    assertThat(exception.getReason()).contains(flightId.toString(), "ECONOMY");
                });
    }

    @Test
    void validPriceIsPreserved() {
        BigDecimal price = ReflectionTestUtils.invokeMethod(service, "parsePrice", "1234567.89", flightId, CabinClass.BUSINESS);
        assertThat(price).isEqualByComparingTo("1234567.89");
    }

    @Test
    void legacyCreateUsesCatalogPriceStartsSagaAndPreservesDeadlineAndPassengerOrder() {
        Seat economy = lockedSeat("2A", CabinClass.ECONOMY, OffsetDateTime.now().plusSeconds(80));
        Seat business = lockedSeat("1A", CabinClass.BUSINESS, OffsetDateTime.now().plusSeconds(100));
        stubLegacy(List.of(business, economy));
        stubPersistence();
        BookingCreateRequest request = legacyRequest(List.of(passenger("Economy passenger"), passenger("Business passenger")));
        request.setSeatNumbers(List.of("2A", "1A"));
        request.setVoucherCode("SUMMER");

        var response = service.create(request, userId);

        assertThat(response.getTotalAmount()).isEqualByComparingTo("350.00");
        assertThat(response.getStatus()).isEqualTo(BookingStatus.PENDING_PAYMENT);
        assertThat(response.getExpiresAt()).isEqualTo(economy.getLockedUntil());
        verify(flights).verifyFlightStatus(flightId.toString());
        verify(orchestrator).start(any(Booking.class), eq(owner), eq(List.of(economy, business)), eq("SUMMER"));
        ArgumentCaptor<Ticket> savedTickets = ArgumentCaptor.forClass(Ticket.class);
        verify(tickets, times(2)).save(savedTickets.capture());
        assertThat(savedTickets.getAllValues()).extracting(Ticket::getSeatId).containsExactly(economy.getId(), business.getId());
        assertThat(savedTickets.getAllValues()).extracting(Ticket::getPassengerFullName)
                .containsExactly("Economy passenger", "Business passenger");
        verify(locks, never()).tryAcquire(any(), any(), any());
        verifyNoInteractions(sagas);
    }

    @Test
    void legacySeatNumbersRemainOptional() {
        Seat seat = lockedSeat("1A", CabinClass.ECONOMY, OffsetDateTime.now().plusMinutes(2));
        stubLegacy(List.of(seat));
        stubPersistence();
        var response = service.create(legacyRequest(List.of(passenger("Passenger"))), userId);
        assertThat(response.getTotalAmount()).isEqualByComparingTo("100.00");
        verify(orchestrator).start(any(Booking.class), eq(owner), eq(List.of(seat)), eq(null));
    }

    @Test
    void delayedFlightCanBeBookedAccordingToSagaSpecification() {
        Seat seat = lockedSeat("1A", CabinClass.ECONOMY, OffsetDateTime.now().plusMinutes(2));
        stubLegacy(List.of(seat));
        when(flights.verifyFlightStatus(flightId.toString())).thenReturn(flight("100.00").toBuilder()
                .setStatus(FlightStatus.DELAYED).build());
        stubPersistence();
        assertThat(service.create(legacyRequest(List.of(passenger("Passenger"))), userId).getStatus())
                .isEqualTo(BookingStatus.PENDING_PAYMENT);
    }

    @Test
    void legacyLockCannotCreateSecondActiveBooking() {
        Seat seat = lockedSeat("1A", CabinClass.ECONOMY, OffsetDateTime.now().plusMinutes(2));
        stubLegacy(List.of(seat));
        when(tickets.existsBySeatIdAndStatusNotAndDeletedAtIsNull(seat.getId(), TicketStatus.VOIDED)).thenReturn(true);
        assertThatThrownBy(() -> service.create(legacyRequest(List.of(passenger("Passenger"))), userId))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> assertThat(exception.getStatusCode().value()).isEqualTo(409));
        verifyNoInteractions(bookings, orchestrator);
    }

    @Test
    void legacyWrongOwnerIs404() {
        Seat seat = lockedSeat("1A", CabinClass.ECONOMY, OffsetDateTime.now().plusMinutes(2));
        when(flights.verifyFlightStatus(flightId.toString())).thenReturn(flight("100.00"));
        when(seats.findByLockTokenAndDeletedAtIsNullForUpdate(owner)).thenReturn(List.of(seat));
        assertThatThrownBy(() -> service.create(legacyRequest(List.of(passenger("Passenger"))), userId))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> assertThat(exception.getStatusCode().value()).isEqualTo(404));
        verifyNoInteractions(bookings, orchestrator);
    }

    @Test
    void legacySeatListMustMatchItsLock() {
        stubLegacy(List.of(lockedSeat("1A", CabinClass.ECONOMY, OffsetDateTime.now().plusMinutes(2))));
        BookingCreateRequest request = legacyRequest(List.of(passenger("Passenger")));
        request.setSeatNumbers(List.of("9Z"));
        assertThatThrownBy(() -> service.create(request, userId))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> assertThat(exception.getStatusCode().value()).isEqualTo(400));
        verifyNoInteractions(bookings, orchestrator);
    }

    @Test
    void initiateUsesRefreshedVersionAndStartsSagaWithinExistingTransaction() {
        Seat available = availableSeat();
        Seat refreshed = stubInitiate(available);
        stubPersistence();
        TransactionSynchronizationManager.initSynchronization();

        var response = service.initiate(initiateRequest(), userId);

        assertThat(response.getTotalAmount()).isEqualByComparingTo("100.00");
        assertThat(response.getLockId()).isEqualTo(owner);
        verify(orchestrator).start(any(Booking.class), eq(owner), eq(List.of(refreshed)), eq(null));
        TransactionSynchronizationManager.getSynchronizations().forEach(callback -> callback.afterCompletion(TransactionSynchronization.STATUS_COMMITTED));
        verify(locks, never()).release(any());
    }

    @Test
    void commitFailureReleasesNewlyAcquiredLock() {
        stubInitiate(availableSeat());
        stubPersistence();
        TransactionSynchronizationManager.initSynchronization();
        service.initiate(initiateRequest(), userId);
        verify(locks, never()).release(any());
        TransactionSynchronizationManager.getSynchronizations().forEach(callback -> callback.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(locks).release(new SeatLockManager.LockHandle(owner, List.of("lock:seat:test:1A")));
    }

    @Test
    void synchronousFailurePreservesCauseAndReleasesAcquiredLock() {
        stubInitiate(availableSeat());
        stubPersistence();
        RuntimeException cause = new IllegalStateException("outbox unavailable");
        doThrow(cause).when(orchestrator).start(any(), any(), any(), any());
        assertThatThrownBy(() -> service.initiate(initiateRequest(), userId)).isSameAs(cause);
        verify(locks).release(any());
    }

    @Test
    void badCatalogPriceRejectsInitiateBeforeLockOrPersistence() {
        when(flights.verifyFlightStatus(flightId.toString())).thenReturn(flight("abc"));
        when(seats.findByFlightIdAndSeatNumberAndDeletedAtIsNull(flightId, "1A")).thenReturn(Optional.of(availableSeat()));
        assertThatThrownBy(() -> service.initiate(initiateRequest(), userId))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> assertThat(exception.getStatusCode().value()).isEqualTo(422));
        verifyNoInteractions(locks, bookings, tickets, orchestrator);
    }

    @Test
    void authorizedCancellationDelegatesToAtomicSagaCompensation() {
        UUID bookingId = UUID.randomUUID();
        Booking booking = Booking.builder().id(bookingId).userId(userId).flightId(flightId)
                .status(BookingStatus.PENDING_PAYMENT).build();
        when(bookings.findByIdAndDeletedAtIsNull(bookingId)).thenReturn(Optional.of(booking));
        when(orchestrator.cancelBooking(bookingId, "Changed plans")).thenAnswer(invocation -> {
            booking.setStatus(BookingStatus.CANCELLED);
            return booking;
        });
        assertThat(service.cancel(bookingId, userId, "Changed plans").getStatus()).isEqualTo(BookingStatus.CANCELLED);
        verify(orchestrator).cancelBooking(bookingId, "Changed plans");
        verify(bookings, never()).save(any());
        verifyNoInteractions(sagas);
    }

    @Test
    void cancellationForAnotherOwnerCannotReachCompensation() {
        UUID bookingId = UUID.randomUUID();
        when(bookings.findByIdAndDeletedAtIsNull(bookingId)).thenReturn(Optional.of(Booking.builder()
                .id(bookingId).userId(UUID.randomUUID()).status(BookingStatus.PENDING_PAYMENT).build()));
        assertThatThrownBy(() -> service.cancel(bookingId, userId, "Changed plans"))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> assertThat(exception.getStatusCode().value()).isEqualTo(404));
        verifyNoInteractions(orchestrator, sagas);
    }

    private void stubLegacy(List<Seat> locked) {
        when(flights.verifyFlightStatus(flightId.toString())).thenReturn(flight("100.00"));
        when(seats.findByLockTokenAndDeletedAtIsNullForUpdate(owner)).thenReturn(locked);
        when(locks.isOwnedBy(owner, userId)).thenReturn(true);
    }

    private void stubPersistence() {
        when(bookings.save(any())).thenAnswer(invocation -> {
            Booking booking = invocation.getArgument(0);
            booking.setId(UUID.randomUUID());
            return booking;
        });
    }

    private Seat stubInitiate(Seat available) {
        when(flights.verifyFlightStatus(flightId.toString())).thenReturn(flight("100.00"));
        when(seats.findByFlightIdAndSeatNumberAndDeletedAtIsNull(flightId, "1A")).thenReturn(Optional.of(available));
        when(locks.getLockTtl()).thenReturn(Duration.ofSeconds(300));
        when(locks.tryAcquire(flightId, List.of("1A"), userId))
                .thenReturn(new SeatLockManager.LockHandle(owner, List.of("lock:seat:test:1A")));
        when(seats.lockIfAvailable(eq(available.getId()), eq("LOCKED"), eq(owner), any(), any(), eq(2L))).thenReturn(1);
        Seat refreshed = lockedSeat("1A", CabinClass.ECONOMY, OffsetDateTime.now().plusMinutes(5));
        refreshed.setId(available.getId());
        refreshed.setVersion(3L);
        when(seats.findById(available.getId())).thenReturn(Optional.of(refreshed));
        return refreshed;
    }

    private Seat availableSeat() {
        return Seat.builder().id(UUID.randomUUID()).flightId(flightId).seatNumber("1A")
                .cabinClass(CabinClass.ECONOMY).status(SeatStatus.AVAILABLE).version(2L).build();
    }

    private Seat lockedSeat(String number, CabinClass cabin, OffsetDateTime deadline) {
        return Seat.builder().id(UUID.randomUUID()).flightId(flightId).seatNumber(number).cabinClass(cabin)
                .status(SeatStatus.LOCKED).lockToken(owner).lockedUntil(deadline).version(3L).build();
    }

    private VerifyFlightStatusResponse flight(String economyPrice) {
        return VerifyFlightStatusResponse.newBuilder().setFlightId(flightId.toString()).setStatus(FlightStatus.SCHEDULED)
                .setBasePriceEconomy(Money.newBuilder().setAmount(economyPrice))
                .setBasePriceBusiness(Money.newBuilder().setAmount("250.00")).build();
    }

    private BookingCreateRequest legacyRequest(List<PassengerRequest> passengers) {
        BookingCreateRequest request = new BookingCreateRequest();
        request.setFlightId(flightId);
        request.setSeatLockId(owner);
        request.setPassengers(passengers);
        return request;
    }

    private BookingInitiateRequest initiateRequest() {
        BookingInitiateRequest request = new BookingInitiateRequest();
        request.setFlightId(flightId);
        request.setSeatNumbers(List.of("1A"));
        request.setPassengers(List.of(passenger("Passenger")));
        return request;
    }

    private PassengerRequest passenger(String name) {
        PassengerRequest passenger = new PassengerRequest();
        passenger.setFullName(name);
        return passenger;
    }
}
