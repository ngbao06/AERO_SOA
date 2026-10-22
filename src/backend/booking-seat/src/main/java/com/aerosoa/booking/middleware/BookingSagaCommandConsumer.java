package com.aerosoa.booking.middleware;

import com.aerosoa.booking.config.BookingSagaMessagingConfiguration;
import com.aerosoa.booking.service.BookingSagaOrchestrator;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.UUID;

@Component
public class BookingSagaCommandConsumer {
    private final ObjectMapper objectMapper;
    private final BookingSagaOrchestrator orchestrator;

    public BookingSagaCommandConsumer(ObjectMapper objectMapper, BookingSagaOrchestrator orchestrator) {
        this.objectMapper = objectMapper;
        this.orchestrator = orchestrator;
    }

    @RabbitListener(queues = BookingSagaMessagingConfiguration.COMMANDS_QUEUE,
            containerFactory = "bookingSagaListenerContainerFactory")
    public void consume(Message message) throws IOException {
        JsonNode envelope = objectMapper.readTree(message.getBody());
        if (envelope == null || !envelope.isObject()
                || !envelope.path("eventVersion").isIntegralNumber()
                || envelope.path("eventVersion").asInt() != 1
                || !"ReleaseSeatLocksCommand".equals(envelope.path("eventType").asText())
                || !envelope.path("commandId").isTextual() || !envelope.path("sagaId").isTextual()
                || !envelope.path("payload").isObject()) {
            throw new IllegalArgumentException("Invalid Booking Saga command envelope");
        }
        UUID.fromString(envelope.path("commandId").asText());
        UUID.fromString(envelope.path("sagaId").asText());
        orchestrator.releaseSeatLocks(envelope);
    }
}
