package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.respone.ApiResponse;
import com.aerosoa.booking.dto.respone.BookingResponse;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/bookings")
public class BookingController {
    private final BookingService bookingService;
    public BookingController(BookingService bookingService) { this.bookingService = bookingService; }

    @PostMapping
    public ResponseEntity<ApiResponse<BookingResponse>> create(@Valid @RequestBody BookingCreateRequest request, @RequestHeader("X-User-Id") UUID userId, @RequestHeader(value = "X-Request-Id", required = false) String requestId) {
        return ResponseEntity.status(201).body(response("Booking created successfully", bookingService.create(request, userId), requestId));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<BookingResponse>>> list(@RequestHeader("X-User-Id") UUID userId, @RequestParam(required = false) BookingStatus status) {
        return ResponseEntity.ok(response("Bookings retrieved successfully", bookingService.list(userId, status), null));
    }

    @GetMapping("/{bookingId}")
    public ResponseEntity<ApiResponse<BookingResponse>> get(@PathVariable UUID bookingId, @RequestHeader("X-User-Id") UUID userId) {
        return ResponseEntity.ok(response("Booking retrieved successfully", bookingService.get(bookingId, userId), null));
    }

    @GetMapping("/{bookingId}/status")
    public ResponseEntity<ApiResponse<BookingStatus>> status(@PathVariable UUID bookingId, @RequestHeader("X-User-Id") UUID userId) {
        return ResponseEntity.ok(response("Booking status retrieved successfully", bookingService.get(bookingId, userId).getStatus(), null));
    }

    @PostMapping("/{bookingId}/cancel")
    public ResponseEntity<ApiResponse<BookingResponse>> cancel(@PathVariable UUID bookingId, @RequestHeader("X-User-Id") UUID userId) {
        return ResponseEntity.ok(response("Booking cancellation started", bookingService.cancel(bookingId, userId), null));
    }

    private <T> ApiResponse<T> response(String message, T data, String requestId) {
        return ApiResponse.<T>builder().success(true).message(message).data(data).timestamp(OffsetDateTime.now()).requestId(requestId == null ? UUID.randomUUID().toString() : requestId).build();
    }
}
