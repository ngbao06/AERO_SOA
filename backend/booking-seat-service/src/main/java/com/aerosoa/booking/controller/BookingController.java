package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.respone.ApiResponse;
import com.aerosoa.booking.dto.respone.BookingResponse;
import com.aerosoa.booking.model.enums.BookingStatus;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/bookings")
public class BookingController {

    @PostMapping
    public ResponseEntity<ApiResponse<BookingResponse>> createBooking(
            @Valid @RequestBody BookingCreateRequest request,
            @RequestHeader(value = "X-User-Id", required = true) String userId,
            @RequestHeader(value = "X-Request-Id", required = false) String requestId) {

        // TODO: Gọi Service xử lý Lock ghế trên Redis, tính giá và khởi tạo Saga

        // Trả về dữ liệu giả lập để khớp với khung API
        BookingResponse bookingResponse = BookingResponse.builder()
                .bookingId(UUID.randomUUID())
                .flightId(request.getFlightId())
                .status(BookingStatus.PENDING_PAYMENT)
                .totalAmount(BigDecimal.valueOf(1200000))
                .expiresAt(OffsetDateTime.now().plusMinutes(5))
                .sagaId(UUID.randomUUID())
                .build();

        ApiResponse<BookingResponse> response = ApiResponse.<BookingResponse>builder()
                .success(true)
                .message("Khởi tạo booking thành công")
                .data(bookingResponse)
                .timestamp(OffsetDateTime.now())
                .requestId(requestId != null ? requestId : UUID.randomUUID().toString())
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{bookingId}")
    public ResponseEntity<ApiResponse<BookingResponse>> getBooking(
            @PathVariable UUID bookingId,
            @RequestHeader(value = "X-User-Id", required = true) String userId) {
        
        // TODO: Truy vấn database lấy thông tin booking theo userId và bookingId
        
        return ResponseEntity.ok(ApiResponse.<BookingResponse>builder().build());
    }
}