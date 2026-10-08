package com.aerosoa.booking.dto.response;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
public class BookingPaymentResponse {
    private UUID paymentId;
    private UUID bookingId;
    private BigDecimal amount;
    private String status;
    private OffsetDateTime expiresAt;
}
