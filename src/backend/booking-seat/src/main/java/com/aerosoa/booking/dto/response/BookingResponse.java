package com.aerosoa.booking.dto.response;

import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.dto.response.TicketResponse;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
public class BookingResponse {
    @JsonProperty("id")
    private UUID bookingId;
    private UUID userId;
    private UUID flightId;
    private BookingStatus status;
    @JsonSerialize(using = MoneyStringSerializer.class)
    private BigDecimal subtotalAmount;
    @JsonSerialize(using = MoneyStringSerializer.class)
    private BigDecimal discountAmount;
    @JsonSerialize(using = MoneyStringSerializer.class)
    private BigDecimal totalAmount;
    private UUID sagaId;
    private OffsetDateTime expiresAt;
    private OffsetDateTime paymentDeadline;
    private java.util.List<TicketResponse> tickets;
}
