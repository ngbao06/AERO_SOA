package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import jakarta.persistence.LockModeType;

public interface SeatRepository extends JpaRepository<Seat, UUID> {
    List<Seat> findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(UUID flightId);
    List<Seat> findByFlightIdAndCabinClassAndDeletedAtIsNullOrderBySeatNumber(UUID flightId, CabinClass cabinClass);
    Optional<Seat> findByFlightIdAndSeatNumberAndDeletedAtIsNull(UUID flightId, String seatNumber);
    List<Seat> findByLockTokenAndDeletedAtIsNull(UUID lockToken);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Seat s where s.lockToken = :lockToken and s.deletedAt is null order by s.seatNumber")
    List<Seat> findByLockTokenAndDeletedAtIsNullForUpdate(@Param("lockToken") UUID lockToken);
    long countByFlightIdAndStatusAndDeletedAtIsNull(UUID flightId, SeatStatus status);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(nativeQuery = true, value = "UPDATE seats SET status = cast(:status as seat_status), lock_token = :lockToken, locked_until = :lockedUntil, " +
            "version = version + 1, updated_at = now() WHERE id = :seatId AND deleted_at IS NULL " +
            "AND status = 'AVAILABLE' AND version = :expectedVersion " +
            "AND :lockedUntil > :now AND :lockedUntil > clock_timestamp()")
    int lockIfAvailable(@Param("seatId") UUID seatId,
                        @Param("status") String status,
                        @Param("lockToken") UUID lockToken,
                        @Param("lockedUntil") OffsetDateTime lockedUntil,
                        @Param("now") OffsetDateTime now,
                        @Param("expectedVersion") Long expectedVersion);

    @Modifying(flushAutomatically = true)
    @Query(nativeQuery = true, value = "UPDATE seats SET status = cast(:nextStatus as seat_status), lock_token = NULL, locked_until = NULL, " +
            "version = version + 1, updated_at = now() WHERE id = :seatId AND deleted_at IS NULL " +
            "AND status = 'LOCKED' AND lock_token = :lockToken AND version = :expectedVersion " +
            "AND (:nextStatus <> 'SOLD' OR locked_until > clock_timestamp())")
    int transitionLockedSeat(@Param("seatId") UUID seatId,
                             @Param("lockToken") UUID lockToken,
                             @Param("expectedVersion") Long expectedVersion,
                             @Param("nextStatus") String nextStatus);

    @Modifying(flushAutomatically = true)
    @Query(nativeQuery = true, value = "UPDATE seats SET status = 'AVAILABLE', lock_token = NULL, locked_until = NULL, " +
            "version = version + 1, updated_at = now() WHERE id = :seatId AND deleted_at IS NULL " +
            "AND status = 'LOCKED' AND lock_token = :lockToken AND version = :expectedVersion AND locked_until <= :cutoff")
    int expireLockedSeat(@Param("seatId") UUID seatId,
                         @Param("lockToken") UUID lockToken,
                         @Param("expectedVersion") Long expectedVersion,
                         @Param("cutoff") OffsetDateTime cutoff);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(nativeQuery = true, value = "UPDATE seats SET status = 'BLOCKED', lock_token = NULL, locked_until = NULL, " +
            "version = version + 1, updated_at = now() WHERE flight_id = :flightId AND deleted_at IS NULL " +
            "AND status IN ('AVAILABLE', 'LOCKED')")
    int blockOpenSeatsByFlightId(@Param("flightId") UUID flightId);

    @Modifying(flushAutomatically = true)
    @Query(nativeQuery = true, value = "INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, version, created_at, updated_at) " +
            "VALUES (gen_random_uuid(), :flightId, :seatNumber, CAST(:cabinClass AS cabin_class), 'AVAILABLE', 0, now(), now()) " +
            "ON CONFLICT (flight_id, seat_number) WHERE deleted_at IS NULL DO NOTHING")
    int insertIfAbsent(@Param("flightId") UUID flightId,
                       @Param("seatNumber") String seatNumber,
                       @Param("cabinClass") String cabinClass);
}
