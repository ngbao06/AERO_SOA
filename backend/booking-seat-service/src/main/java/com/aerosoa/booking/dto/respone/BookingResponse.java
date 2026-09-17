package com.aerosoa.booking.dto.respone;

import com.aerosoa.booking.model.enums.BookingStatus;
import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
public class BookingResponse {
    private UUID bookingId;
    private UUID flightId;
    private BookingStatus status;
    private BigDecimal totalAmount;
    private OffsetDateTime expiresAt;
    private UUID sagaId;
}
