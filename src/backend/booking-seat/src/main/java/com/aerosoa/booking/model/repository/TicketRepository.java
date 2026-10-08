package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.TicketStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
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

    @Query("select t from Ticket t, Booking b where t.bookingId = b.id and b.userId = :userId " +
            "and b.deletedAt is null and t.deletedAt is null order by t.createdAt desc")
    List<Ticket> findForUser(@Param("userId") UUID userId);
}
