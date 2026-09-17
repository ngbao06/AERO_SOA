package com.aerosoa.booking.dto.request;

import com.aerosoa.booking.model.enums.CabinClass;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class PassengerRequest {
    @NotBlank(message = "Tên hành khách không được để trống")
    private String fullName;
    
    private String identityNumber; // CCCD hoặc Hộ chiếu
    
    @NotBlank(message = "Số ghế không được để trống")
    private String seatNumber;
    
    private CabinClass cabinClass;
}
