package com.aerosoa.booking.middleware;

import com.aerosoa.booking.config.BookingSagaMessagingConfiguration;
import com.aerosoa.booking.service.BookingSagaOrchestrator;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
public class BookingSagaEventConsumer {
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
        if (!envelope.path("eventVersion").canConvertToInt() || envelope.path("eventVersion").asInt() != 1) {
            throw new IllegalArgumentException("Unsupported Saga eventVersion");
        }
        if (!envelope.path("eventId").isTextual() || !envelope.path("sagaId").isTextual()
                || !envelope.path("payload").isObject()) {
            throw new IllegalArgumentException("Invalid Saga event envelope");
        }

        String eventType = envelope.path("eventType").asText();
        switch (eventType) {
            case "VoucherApplied" -> orchestrator.onVoucherApplied(envelope);
            case "PaymentCompleted" -> orchestrator.onPaymentCompleted(envelope);
            default -> throw new IllegalArgumentException("Unsupported Booking Saga event: " + eventType);
        }
    }
}
