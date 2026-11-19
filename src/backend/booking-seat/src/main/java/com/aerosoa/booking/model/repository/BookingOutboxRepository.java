package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public interface BookingOutboxRepository extends JpaRepository<BookingOutboxMessage, UUID> {
    boolean existsByMessageId(UUID messageId);

    @Query(value = "SELECT * FROM booking_outbox_messages " +
            "WHERE (status = 'PENDING' AND next_attempt_at <= now()) " +
            "   OR (status = 'PROCESSING' AND (lease_expires_at IS NULL OR lease_expires_at <= now())) " +
            "ORDER BY created_at ASC LIMIT :batchSize FOR UPDATE SKIP LOCKED", nativeQuery = true)
    List<BookingOutboxMessage> lockPendingBatch(@Param("batchSize") int batchSize);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update BookingOutboxMessage m set m.status = 'PUBLISHED', m.publishedAt = :publishedAt, " +
            "m.lastError = null, m.claimToken = null, m.claimedBy = null, m.leaseExpiresAt = null " +
            "where m.id = :id and m.status = 'PROCESSING' and m.claimToken = :claimToken")
    int markPublishedIfOwned(@Param("id") UUID id,
                             @Param("claimToken") UUID claimToken,
                             @Param("publishedAt") OffsetDateTime publishedAt);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update BookingOutboxMessage m set m.status = :status, m.attemptCount = :attemptCount, " +
            "m.nextAttemptAt = :nextAttemptAt, m.lastError = :lastError, " +
            "m.claimToken = null, m.claimedBy = null, m.leaseExpiresAt = null " +
            "where m.id = :id and m.status = 'PROCESSING' and m.claimToken = :claimToken")
    int markFailureIfOwned(@Param("id") UUID id,
                           @Param("claimToken") UUID claimToken,
                           @Param("status") String status,
                           @Param("attemptCount") int attemptCount,
                           @Param("nextAttemptAt") OffsetDateTime nextAttemptAt,
                           @Param("lastError") String lastError);
}
