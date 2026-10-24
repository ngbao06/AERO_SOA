package com.aerosoa.booking.middleware;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Set;
import java.util.UUID;

final class SagaEnvelopeValidator {
    private static final Set<String> FIELDS = Set.of("eventId", "commandId", "eventType", "eventVersion",
            "occurredAt", "producer", "sagaId", "correlationId", "causationId", "payload");

    private SagaEnvelopeValidator() {}

    static void validate(JsonNode envelope, String identityField) {
        if (envelope == null || !envelope.isObject()) {
            throw new IllegalArgumentException("Invalid Saga envelope");
        }
        envelope.fieldNames().forEachRemaining(field -> {
            if (!FIELDS.contains(field)) throw new IllegalArgumentException("Unknown Saga envelope field: " + field);
        });
        if (!envelope.path("eventVersion").isIntegralNumber()
                || !envelope.path("eventVersion").canConvertToInt()
                || envelope.path("eventVersion").intValue() != 1) {
            throw new IllegalArgumentException("Unsupported Saga eventVersion");
        }
        uuid(envelope, identityField);
        for (String field : new String[]{"eventId", "commandId", "sagaId", "correlationId", "causationId"}) {
            if (!field.equals("eventId") && !field.equals("commandId") || envelope.has(field)) uuid(envelope, field);
        }
        text(envelope, "eventType");
        text(envelope, "producer");
        try {
            OffsetDateTime.parse(text(envelope, "occurredAt"));
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Invalid Saga occurredAt: timezone required", ex);
        }
        if (!envelope.path("payload").isObject()) throw new IllegalArgumentException("Invalid Saga payload");
    }

    private static String text(JsonNode envelope, String field) {
        JsonNode value = envelope.path(field);
        if (!value.isTextual() || value.textValue().isBlank()) {
            throw new IllegalArgumentException("Invalid Saga " + field);
        }
        return value.textValue();
    }

    private static void uuid(JsonNode envelope, String field) {
        String value = text(envelope, field);
        if (!UUID.fromString(value).toString().equalsIgnoreCase(value)) {
            throw new IllegalArgumentException("Invalid Saga " + field);
        }
    }
}
