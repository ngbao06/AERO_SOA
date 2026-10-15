package com.aerosoa.booking.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
public class BookingCreateRequest {
    @NotNull(message = "Mã chuyến bay không được để trống")
    private UUID flightId;

    private UUID seatLockId;
    private UUID lockId;
    
    private List<String> seatNumbers;

    private String voucherCode;
    
    private String contactEmail;
    private String contactPhone;
    
    @NotEmpty(message = "Danh sách hành khách không được để trống")
    private List<PassengerRequest> passengers;

    public UUID getEffectiveLockId() {
        return seatLockId != null ? seatLockId : lockId;
    }
}
