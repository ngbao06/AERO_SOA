package com.aerosoa.booking.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.UUID;

@Data
public class TicketVerifyRequest {
    @NotBlank
    private String pnrCode;

    @NotBlank
    private String qrCode;

    @NotNull
    private UUID flightId;
}