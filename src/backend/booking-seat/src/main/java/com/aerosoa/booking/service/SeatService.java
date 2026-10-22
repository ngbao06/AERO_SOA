package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.request.LockSeatsRequest;
import com.aerosoa.booking.dto.response.SeatLockResponse;
import com.aerosoa.booking.dto.response.SeatMapResponse;
import com.aerosoa.booking.dto.response.SeatResponse;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.repository.SeatRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.HashSet;
import java.util.UUID;

@Service
public class SeatService {
    private final SeatRepository seatRepository;
    private final SeatLockManager seatLockManager;

    public SeatService(SeatRepository seatRepository, SeatLockManager seatLockManager) {
        this.seatRepository = seatRepository;
        this.seatLockManager = seatLockManager;
    }

    public SeatMapResponse list(UUID flightId, CabinClass cabinClass, boolean includeTemporaryLocks) {
        List<SeatResponse> seats = seatRepository.findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(flightId).stream()
                .filter(seat -> cabinClass == null || seat.getCabinClass() == cabinClass)
                .map(this::toResponse)
                .filter(seat -> includeTemporaryLocks || !seat.isTemporarilyLocked())
                .toList();
        return SeatMapResponse.builder().flightId(flightId).items(seats).build();
    }

    @Transactional
    public SeatLockResponse lock(LockSeatsRequest request, UUID userId) {
        if (new HashSet<>(request.getSeatNumbers()).size() != request.getSeatNumbers().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seat numbers must be unique");
        }
        List<Seat> locked = request.getSeatNumbers().stream().map(number -> seatRepository.findByFlightIdAndSeatNumberAndDeletedAtIsNull(request.getFlightId(), number).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat not found: " + number))).toList();
        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime expiresAt = now.plus(seatLockManager.getLockTtl());
        SeatLockManager.LockHandle lock = seatLockManager.tryAcquire(request.getFlightId(), request.getSeatNumbers(), userId);
        if (lock == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already locked by another passenger");
        boolean transactionOwnsCleanup = releaseOnRollback(lock);
        try {
            for (Seat seat : locked) {
                if (seat.getStatus() != SeatStatus.AVAILABLE ||
                        seatRepository.lockIfAvailable(seat.getId(), SeatStatus.LOCKED.name(), lock.ownerToken(), expiresAt, now, seat.getVersion()) != 1) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already locked by another passenger");
                }
            }
            return SeatLockResponse.builder().lockId(lock.ownerToken()).flightId(request.getFlightId()).seatNumbers(request.getSeatNumbers()).expiresAt(expiresAt).build();
        } catch (RuntimeException exception) {
            if (!transactionOwnsCleanup) {
                try {
                    seatLockManager.release(lock);
                } catch (RuntimeException releaseFailure) {
                    exception.addSuppressed(releaseFailure);
                }
            }
            throw exception;
        }
    }

    @Transactional
    public void release(UUID lockId, UUID userId) {
        List<Seat> seats = seatRepository.findByLockTokenAndDeletedAtIsNullForUpdate(lockId);
        if (seats.isEmpty() || !seatLockManager.isOwnedBy(lockId, userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat lock not found");
        }
        SeatLockManager.LockHandle handle = seatLockManager.handle(
            seats.get(0).getFlightId(),
            seats.stream().map(Seat::getSeatNumber).toList(),
            lockId);
        for (Seat seat : seats) {
            if (seatRepository.transitionLockedSeat(seat.getId(), lockId, seat.getVersion(), SeatStatus.AVAILABLE.name()) != 1) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock changed before release");
            }
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    seatLockManager.release(handle);
                }
            });
        } else {
            seatLockManager.release(handle);
        }
    }

    private boolean releaseOnRollback(SeatLockManager.LockHandle lock) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return false;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) seatLockManager.release(lock);
            }
        });
        return true;
    }

    private SeatResponse toResponse(Seat seat) {
        boolean temporary = seat.getStatus() == SeatStatus.LOCKED
            && seat.getLockedUntil() != null
            && seat.getLockedUntil().isAfter(OffsetDateTime.now());
        return SeatResponse.builder().id(seat.getId()).seatNumber(seat.getSeatNumber()).cabinClass(seat.getCabinClass()).status(seat.getStatus()).temporarilyLocked(temporary).build();
    }
}
