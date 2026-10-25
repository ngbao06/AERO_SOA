package com.aerosoa.booking.model.entity;

import lombok.Builder;
import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@Document(collection = "saga_instance_states")
public class SagaInstanceState {
    @Id
    private UUID sagaId;
    private UUID bookingId;
    private UUID userId;
    private UUID flightId;
    private String state;
    private List<String> completedSteps;
    private String compensationState;
    private String compensationReason;
    private UUID seatLockOwner;
    private UUID paymentId;
    private UUID voucherId;
    private String voucherCode;
    private BigDecimal amountSnapshot;
    private String paymentMethod;
    private UUID lastCommandId;
    private UUID lastEventId;
    @Builder.Default
    private List<SagaStepHistory> stepHistory = new ArrayList<>();
    private int attempts;
    private Instant nextRetryAt;
    @Version
    private Long version;
    private Instant createdAt;
    private Instant updatedAt;
}
