package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.TicketStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TicketRepository extends JpaRepository<Ticket, UUID> {
    interface UsedTicketProjection {
        UUID getTicketId();
        UUID getBookingId();
        UUID getUserId();
        UUID getSeatId();
        String getPnrCode();
        CabinClass getCabinClass();
        TicketStatus getStatus();
        OffsetDateTime getUsedAt();
        BigDecimal getBookingTotalAmount();
    }
    List<Ticket> findByBookingIdAndDeletedAtIsNull(UUID bookingId);
    List<Ticket> findByDeletedAtIsNullOrderByCreatedAtDesc();
    Optional<Ticket> findByIdAndDeletedAtIsNull(UUID id);
    Optional<Ticket> findByPnrCodeAndDeletedAtIsNull(String pnrCode);
    List<Ticket> findByStatusAndDeletedAtIsNull(TicketStatus status);
    boolean existsBySeatIdAndStatusNotAndDeletedAtIsNull(UUID seatId, TicketStatus status);
    boolean existsByUpgradePaymentReferenceAndDeletedAtIsNull(String upgradePaymentReference);

    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE tickets SET status = 'VOIDED', updated_at = now() " +
            "WHERE booking_id = :bookingId AND deleted_at IS NULL AND status = 'LOCKED'", nativeQuery = true)
    int voidLockedTickets(@Param("bookingId") UUID bookingId);

    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE tickets t SET status = 'USED', used_at = COALESCE(t.used_at, :usedAt), updated_at = :usedAt " +
            "FROM bookings b " +
            "WHERE t.booking_id = b.id AND b.flight_id = :flightId " +
            "AND t.deleted_at IS NULL AND b.deleted_at IS NULL " +
            "AND t.status = 'ISSUED' AND b.status = 'CONFIRMED'", nativeQuery = true)
    int markIssuedTicketsUsedByFlightId(@Param("flightId") UUID flightId, @Param("usedAt") OffsetDateTime usedAt);

    @Query("select t from Ticket t, Booking b where t.bookingId = b.id and b.userId = :userId " +
            "and b.deletedAt is null and t.deletedAt is null order by t.createdAt desc")
    List<Ticket> findForUser(@Param("userId") UUID userId);

    @Query("select t.id as ticketId, b.id as bookingId, b.userId as userId, " +
            "t.seatId as seatId, t.pnrCode as pnrCode, t.cabinClass as cabinClass, " +
            "t.status as status, t.usedAt as usedAt, b.totalAmount as bookingTotalAmount " +
            "from Ticket t, Booking b, Seat s " +
            "where t.bookingId = b.id and t.seatId = s.id and s.flightId = :flightId " +
            "and t.status = :#{T(com.aerosoa.booking.model.enums.TicketStatus).USED} " +
            "and t.deletedAt is null and b.deletedAt is null and s.deletedAt is null " +
            "order by t.usedAt asc, t.createdAt asc")
    List<UsedTicketProjection> findUsedTicketsByFlightId(@Param("flightId") UUID flightId);
}
