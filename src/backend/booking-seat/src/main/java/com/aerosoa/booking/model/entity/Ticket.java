package com.aerosoa.booking.model.entity;

import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.TicketStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcType;
import org.hibernate.dialect.PostgreSQLEnumJdbcType;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "tickets")
@Data @NoArgsConstructor @AllArgsConstructor @Builder
public class Ticket {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "booking_id", nullable = false)
    private UUID bookingId;

    // Đảm bảo 1 ghế chỉ xuất 1 vé
    @Column(name = "seat_id", nullable = false, unique = true)
    private UUID seatId;

    @Column(name = "pnr_code", nullable = false, length = 10, unique = true)
    private String pnrCode;

    @Enumerated(EnumType.STRING)
    @JdbcType(PostgreSQLEnumJdbcType.class)
    @Column(nullable = false, columnDefinition = "ticket_status")
    private TicketStatus status = TicketStatus.LOCKED;

    @Enumerated(EnumType.STRING)
    @JdbcType(PostgreSQLEnumJdbcType.class)
    @Column(name = "cabin_class", nullable = false, columnDefinition = "cabin_class")
    private CabinClass cabinClass;

    @Column(name = "passenger_full_name", nullable = false, length = 255)
    private String passengerFullName;

    @Column(name = "passenger_identity_document", length = 2048)
    private String passengerIdentityDocument;

    @Column(name = "upgrade_payment_reference", length = 120)
    private String upgradePaymentReference;

    @Column(name = "issued_at")
    private OffsetDateTime issuedAt;

    @Column(name = "used_at")
    private OffsetDateTime usedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = OffsetDateTime.now();
        this.updatedAt = this.createdAt;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }
}