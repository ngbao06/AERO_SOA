package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.TicketStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TicketRepository extends JpaRepository<Ticket, UUID> {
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

    @Query("select t from Ticket t, Booking b where t.bookingId = b.id and b.userId = :userId " +
            "and b.deletedAt is null and t.deletedAt is null order by t.createdAt desc")
    List<Ticket> findForUser(@Param("userId") UUID userId);
}
