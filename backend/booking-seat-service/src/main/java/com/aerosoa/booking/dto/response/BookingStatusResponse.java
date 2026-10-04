package com.aerosoa.booking.dto.response;

import com.aerosoa.booking.model.enums.BookingStatus;
import lombok.Builder;
import lombok.Data;

import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
public class BookingStatusResponse {
    private UUID bookingId;
    private BookingStatus bookingStatus;
    private UUID sagaId;
    private String sagaStatus;
    private String currentStep;
    private OffsetDateTime expiresAt;
}
