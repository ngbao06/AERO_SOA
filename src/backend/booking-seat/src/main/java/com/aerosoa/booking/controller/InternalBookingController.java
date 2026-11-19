package com.aerosoa.booking.controller;

import com.aerosoa.booking.config.InternalServiceAuthVerifier;
import com.aerosoa.booking.dto.response.ApiResponse;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/internal/v1")
@RequiredArgsConstructor
public class InternalBookingController {
    private final InternalServiceAuthVerifier authVerifier;
    private final BookingRepository bookingRepository;

    @GetMapping("/flights/{flightId}/confirmed-bookings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getFlightConfirmedBookings(
            @PathVariable UUID flightId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        long confirmedCount = bookingRepository.countByFlightIdAndStatusAndDeletedAtIsNull(
                flightId, BookingStatus.CONFIRMED);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("flightId", flightId);
        data.put("hasConfirmedBookings", confirmedCount > 0);
        data.put("confirmedCount", confirmedCount);
        return ResponseEntity.ok(ok(data, "Flight confirmed booking status fetched", request));
    }

    @GetMapping("/flights/{flightId}/affected-passengers")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAffectedPassengers(
            @PathVariable UUID flightId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        List<UUID> userIds = bookingRepository.findDistinctUserIdsByFlightIdAndStatus(
                flightId, BookingStatus.CONFIRMED);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("flightId", flightId);
        data.put("userIds", userIds);
        return ResponseEntity.ok(ok(data, "Affected passengers fetched", request));
    }

    @GetMapping("/bookings/{bookingId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getInternalBooking(
            @PathVariable UUID bookingId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNull(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", booking.getId());
        data.put("userId", booking.getUserId());
        data.put("flightId", booking.getFlightId());
        data.put("status", booking.getStatus());
        data.put("subtotalAmount", booking.getSubtotalAmount());
        data.put("discountAmount", booking.getDiscountAmount());
        data.put("totalAmount", booking.getTotalAmount());
        data.put("sagaId", booking.getSagaId());
        data.put("expiresAt", booking.getExpiresAt());
        return ResponseEntity.ok(ok(data, "Internal booking fetched", request));
    }

    private <T> ApiResponse<T> ok(T data, String message, HttpServletRequest request) {
        String reqId = request != null ? request.getHeader("X-Request-Id") : null;
        return ApiResponse.<T>builder()
                .success(true)
                .message(message)
                .data(data)
                .error(null)
                .timestamp(OffsetDateTime.now())
                .requestId(reqId != null && !reqId.isBlank() ? reqId : UUID.randomUUID().toString())
                .build();
    }
}
