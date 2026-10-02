package com.aerosoa.booking.dto.response;

import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.TicketStatus;
import lombok.Builder;
import lombok.Data;

import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
public class TicketResponse {
    private UUID id;
    private UUID bookingId;
    private String seatNumber;
    private CabinClass cabinClass;
    private String pnrCode;
    private String qrCode;
    private TicketStatus status;
    private OffsetDateTime issuedAt;
    private OffsetDateTime usedAt;
}
