package com.aerosoa.booking.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "booking_inbox_messages")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BookingInboxMessage {
    @Id
    @Column(name = "event_id")
    private UUID eventId;

    @Column(name = "saga_id", nullable = false)
    private UUID sagaId;

    @Column(name = "event_type", nullable = false, length = 80)
    private String eventType;

    @Column(name = "received_at", nullable = false, updatable = false)
    private OffsetDateTime receivedAt;

    @PrePersist
    protected void onCreate() {
        if (receivedAt == null) receivedAt = OffsetDateTime.now();
    }
}
