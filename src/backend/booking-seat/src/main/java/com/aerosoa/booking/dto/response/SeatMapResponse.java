package com.aerosoa.booking.dto.response;

import lombok.Builder;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
@Builder
public class SeatMapResponse {
    private UUID flightId;
    private List<SeatResponse> items;
}