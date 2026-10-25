package com.aerosoa.booking.service;

import com.aerosoa.booking.model.entity.BookingOutboxMessage;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BookingSagaOutboxPublisherTest {
    @Test
    void retryPublishesStoredPayloadAndMessageIdUnchanged() {
        BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
        RabbitTemplate rabbit = mock(RabbitTemplate.class);
        UUID messageId = UUID.randomUUID();
        UUID sagaId = UUID.randomUUID();
        String payload = """
                {"commandId":"%s","sagaId":"%s","eventType":"InitiatePaymentCommand",
                 "eventVersion":1,"occurredAt":"2026-10-21T00:00:00Z","producer":"booking-seat-service",
                 "correlationId":"%s","causationId":"%s",
                 "payload":{"bookingId":"%s","amountSnapshot":"100.00","method":"BANK_TRANSFER",
                 "idempotencyKey":"booking-saga-%s","expiresAt":"2026-10-21T00:15:00Z"}}
                """.formatted(messageId, sagaId, sagaId, sagaId, UUID.randomUUID(), sagaId);
        BookingOutboxMessage stored = BookingOutboxMessage.builder()
                .messageId(messageId).sagaId(sagaId).eventType("InitiatePaymentCommand")
                .exchangeName("aero.saga.commands").routingKey("payment.command.initiate_payment")
                .payload(payload).nextAttemptAt(OffsetDateTime.now()).build();
        when(outbox.lockPendingBatch(25)).thenReturn(List.of(stored));
        AtomicInteger attempts = new AtomicInteger();
        doAnswer(invocation -> {
            CorrelationData correlation = invocation.getArgument(3);
            boolean ack = attempts.incrementAndGet() > 1;
            correlation.getFuture().complete(new CorrelationData.Confirm(ack, ack ? null : "try again"));
            return null;
        }).when(rabbit).send(anyString(), anyString(), any(Message.class), any(CorrelationData.class));
        BookingSagaOutboxPublisher publisher = new BookingSagaOutboxPublisher(outbox, rabbit);

        publisher.publishPendingMessages();
        assertThat(stored.getStatus()).isEqualTo("PENDING");
        assertThat(stored.getAttemptCount()).isEqualTo(1);
        assertThat(stored.getLastError()).contains("nack");
        assertThat(stored.getNextAttemptAt()).isAfter(OffsetDateTime.now());
        publisher.publishPendingMessages();

        assertThat(stored.getStatus()).isEqualTo("PUBLISHED");
        assertThat(stored.getPublishedAt()).isNotNull();
        assertThat(stored.getLastError()).isNull();
        ArgumentCaptor<Message> sent = ArgumentCaptor.forClass(Message.class);
        verify(rabbit, times(2)).send(eq("aero.saga.commands"), eq("payment.command.initiate_payment"),
                sent.capture(), any(CorrelationData.class));
        for (Message message : sent.getAllValues()) {
            assertThat(new String(message.getBody(), StandardCharsets.UTF_8)).isEqualTo(payload);
            assertThat(message.getMessageProperties().getMessageId()).isEqualTo(messageId.toString());
            assertThat(message.getMessageProperties().getCorrelationId()).isEqualTo(sagaId.toString());
            assertThat(message.getMessageProperties().getDeliveryMode()).isEqualTo(MessageDeliveryMode.PERSISTENT);
        }
    }
}
