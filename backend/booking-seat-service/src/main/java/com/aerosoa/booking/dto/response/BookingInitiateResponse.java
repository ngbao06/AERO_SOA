package com.aerosoa.booking.dto.response;

import com.aerosoa.booking.model.enums.BookingStatus;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
public class BookingInitiateResponse {
    @JsonProperty("id")
    private UUID bookingId;
    private UUID userId;
    private UUID flightId;
    private BookingStatus status;
    private BigDecimal subtotalAmount;
    private BigDecimal discountAmount;
    private BigDecimal totalAmount;
    private UUID sagaId;
    private UUID lockId;
    private List<String> lockedSeats;
    private OffsetDateTime expiresAt;
    private OffsetDateTime paymentDeadline;
    private List<TicketResponse> tickets;
}
