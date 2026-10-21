package com.aerosoa.booking.model.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SagaStepHistory {
    private String step;
    private Instant timestamp;
    private String result;
    private Map<String, Object> payload;
    private UUID eventId;
    private UUID commandId;
}
