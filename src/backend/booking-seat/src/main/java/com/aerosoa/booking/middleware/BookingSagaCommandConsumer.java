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
        SagaEnvelopeValidator.validate(envelope, "commandId");
        if (!"ReleaseSeatLocksCommand".equals(envelope.path("eventType").asText())) {
            throw new IllegalArgumentException("Unsupported Booking Saga command");
        }
        orchestrator.releaseSeatLocks(envelope);
    }
}
