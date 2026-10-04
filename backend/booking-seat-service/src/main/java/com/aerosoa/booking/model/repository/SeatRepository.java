package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SeatRepository extends JpaRepository<Seat, UUID> {
    List<Seat> findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(UUID flightId);
    List<Seat> findByFlightIdAndCabinClassAndDeletedAtIsNullOrderBySeatNumber(UUID flightId, CabinClass cabinClass);
    Optional<Seat> findByFlightIdAndSeatNumberAndDeletedAtIsNull(UUID flightId, String seatNumber);
    List<Seat> findByLockTokenAndDeletedAtIsNull(UUID lockToken);
    long countByFlightIdAndStatusAndDeletedAtIsNull(UUID flightId, SeatStatus status);

    @Modifying
    @Query(nativeQuery = true, value = "UPDATE seats SET status = cast(:status as seat_status), lock_token = :lockToken, locked_until = :lockedUntil " +
            "WHERE id = :seatId AND deleted_at IS NULL AND " +
            "(status = 'AVAILABLE' OR (status = 'LOCKED' AND locked_until < :now))")
    int lockIfAvailable(@Param("seatId") UUID seatId,
                        @Param("status") String status,
                        @Param("lockToken") UUID lockToken,
                        @Param("lockedUntil") OffsetDateTime lockedUntil,
                        @Param("now") OffsetDateTime now);
}
