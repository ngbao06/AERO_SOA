package com.aerosoa.booking.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
public class BookingInitiateRequest {
    @NotNull
    private UUID flightId;

    @NotEmpty
    private List<String> seatNumbers;

    @NotEmpty
    @Valid
    private List<PassengerRequest> passengers;

    private String voucherCode;
}
