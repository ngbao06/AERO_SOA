package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface BookingOutboxRepository extends JpaRepository<BookingOutboxMessage, UUID> {
    boolean existsByMessageId(UUID messageId);
    @Query(value = "SELECT * FROM booking_outbox_messages " +
            "WHERE status = 'PENDING' AND next_attempt_at <= now() " +
            "ORDER BY created_at ASC LIMIT :batchSize FOR UPDATE SKIP LOCKED", nativeQuery = true)
    List<BookingOutboxMessage> lockPendingBatch(@Param("batchSize") int batchSize);
}
