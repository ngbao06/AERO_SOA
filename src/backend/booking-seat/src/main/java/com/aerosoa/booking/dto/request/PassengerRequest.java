package com.aerosoa.booking.dto.request;

import lombok.Data;

@Data
public class PassengerRequest {
    private String fullName;
    private String firstName;
    private String lastName;
    
    private String identityDocument;
    private String passportNumber;
    
    private String dateOfBirth;

    public String getEffectiveFullName() {
        if (fullName != null && !fullName.trim().isEmpty()) {
            return fullName;
        }
        String first = firstName != null ? firstName.trim() : "";
        String last = lastName != null ? lastName.trim() : "";
        return (first + " " + last).trim();
    }

    public String getEffectiveIdentityDocument() {
        if (identityDocument != null && !identityDocument.trim().isEmpty()) {
            return identityDocument;
        }
        return passportNumber;
    }
}
