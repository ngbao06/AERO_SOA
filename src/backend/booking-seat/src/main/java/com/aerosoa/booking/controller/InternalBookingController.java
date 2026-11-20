package com.aerosoa.booking.controller;

import com.aerosoa.booking.config.InternalServiceAuthVerifier;
import com.aerosoa.booking.dto.response.ApiResponse;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.middleware.RequestIdSupport;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.service.BookingService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
    private final BookingService bookingService;

    @GetMapping("/flights/{flightId}/confirmed-bookings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getFlightConfirmedBookings(
            @PathVariable UUID flightId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        long confirmedCount = bookingService.countConfirmedBookings(flightId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("flightId", flightId);
        data.put("hasConfirmedBookings", confirmedCount > 0);
        data.put("confirmedCount", confirmedCount);
        return ResponseEntity.ok(ok(data, "Flight confirmed booking status fetched", requestId, request));
    }

    @GetMapping("/flights/{flightId}/affected-passengers")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAffectedPassengers(
            @PathVariable UUID flightId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        List<UUID> userIds = bookingService.getAffectedConfirmedPassengerIds(flightId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("flightId", flightId);
        data.put("userIds", userIds);
        return ResponseEntity.ok(ok(data, "Affected passengers fetched", requestId, request));
    }

    @GetMapping("/flights/{flightId}/used-tickets")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getUsedTickets(
            @PathVariable UUID flightId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        List<Map<String, Object>> tickets = bookingService.getUsedTicketsForFlight(flightId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("flightId", flightId);
        data.put("tickets", tickets);
        return ResponseEntity.ok(ok(data, "Used tickets fetched", requestId, request));
    }

    @GetMapping("/bookings/{bookingId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getInternalBooking(
            @PathVariable UUID bookingId,
            @RequestHeader(value = "X-Internal-Service", required = false) String internalService,
            @RequestHeader(value = "X-Internal-Secret", required = false) String internalSecret,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest request) {
        authVerifier.verify(internalService, internalSecret);
        Booking booking = bookingService.getInternalBooking(bookingId);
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
        return ResponseEntity.ok(ok(data, "Internal booking fetched", requestId, request));
    }

    private <T> ApiResponse<T> ok(T data, String message, String requestId, HttpServletRequest request) {
        return ApiResponse.<T>builder()
                .success(true)
                .message(message)
                .data(data)
                .error(null)
                .timestamp(OffsetDateTime.now())
                .requestId(RequestIdSupport.resolve(requestId, request))
                .build();
    }
}
