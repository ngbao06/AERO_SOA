package com.aerosoa.booking.dto.response;

import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import lombok.Builder;
import lombok.Data;

import java.util.UUID;

@Data
@Builder
public class SeatResponse {
    private UUID id;
    private String seatNumber;
    private CabinClass cabinClass;
    private SeatStatus status;
    private boolean temporarilyLocked;
}
