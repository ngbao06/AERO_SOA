package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SeatRepository extends JpaRepository<Seat, UUID> {
    List<Seat> findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(UUID flightId);
    List<Seat> findByFlightIdAndCabinClassAndDeletedAtIsNullOrderBySeatNumber(UUID flightId, CabinClass cabinClass);
    Optional<Seat> findByFlightIdAndSeatNumberAndDeletedAtIsNull(UUID flightId, String seatNumber);
    List<Seat> findByLockTokenAndDeletedAtIsNull(UUID lockToken);
    long countByFlightIdAndStatusAndDeletedAtIsNull(UUID flightId, SeatStatus status);
}
