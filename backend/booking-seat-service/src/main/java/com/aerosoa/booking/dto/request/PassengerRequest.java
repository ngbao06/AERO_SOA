package com.aerosoa.booking.dto.request;

import com.aerosoa.booking.model.enums.CabinClass;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class PassengerRequest {
    @NotBlank(message = "Tên hành khách không được để trống")
    private String fullName;
    
    private String identityDocument;
}
