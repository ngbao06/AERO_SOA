package com.aerosoa.booking.service;

import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Slf4j
@Component
public class BookingSagaOutboxPublisher {
    private static final int BATCH_SIZE = 25;
    private static final int MAX_ATTEMPTS = 5;

    private final BookingOutboxRepository outboxRepository;
    private final RabbitTemplate rabbitTemplate;

    public BookingSagaOutboxPublisher(BookingOutboxRepository outboxRepository, RabbitTemplate rabbitTemplate) {
        this.outboxRepository = outboxRepository;
        this.rabbitTemplate = rabbitTemplate;
    }

    @Scheduled(fixedDelayString = "${booking.saga.outbox-poll-ms:1000}")
    @Transactional
    public void publishPendingMessages() {
        List<BookingOutboxMessage> messages = outboxRepository.lockPendingBatch(BATCH_SIZE);
        for (BookingOutboxMessage outbox : messages) {
            try {
                publishAndConfirm(outbox);
                outbox.setStatus("PUBLISHED");
                outbox.setPublishedAt(OffsetDateTime.now());
                outbox.setLastError(null);
            } catch (Exception exception) {
                registerFailure(outbox, exception);
            }
        }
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

    private void registerFailure(BookingOutboxMessage outbox, Exception exception) {
        int attempts = outbox.getAttemptCount() + 1;
        outbox.setAttemptCount(attempts);
        outbox.setLastError(exception.getMessage());
        if (attempts >= MAX_ATTEMPTS) {
            outbox.setStatus("DEAD");
            log.error("Booking Saga outbox message {} moved to DEAD after {} attempts",
                    outbox.getMessageId(), attempts, exception);
            return;
        }
        long delaySeconds = Math.min(60, 1L << attempts);
        outbox.setNextAttemptAt(OffsetDateTime.now().plusSeconds(delaySeconds));
        log.warn("Could not publish Saga message {} (attempt {}); retrying in {}s",
                outbox.getMessageId(), attempts, delaySeconds, exception);
    }
}
