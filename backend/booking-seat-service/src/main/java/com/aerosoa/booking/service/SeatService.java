package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.request.LockSeatsRequest;
import com.aerosoa.booking.dto.response.SeatLockResponse;
import com.aerosoa.booking.dto.response.SeatResponse;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.repository.SeatRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class SeatService {
    private final SeatRepository seatRepository;
    public SeatService(SeatRepository seatRepository) { this.seatRepository = seatRepository; }

    public List<SeatResponse> list(UUID flightId) {
        return seatRepository.findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(flightId).stream().map(this::toResponse).toList();
    }

    @Transactional
    public SeatLockResponse lock(LockSeatsRequest request) {
        UUID lockId = UUID.randomUUID();
        OffsetDateTime expiresAt = OffsetDateTime.now().plusMinutes(5);
        List<Seat> locked = request.getSeatNumbers().stream().map(number -> seatRepository.findByFlightIdAndSeatNumberAndDeletedAtIsNull(request.getFlightId(), number).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat not found: " + number))).toList();
        if (locked.stream().anyMatch(seat -> seat.getStatus() != SeatStatus.AVAILABLE && (seat.getLockedUntil() == null || seat.getLockedUntil().isAfter(OffsetDateTime.now())))) throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already locked");
        locked.forEach(seat -> { seat.setStatus(SeatStatus.LOCKED); seat.setLockToken(lockId); seat.setLockedUntil(expiresAt); seatRepository.save(seat); });
        return SeatLockResponse.builder().lockId(lockId).flightId(request.getFlightId()).seatNumbers(request.getSeatNumbers()).expiresAt(expiresAt).build();
    }

    @Transactional
    public void release(UUID lockId) {
        List<Seat> seats = seatRepository.findByLockTokenAndDeletedAtIsNull(lockId);
        if (seats.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat lock not found");
        seats.forEach(seat -> { seat.setStatus(SeatStatus.AVAILABLE); seat.setLockToken(null); seat.setLockedUntil(null); seatRepository.save(seat); });
    }

    private SeatResponse toResponse(Seat seat) {
        boolean temporary = seat.getLockToken() != null && seat.getLockedUntil() != null && seat.getLockedUntil().isAfter(OffsetDateTime.now());
        return SeatResponse.builder().id(seat.getId()).seatNumber(seat.getSeatNumber()).cabinClass(seat.getCabinClass()).status(seat.getStatus()).temporarilyLocked(temporary).build();
    }
}
