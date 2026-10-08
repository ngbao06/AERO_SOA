package com.aerosoa.booking.dto.request;

import com.aerosoa.booking.model.enums.CabinClass;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class TicketUpgradeRequest {
    @NotNull
    private CabinClass targetCabinClass;

    @NotBlank
    private String reason;

    private String paymentReference;
}