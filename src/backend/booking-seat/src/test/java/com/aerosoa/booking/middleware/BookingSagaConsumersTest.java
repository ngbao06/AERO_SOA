package com.aerosoa.booking.middleware;

import com.aerosoa.booking.service.BookingSagaOrchestrator;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;

@ExtendWith(MockitoExtension.class)
class BookingSagaConsumersTest {
    private final ObjectMapper mapper = new ObjectMapper();
    @Mock private BookingSagaOrchestrator orchestrator;
    private BookingSagaEventConsumer events;
    private BookingSagaCommandConsumer commands;

    @BeforeEach
    void setUp() {
        events = new BookingSagaEventConsumer(mapper, orchestrator);
        commands = new BookingSagaCommandConsumer(mapper, orchestrator);
    }

    @ParameterizedTest
    @ValueSource(strings = {"VoucherApplied", "PaymentInitiated", "PaymentCompleted", "PaymentFailed",
            "PaymentExpired", "PaymentRefunded", "RefundCompleted", "PaymentRefundFailed", "RefundFailed",
            "VoucherApplyFailed", "VoucherRestored", "VoucherRestoreFailed",
            "FlightCreated", "FlightStatusChanged", "FlightDeparted", "FlightCompleted"})
    void dispatchesEverySupportedEvent(String eventType) throws Exception {
        ObjectNode event = event(eventType);

        events.consume(message(event));

        switch (eventType) {
            case "VoucherApplied" -> verify(orchestrator).onVoucherApplied(event);
            case "PaymentInitiated" -> verify(orchestrator).onPaymentInitiated(event);
            case "PaymentCompleted" -> verify(orchestrator).onPaymentCompleted(event);
            case "PaymentFailed" -> verify(orchestrator).onPaymentFailed(event);
            case "PaymentExpired" -> verify(orchestrator).onPaymentExpired(event);
            case "PaymentRefunded", "RefundCompleted" -> verify(orchestrator).onPaymentRefunded(event);
            case "PaymentRefundFailed", "RefundFailed" -> verify(orchestrator).onPaymentRefundFailed(event);
            case "VoucherApplyFailed" -> verify(orchestrator).onVoucherApplyFailed(event);
            case "VoucherRestored" -> verify(orchestrator).onVoucherRestored(event);
            case "VoucherRestoreFailed" -> verify(orchestrator).onVoucherRestoreFailed(event);
            case "FlightCreated" -> verify(orchestrator).onFlightCreated(event);
            case "FlightStatusChanged" -> verify(orchestrator).onFlightStatusChanged(event);
            case "FlightDeparted" -> verify(orchestrator).onFlightDeparted(event);
            case "FlightCompleted" -> verify(orchestrator).onFlightCompleted(event);
            default -> throw new AssertionError("Unverified event type");
        }
        verifyNoMoreInteractions(orchestrator);
    }

    @Test
    void unknownValidEventFailsForRetryAndDeadLettering() throws Exception {
        Message message = message(event("FutureNotification"));
        message.getMessageProperties().setMessageId("delivery-message-id");

        assertThatThrownBy(() -> events.consume(message)).isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(orchestrator);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "not-json", "null", "[]", "{}"})
    void malformedBodiesRemainFailuresForRetryAndDeadLettering(String body) {
        Message message = new Message(body.getBytes(StandardCharsets.UTF_8), new MessageProperties());

        assertThatThrownBy(() -> events.consume(message)).isInstanceOf(Exception.class);

        verifyNoInteractions(orchestrator);
    }

    @ParameterizedTest
    @ValueSource(strings = {"eventId", "sagaId", "eventVersion", "payload", "eventType", "occurredAt", "producer", "correlationId", "causationId"})
    void malformedKnownEventEnvelopeDoesNotReachOrchestrator(String field) throws Exception {
        ObjectNode event = event("PaymentFailed");
        event.put(field, "invalid");
        if (field.equals("eventType") || field.equals("producer")) event.put(field, " ");
        Message message = message(event);

        assertThatThrownBy(() -> events.consume(message)).isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(orchestrator);
    }

    @Test
    void malformedKnownEventPayloadIsNotSwallowed() throws Exception {
        ObjectNode event = event("PaymentFailed");
        doThrow(new IllegalArgumentException("Missing bookingId")).when(orchestrator).onPaymentFailed(event);

        assertThatThrownBy(() -> events.consume(message(event)))
                .isInstanceOf(IllegalArgumentException.class).hasMessage("Missing bookingId");
    }

    @Test
    void dispatchesDocumentedReleaseSeatLocksCommand() throws Exception {
        ObjectNode command = event("ReleaseSeatLocksCommand");
        command.remove("eventId");
        command.put("commandId", UUID.randomUUID().toString());

        commands.consume(message(command));

        verify(orchestrator).releaseSeatLocks(command);
        verifyNoMoreInteractions(orchestrator);
    }

    @Test
    void malformedCommandRetainsRetryAndDeadLetterBehavior() throws Exception {
        ObjectNode command = event("ReleaseSeatLocksCommand");
        command.put("commandId", "invalid");

        assertThatThrownBy(() -> commands.consume(message(command))).isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(orchestrator);
    }

    @ParameterizedTest
    @ValueSource(strings = {"occurredAt", "producer", "correlationId", "causationId", "sagaId", "eventVersion", "payload", "eventType"})
    void bothConsumersRejectMissingFields(String field) throws Exception {
        ObjectNode envelope = event("PaymentCompleted");
        envelope.remove(field);
        assertThatThrownBy(() -> events.consume(message(envelope))).isInstanceOf(IllegalArgumentException.class);
        envelope.put("eventType", "ReleaseSeatLocksCommand");
        if (field.equals("eventType")) envelope.remove(field);
        envelope.remove("eventId");
        envelope.put("commandId", UUID.randomUUID().toString());
        assertThatThrownBy(() -> commands.consume(message(envelope))).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(orchestrator);
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026-10-24T10:00:00", "yesterday", "2026-02-30T10:00:00Z"})
    void rejectsInvalidOrUnzonedTimestamp(String timestamp) throws Exception {
        ObjectNode envelope = event("PaymentCompleted");
        envelope.put("occurredAt", timestamp);
        assertThatThrownBy(() -> events.consume(message(envelope))).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(orchestrator);
    }

    @Test
    void rejectsUnknownFieldsAndOverflowVersion() throws Exception {
        ObjectNode envelope = event("PaymentCompleted");
        envelope.put("extra", true);
        assertThatThrownBy(() -> events.consume(message(envelope))).isInstanceOf(IllegalArgumentException.class);
        envelope.remove("extra");
        envelope.put("eventVersion", 4294967297L);
        assertThatThrownBy(() -> events.consume(message(envelope))).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(orchestrator);
    }

    private ObjectNode event(String type) {
        ObjectNode event = mapper.createObjectNode();
        event.put("eventId", UUID.randomUUID().toString());
        event.put("sagaId", UUID.randomUUID().toString());
        event.put("occurredAt", "2026-10-24T10:00:00+07:00");
        event.put("producer", "test-service");
        event.put("correlationId", UUID.randomUUID().toString());
        event.put("causationId", UUID.randomUUID().toString());
        event.put("eventVersion", 1);
        event.put("eventType", type);
        event.putObject("payload").put("bookingId", UUID.randomUUID().toString());
        return event;
    }

    private Message message(ObjectNode event) throws Exception {
        return new Message(mapper.writeValueAsBytes(event), new MessageProperties());
    }
}
