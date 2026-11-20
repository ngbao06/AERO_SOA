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
        SagaEnvelopeValidator.validate(envelope, "eventId");

        String eventType = envelope.path("eventType").asText();
        switch (eventType) {
            case "VoucherApplied" -> orchestrator.onVoucherApplied(envelope);
            case "PaymentInitiated" -> orchestrator.onPaymentInitiated(envelope);
            case "PaymentCompleted" -> orchestrator.onPaymentCompleted(envelope);
            case "PaymentFailed" -> orchestrator.onPaymentFailed(envelope);
            case "PaymentExpired" -> orchestrator.onPaymentExpired(envelope);
            case "PaymentRefunded", "RefundCompleted" -> orchestrator.onPaymentRefunded(envelope);
            case "PaymentRefundFailed", "RefundFailed" -> orchestrator.onPaymentRefundFailed(envelope);
            case "VoucherApplyFailed" -> orchestrator.onVoucherApplyFailed(envelope);
            case "VoucherRestored" -> orchestrator.onVoucherRestored(envelope);
            case "VoucherRestoreFailed" -> orchestrator.onVoucherRestoreFailed(envelope);
            case "FlightStatusChanged" -> orchestrator.onFlightStatusChanged(envelope);
            case "FlightCreated" -> orchestrator.onFlightCreated(envelope);
            case "FlightDeparted" -> orchestrator.onFlightDeparted(envelope);
            case "FlightCompleted" -> orchestrator.onFlightCompleted(envelope);
            default -> {
                log.error("Unsupported Booking Saga event eventType={} messageId={} sagaId={}",
                        eventType, message.getMessageProperties().getMessageId() != null
                                ? message.getMessageProperties().getMessageId() : envelope.path("eventId").asText(),
                        envelope.path("sagaId").asText());
                throw new IllegalArgumentException("Unsupported Booking Saga event: " + eventType);
            }
        }
    }
}
