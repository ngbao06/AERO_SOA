package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.BookingInboxMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface BookingInboxRepository extends JpaRepository<BookingInboxMessage, UUID> {
    boolean existsBySagaIdAndEventType(UUID sagaId, String eventType);

    @Modifying
    @Query(value = "INSERT INTO booking_inbox_messages (event_id, saga_id, event_type, received_at) " +
            "VALUES (:eventId, :sagaId, :eventType, now()) ON CONFLICT (event_id) DO NOTHING", nativeQuery = true)
    int insertIfNew(@Param("eventId") UUID eventId,
                    @Param("sagaId") UUID sagaId,
                    @Param("eventType") String eventType);
}
