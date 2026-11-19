package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.OffsetDateTime;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface BookingRepository extends JpaRepository<Booking, UUID> {
    List<Booking> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId);
    List<Booking> findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, BookingStatus status);
    Optional<Booking> findByIdAndDeletedAtIsNull(UUID id);
    Optional<Booking> findBySagaIdAndDeletedAtIsNull(UUID sagaId);
    List<Booking> findByFlightIdAndStatusAndDeletedAtIsNull(UUID flightId, BookingStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from Booking b where b.id = :id and b.deletedAt is null")
    Optional<Booking> findByIdAndDeletedAtIsNullForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from Booking b where b.sagaId = :sagaId and b.deletedAt is null")
    Optional<Booking> findBySagaIdAndDeletedAtIsNullForUpdate(@Param("sagaId") UUID sagaId);

    @Query("select b.id from Booking b where b.deletedAt is null " +
            "and b.status = :#{T(com.aerosoa.booking.model.enums.BookingStatus).PENDING_PAYMENT} " +
            "and b.expiresAt <= :cutoff order by b.expiresAt, b.id")
    List<UUID> findExpiredPendingIds(@Param("cutoff") OffsetDateTime cutoff, Pageable pageable);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Booking b set b.status = :status, b.updatedAt = :updatedAt " +
            "where b.id = :id and b.deletedAt is null " +
            "and b.status = :#{T(com.aerosoa.booking.model.enums.BookingStatus).PENDING_PAYMENT}")
    int transitionPending(@Param("id") UUID id, @Param("status") BookingStatus status,
                          @Param("updatedAt") OffsetDateTime updatedAt);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Booking b set b.status = :#{T(com.aerosoa.booking.model.enums.BookingStatus).EXPIRED}, " +
            "b.updatedAt = :cutoff where b.id = :id and b.deletedAt is null " +
            "and b.status = :#{T(com.aerosoa.booking.model.enums.BookingStatus).PENDING_PAYMENT} " +
            "and b.expiresAt <= :cutoff")
    int expirePending(@Param("id") UUID id, @Param("cutoff") OffsetDateTime cutoff);
    Page<Booking> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, Pageable pageable);
    Page<Booking> findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, BookingStatus status, Pageable pageable);
    Page<Booking> findByUserIdAndFlightIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, UUID flightId, Pageable pageable);
    Page<Booking> findByUserIdAndFlightIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, UUID flightId, BookingStatus status, Pageable pageable);

    // Admin: query all bookings without user filter
    Page<Booking> findByDeletedAtIsNullOrderByCreatedAtDesc(Pageable pageable);
    Page<Booking> findByStatusAndDeletedAtIsNullOrderByCreatedAtDesc(BookingStatus status, Pageable pageable);
    Page<Booking> findByFlightIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID flightId, Pageable pageable);
    Page<Booking> findByFlightIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID flightId, BookingStatus status, Pageable pageable);
    boolean existsByFlightIdAndStatusAndDeletedAtIsNull(UUID flightId, BookingStatus status);
    long countByFlightIdAndStatusAndDeletedAtIsNull(UUID flightId, BookingStatus status);

    @Query("select distinct b.userId from Booking b where b.flightId = :flightId and b.status = :status and b.deletedAt is null")
    List<UUID> findDistinctUserIdsByFlightIdAndStatus(@Param("flightId") UUID flightId, @Param("status") BookingStatus status);
}
