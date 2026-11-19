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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BookingSagaOutboxPublisherTest {
    @Test
    void retryPublishesStoredPayloadAndMessageIdUnchangedWithProcessingLeaseAndCas() {
        BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
        RabbitTemplate rabbit = mock(RabbitTemplate.class);
        UUID messageId = UUID.randomUUID();
        UUID sagaId = UUID.randomUUID();
        String payload = samplePayload(messageId, sagaId);
        BookingOutboxMessage stored = BookingOutboxMessage.builder()
                .id(UUID.randomUUID())
                .messageId(messageId).sagaId(sagaId).eventType("InitiatePaymentCommand")
                .exchangeName("aero.saga.commands").routingKey("payment.command.initiate_payment")
                .payload(payload).nextAttemptAt(OffsetDateTime.now()).build();

        when(outbox.lockPendingBatch(25)).thenReturn(List.of(stored));
        when(outbox.markFailureIfOwned(eq(stored.getId()), any(UUID.class), anyString(), anyInt(), any(), any()))
                .thenReturn(1);
        when(outbox.markPublishedIfOwned(eq(stored.getId()), any(UUID.class), any()))
                .thenReturn(1);

        AtomicInteger attempts = new AtomicInteger();
        doAnswer(invocation -> {
            // During broker confirm, status MUST be PROCESSING with a valid claim token and lease >= 125s
            assertThat(stored.getStatus()).isEqualTo("PROCESSING");
            assertThat(stored.getClaimToken()).isNotNull();
            assertThat(stored.getLeaseExpiresAt()).isAfter(OffsetDateTime.now().plusSeconds(120));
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
        assertThat(stored.getClaimToken()).isNull();

        publisher.publishPendingMessages();
        assertThat(stored.getStatus()).isEqualTo("PUBLISHED");
        assertThat(stored.getPublishedAt()).isNotNull();
        assertThat(stored.getLastError()).isNull();
        assertThat(stored.getClaimToken()).isNull();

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

    @Test
    void concurrentPublishersHonorClaimTokenOwnershipWhenConfirmIsSlow() throws Exception {
        BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
        RabbitTemplate slowRabbit = mock(RabbitTemplate.class);
        RabbitTemplate fastRabbit = mock(RabbitTemplate.class);

        UUID id = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();
        UUID sagaId = UUID.randomUUID();
        BookingOutboxMessage sharedRow = BookingOutboxMessage.builder()
                .id(id).messageId(messageId).sagaId(sagaId).eventType("InitiatePaymentCommand")
                .exchangeName("aero.saga.commands").routingKey("payment.command.initiate_payment")
                .payload(samplePayload(messageId, sagaId))
                .status("PENDING").nextAttemptAt(OffsetDateTime.now().minusSeconds(5)).build();

        // Track authoritative claim token in simulated DB row
        AtomicReference<UUID> dbClaimToken = new AtomicReference<>();
        AtomicReference<String> dbStatus = new AtomicReference<>("PENDING");
        CountDownLatch worker1Claimed = new CountDownLatch(1);
        CountDownLatch worker2Finished = new CountDownLatch(1);

        when(outbox.lockPendingBatch(25)).thenAnswer(inv -> {
            // Return snapshot copy so each worker has its own local object (like JPA detached entity)
            return List.of(BookingOutboxMessage.builder()
                    .id(sharedRow.getId()).messageId(sharedRow.getMessageId()).sagaId(sharedRow.getSagaId())
                    .eventType(sharedRow.getEventType()).exchangeName(sharedRow.getExchangeName())
                    .routingKey(sharedRow.getRoutingKey()).payload(sharedRow.getPayload())
                    .status(dbStatus.get()).nextAttemptAt(sharedRow.getNextAttemptAt()).build());
        });
        when(outbox.saveAll(any())).thenAnswer(inv -> {
            @SuppressWarnings("unchecked")
            List<BookingOutboxMessage> batch = (List<BookingOutboxMessage>) inv.getArgument(0);
            for (BookingOutboxMessage m : batch) {
                dbStatus.set(m.getStatus());
                dbClaimToken.set(m.getClaimToken());
            }
            return batch;
        });
        when(outbox.markPublishedIfOwned(eq(id), any(UUID.class), any())).thenAnswer(inv -> {
            UUID token = inv.getArgument(1);
            if ("PROCESSING".equals(dbStatus.get()) && token.equals(dbClaimToken.get())) {
                dbStatus.set("PUBLISHED");
                dbClaimToken.set(null);
                return 1;
            }
            return 0;
        });

        doAnswer(inv -> {
            worker1Claimed.countDown();
            // Simulate slow confirm during which worker2 reclaims after crash/expiry
            assertThat(worker2Finished.await(5, TimeUnit.SECONDS)).isTrue();
            CorrelationData correlation = inv.getArgument(3);
            correlation.getFuture().complete(new CorrelationData.Confirm(true, null));
            return null;
        }).when(slowRabbit).send(anyString(), anyString(), any(Message.class), any(CorrelationData.class));

        doAnswer(inv -> {
            CorrelationData correlation = inv.getArgument(3);
            correlation.getFuture().complete(new CorrelationData.Confirm(true, null));
            return null;
        }).when(fastRabbit).send(anyString(), anyString(), any(Message.class), any(CorrelationData.class));

        BookingSagaOutboxPublisher worker1 = new BookingSagaOutboxPublisher(outbox, slowRabbit, null, "worker-1");
        BookingSagaOutboxPublisher worker2 = new BookingSagaOutboxPublisher(outbox, fastRabbit, null, "worker-2");

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> f1 = pool.submit(worker1::publishPendingMessages);
            assertThat(worker1Claimed.await(5, TimeUnit.SECONDS)).isTrue();
            // Worker 2 reclaims expired lease and publishes cleanly
            worker2.publishPendingMessages();
            assertThat(dbStatus.get()).isEqualTo("PUBLISHED");
            worker2Finished.countDown();
            f1.get(5, TimeUnit.SECONDS);

            // Both workers attempted CAS update, only worker-2's valid token succeeded; state stays PUBLISHED
            verify(outbox, times(2)).markPublishedIfOwned(eq(id), any(UUID.class), any());
            assertThat(dbStatus.get()).isEqualTo("PUBLISHED");
            assertThat(dbClaimToken.get()).isNull();
        } finally {
            pool.shutdownNow();
        }
    }

    private String samplePayload(UUID messageId, UUID sagaId) {
        return """
                {"commandId":"%s","sagaId":"%s","eventType":"InitiatePaymentCommand",
                 "eventVersion":1,"occurredAt":"2026-10-21T00:00:00Z","producer":"booking-seat-service",
                 "correlationId":"%s","causationId":"%s",
                 "payload":{"bookingId":"%s","amountSnapshot":"100.00","method":"BANK_TRANSFER",
                 "idempotencyKey":"booking-saga-%s","expiresAt":"2026-10-21T00:15:00Z"}}
                """.formatted(messageId, sagaId, sagaId, sagaId, UUID.randomUUID(), sagaId);
    }
}
