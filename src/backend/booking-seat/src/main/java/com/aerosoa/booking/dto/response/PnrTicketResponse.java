package com.aerosoa.booking.dto.response;

import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.TicketStatus;
import lombok.Builder;
import lombok.Data;

import java.util.UUID;

@Data
@Builder
public class PnrTicketResponse {
    private UUID ticketId;
    private String pnrCode;
    private UUID flightId;
    private PassengerSummary passenger;
    private CabinClass cabinClass;
    private String seatNumber;
    private TicketStatus status;

    @Data
    @Builder
    public static class PassengerSummary {
        private String fullName;
    }
}