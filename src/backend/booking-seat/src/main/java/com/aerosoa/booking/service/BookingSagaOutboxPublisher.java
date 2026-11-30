package com.aerosoa.booking.service;

import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Slf4j
@Component
public class BookingSagaOutboxPublisher {
    private static final int BATCH_SIZE = 25;
    private static final int MAX_ATTEMPTS = 5;
    // Worst-case batch confirm is BATCH_SIZE * 5s = 125s; keep lease comfortably larger (180s).
    static final int CLAIM_LEASE_SECONDS = 180;

    private final BookingOutboxRepository outboxRepository;
    private final RabbitTemplate rabbitTemplate;
    private final TransactionTemplate transactionTemplate;
    private final String workerId;

    public BookingSagaOutboxPublisher(BookingOutboxRepository outboxRepository, RabbitTemplate rabbitTemplate) {
        this(outboxRepository, rabbitTemplate, null, "booking-outbox-" + UUID.randomUUID());
    }

    @Autowired
    public BookingSagaOutboxPublisher(BookingOutboxRepository outboxRepository,
                                      RabbitTemplate rabbitTemplate,
                                      PlatformTransactionManager transactionManager) {
        this(outboxRepository, rabbitTemplate, transactionManager, "booking-outbox-" + UUID.randomUUID());
    }

    BookingSagaOutboxPublisher(BookingOutboxRepository outboxRepository,
                               RabbitTemplate rabbitTemplate,
                               PlatformTransactionManager transactionManager,
                               String workerId) {
        this.outboxRepository = outboxRepository;
        this.rabbitTemplate = rabbitTemplate;
        this.transactionTemplate = transactionManager != null ? new TransactionTemplate(transactionManager) : null;
        this.workerId = workerId;
    }

    @Scheduled(fixedDelayString = "${booking.saga.outbox-poll-ms:1000}")
    public void publishPendingMessages() {
        UUID claimToken = UUID.randomUUID();
        List<BookingOutboxMessage> messages = executeInTransaction(() -> {
            List<BookingOutboxMessage> batch = outboxRepository.lockPendingBatch(BATCH_SIZE);
            if (batch == null || batch.isEmpty()) {
                return List.of();
            }
            OffsetDateTime leaseUntil = OffsetDateTime.now().plusSeconds(CLAIM_LEASE_SECONDS);
            for (BookingOutboxMessage outbox : batch) {
                if (outbox.getId() == null) {
                    outbox.setId(UUID.randomUUID());
                }
                outbox.setStatus("PROCESSING");
                outbox.setClaimToken(claimToken);
                outbox.setClaimedBy(workerId);
                outbox.setLeaseExpiresAt(leaseUntil);
            }
            outboxRepository.saveAll(batch);
            return batch;
        });

        if (messages == null || messages.isEmpty()) {
            return;
        }

        for (BookingOutboxMessage outbox : messages) {
            try {
                publishAndConfirm(outbox);
                OffsetDateTime publishedAt = OffsetDateTime.now();
                int updated = executeInTransaction(() ->
                        outboxRepository.markPublishedIfOwned(outbox.getId(), claimToken, publishedAt));
                if (updated == 1) {
                    outbox.setStatus("PUBLISHED");
                    outbox.setPublishedAt(publishedAt);
                    outbox.setLastError(null);
                    outbox.setClaimToken(null);
                    outbox.setClaimedBy(null);
                    outbox.setLeaseExpiresAt(null);
                } else {
                    log.warn("Outbox message {} lease {} lost before marking PUBLISHED by worker {}",
                            outbox.getMessageId(), claimToken, workerId);
                }
            } catch (Exception exception) {
                int attempts = outbox.getAttemptCount() + 1;
                String nextStatus = attempts >= MAX_ATTEMPTS ? "DEAD" : "PENDING";
                long delaySeconds = Math.min(60, 1L << attempts);
                OffsetDateTime nextAttemptAt = attempts >= MAX_ATTEMPTS
                        ? outbox.getNextAttemptAt()
                        : OffsetDateTime.now().plusSeconds(delaySeconds);

                int updated = executeInTransaction(() ->
                        outboxRepository.markFailureIfOwned(
                                outbox.getId(), claimToken, nextStatus, attempts,
                                nextAttemptAt, exception.getMessage()));
                if (updated == 1) {
                    outbox.setStatus(nextStatus);
                    outbox.setAttemptCount(attempts);
                    outbox.setNextAttemptAt(nextAttemptAt);
                    outbox.setLastError(exception.getMessage());
                    outbox.setClaimToken(null);
                    outbox.setClaimedBy(null);
                    outbox.setLeaseExpiresAt(null);
                    if ("DEAD".equals(nextStatus)) {
                        log.error("Booking Saga outbox message {} moved to DEAD after {} attempts",
                                outbox.getMessageId(), attempts, exception);
                    } else {
                        log.warn("Could not publish Saga message {} (attempt {}); retrying in {}s",
                                outbox.getMessageId(), attempts, delaySeconds, exception);
                    }
                } else {
                    log.warn("Outbox message {} lease {} lost before marking failure by worker {}",
                            outbox.getMessageId(), claimToken, workerId);
                }
            }
        }
    }

    private <T> T executeInTransaction(Supplier<T> action) {
        if (transactionTemplate == null) {
            return action.get();
        }
        return transactionTemplate.execute(status -> action.get());
    }

    private void publishAndConfirm(BookingOutboxMessage outbox) throws Exception {
        MessageProperties properties = new MessageProperties();
        properties.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        properties.setDeliveryMode(MessageDeliveryMode.PERSISTENT);
        properties.setMessageId(outbox.getMessageId().toString());
        properties.setCorrelationId(outbox.getSagaId().toString());
        properties.setHeader("eventType", outbox.getEventType());

        CorrelationData correlationData = new CorrelationData(outbox.getMessageId().toString());
        Message message = new Message(outbox.getPayload().getBytes(StandardCharsets.UTF_8), properties);
        rabbitTemplate.send(outbox.getExchangeName(), outbox.getRoutingKey(), message, correlationData);
        CorrelationData.Confirm confirm = correlationData.getFuture().get(5, TimeUnit.SECONDS);
        if (!confirm.isAck()) {
            throw new IllegalStateException("RabbitMQ publisher nack: " + confirm.getReason());
        }
        if (correlationData.getReturned() != null) {
            throw new IllegalStateException("RabbitMQ returned unroutable message: " + correlationData.getReturned());
        }
    }
}
