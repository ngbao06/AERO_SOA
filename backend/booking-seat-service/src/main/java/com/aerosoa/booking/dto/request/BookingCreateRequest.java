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

    @NotNull(message = "Mã khóa ghế không được để trống")
    private UUID seatLockId;

    private String voucherCode;
    
    @NotEmpty(message = "Danh sách hành khách không được để trống")
    private List<PassengerRequest> passengers;
}
