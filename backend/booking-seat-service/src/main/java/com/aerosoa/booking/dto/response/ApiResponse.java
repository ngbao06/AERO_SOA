package com.aerosoa.booking.dto.response;

import lombok.Builder;
import lombok.Data;
import java.time.OffsetDateTime;

@Data @Builder
public class ApiResponse<T> {
    private boolean success;
    private String message;
    private T data;
    private Object error;
    private OffsetDateTime timestamp;
    private String requestId;
}