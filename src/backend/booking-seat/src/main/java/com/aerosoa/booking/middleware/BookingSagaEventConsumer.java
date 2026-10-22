package com.aerosoa.booking.middleware;

import com.aerosoa.booking.config.BookingSagaMessagingConfiguration;
import com.aerosoa.booking.service.BookingSagaOrchestrator;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.util.UUID;

@Component
public class BookingSagaEventConsumer {
    private static final Logger log = LoggerFactory.getLogger(BookingSagaEventConsumer.class);
    private final ObjectMapper objectMapper;
    private final BookingSagaOrchestrator orchestrator;

    public BookingSagaEventConsumer(ObjectMapper objectMapper, BookingSagaOrchestrator orchestrator) {
        this.objectMapper = objectMapper;
        this.orchestrator = orchestrator;
    }

    @RabbitListener(queues = BookingSagaMessagingConfiguration.EVENTS_QUEUE,
            containerFactory = "bookingSagaListenerContainerFactory")
    public void consume(Message message) throws IOException {
        JsonNode envelope = objectMapper.readTree(message.getBody());
        if (envelope == null || !envelope.isObject()) {
            throw new IllegalArgumentException("Invalid Saga event envelope");
        }
        if (!envelope.path("eventVersion").isIntegralNumber() || envelope.path("eventVersion").asInt() != 1) {
            throw new IllegalArgumentException("Unsupported Saga eventVersion");
        }
        if (!envelope.path("eventId").isTextual() || !envelope.path("sagaId").isTextual()
                || !envelope.path("eventType").isTextual() || envelope.path("eventType").asText().isBlank()
                || !envelope.path("payload").isObject()) {
            throw new IllegalArgumentException("Invalid Saga event envelope");
        }
        UUID.fromString(envelope.path("eventId").asText());
        UUID.fromString(envelope.path("sagaId").asText());

        String eventType = envelope.path("eventType").asText();
        switch (eventType) {
            case "VoucherApplied" -> orchestrator.onVoucherApplied(envelope);
            case "PaymentCompleted" -> orchestrator.onPaymentCompleted(envelope);
            case "PaymentFailed" -> orchestrator.onPaymentFailed(envelope);
            case "PaymentExpired" -> orchestrator.onPaymentExpired(envelope);
            case "VoucherApplyFailed" -> orchestrator.onVoucherApplyFailed(envelope);
            case "VoucherRestored" -> orchestrator.onVoucherRestored(envelope);
            case "VoucherRestoreFailed" -> orchestrator.onVoucherRestoreFailed(envelope);
            default -> log.warn("Ignoring unsupported Booking Saga event eventType={} messageId={}",
                    eventType, message.getMessageProperties().getMessageId() != null
                            ? message.getMessageProperties().getMessageId() : envelope.path("eventId").asText());
        }
    }
}
