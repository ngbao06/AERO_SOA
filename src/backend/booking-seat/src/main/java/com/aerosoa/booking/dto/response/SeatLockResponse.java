package com.aerosoa.booking.dto.response;

import lombok.Builder;
import lombok.Data;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
public class SeatLockResponse {
    private UUID lockId;
    private UUID flightId;
    private List<String> seatNumbers;
    private OffsetDateTime expiresAt;
}
