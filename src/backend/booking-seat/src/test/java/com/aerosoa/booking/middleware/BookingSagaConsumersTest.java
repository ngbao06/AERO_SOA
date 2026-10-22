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

import static org.assertj.core.api.Assertions.assertThatCode;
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
    @ValueSource(strings = {"VoucherApplied", "PaymentCompleted", "PaymentFailed", "PaymentExpired",
            "VoucherApplyFailed", "VoucherRestored", "VoucherRestoreFailed"})
    void dispatchesEverySupportedEvent(String eventType) throws Exception {
        ObjectNode event = event(eventType);

        events.consume(message(event));

        switch (eventType) {
            case "VoucherApplied" -> verify(orchestrator).onVoucherApplied(event);
            case "PaymentCompleted" -> verify(orchestrator).onPaymentCompleted(event);
            case "PaymentFailed" -> verify(orchestrator).onPaymentFailed(event);
            case "PaymentExpired" -> verify(orchestrator).onPaymentExpired(event);
            case "VoucherApplyFailed" -> verify(orchestrator).onVoucherApplyFailed(event);
            case "VoucherRestored" -> verify(orchestrator).onVoucherRestored(event);
            case "VoucherRestoreFailed" -> verify(orchestrator).onVoucherRestoreFailed(event);
            default -> throw new AssertionError("Unverified event type");
        }
        verifyNoMoreInteractions(orchestrator);
    }

    @Test
    void unknownValidEventReturnsNormallyForAutomaticAcknowledgement() throws Exception {
        Message message = message(event("FutureNotification"));
        message.getMessageProperties().setMessageId("delivery-message-id");

        assertThatCode(() -> events.consume(message)).doesNotThrowAnyException();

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
    @ValueSource(strings = {"eventId", "sagaId", "eventVersion", "payload", "eventType"})
    void malformedKnownEventEnvelopeDoesNotReachOrchestrator(String field) throws Exception {
        ObjectNode event = event("PaymentFailed");
        event.put(field, "invalid");
        if (field.equals("eventType")) event.put(field, " ");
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

    private ObjectNode event(String type) {
        ObjectNode event = mapper.createObjectNode();
        event.put("eventId", UUID.randomUUID().toString());
        event.put("sagaId", UUID.randomUUID().toString());
        event.put("eventVersion", 1);
        event.put("eventType", type);
        event.putObject("payload").put("bookingId", UUID.randomUUID().toString());
        return event;
    }

    private Message message(ObjectNode event) throws Exception {
        return new Message(mapper.writeValueAsBytes(event), new MessageProperties());
    }
}
