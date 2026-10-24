package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.request.LockSeatsRequest;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.repository.SeatRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SeatServiceTest {
    @Mock SeatRepository seats;
    @Mock SeatLockManager locks;
    private SeatService service;
    private final UUID flightId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final UUID owner = UUID.randomUUID();
    private final SeatLockManager.LockHandle handle = new SeatLockManager.LockHandle(owner, List.of("lock:seat:test:1A"));

    @BeforeEach
    void setUp() {
        service = new SeatService(seats, locks);
    }

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.clearSynchronization();
    }

    @Test
    void newLockUsesVersionAndIsReleasedWhenTransactionCommitFails() {
        Seat seat = seat();
        when(seats.findByFlightIdAndSeatNumberAndDeletedAtIsNull(flightId, "1A")).thenReturn(Optional.of(seat));
        when(locks.getLockTtl()).thenReturn(Duration.ofSeconds(300));
        when(locks.tryAcquire(flightId, List.of("1A"), userId)).thenReturn(handle);
        when(seats.lockIfAvailable(eq(seat.getId()), eq("LOCKED"), eq(owner), any(), any(), eq(7L))).thenReturn(1);
        TransactionSynchronizationManager.initSynchronization();

        assertThat(service.lock(request(), userId).getLockId()).isEqualTo(owner);

        verify(locks, never()).release(any());
        TransactionSynchronizationManager.getSynchronizations().forEach(callback -> callback.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(locks).release(handle);
    }

    @Test
    void rejectedSeatCasReleasesRedisWithoutReplacingTheError() {
        Seat seat = seat();
        when(seats.findByFlightIdAndSeatNumberAndDeletedAtIsNull(flightId, "1A")).thenReturn(Optional.of(seat));
        when(locks.getLockTtl()).thenReturn(Duration.ofSeconds(300));
        when(locks.tryAcquire(flightId, List.of("1A"), userId)).thenReturn(handle);
        assertThatThrownBy(() -> service.lock(request(), userId))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> assertThat(exception.getStatusCode().value()).isEqualTo(409));
        verify(locks).release(handle);
    }

    @Test
    void releaseUsesOwnerAndVersionThenDeletesRedisOnlyAfterCommit() {
        Seat seat = seat();
        seat.setStatus(SeatStatus.LOCKED);
        seat.setLockToken(owner);
        when(seats.findByLockTokenAndDeletedAtIsNullForUpdate(owner)).thenReturn(List.of(seat));
        when(locks.isOwnedBy(owner, userId)).thenReturn(true);
        when(locks.handle(flightId, List.of("1A"), owner)).thenReturn(handle);
        when(seats.transitionLockedSeat(seat.getId(), owner, 7L, "AVAILABLE")).thenReturn(1);
        TransactionSynchronizationManager.initSynchronization();

        service.release(owner, userId);

        verify(locks, never()).release(any());
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        verify(locks).release(handle);
        verify(seats, never()).save(any());
    }

    private Seat seat() {
        return Seat.builder().id(UUID.randomUUID()).flightId(flightId).seatNumber("1A").cabinClass(CabinClass.ECONOMY)
                .status(SeatStatus.AVAILABLE).version(7L).build();
    }

    private LockSeatsRequest request() {
        LockSeatsRequest request = new LockSeatsRequest();
        request.setFlightId(flightId);
        request.setSeatNumbers(List.of("1A"));
        return request;
    }
}
