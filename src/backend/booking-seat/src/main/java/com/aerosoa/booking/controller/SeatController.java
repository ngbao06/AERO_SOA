package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.request.LockSeatsRequest;
import com.aerosoa.booking.dto.response.SeatLockResponse;
import com.aerosoa.booking.dto.response.SeatMapResponse;
import com.aerosoa.booking.dto.response.SeatResponse;
import com.aerosoa.booking.dto.response.ApiResponse;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.middleware.RequestIdSupport;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.service.SeatService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Seats")
public class SeatController {
    private final SeatService seatService;
    public SeatController(SeatService seatService) { this.seatService = seatService; }

    @GetMapping("/flights/{flightId}/seats")
    public ResponseEntity<ApiResponse<SeatMapResponse>> list(
            @PathVariable UUID flightId,
            @RequestParam(required = false) CabinClass cabinClass,
            @RequestParam(defaultValue = "true") boolean includeTemporaryLocks,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(response("Seats retrieved successfully", seatService.list(flightId, cabinClass, includeTemporaryLocks), requestId, httpRequest));
    }

    @PostMapping("/seats/locks")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<ApiResponse<SeatLockResponse>> lock(
            @Valid @RequestBody LockSeatsRequest request,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        requirePassenger(roles);
        return ResponseEntity.status(201).body(response("Seats locked successfully", seatService.lock(request, userId), requestId, httpRequest));
    }

    @DeleteMapping("/seats/locks/{lockId}")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<Void> release(
            @PathVariable UUID lockId,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles) {
        requirePassenger(roles);
        seatService.release(lockId, userId);
        return ResponseEntity.noContent().build();
    }

    private void requirePassenger(String roles) {
        boolean passenger = List.of(roles.split(",")).stream()
                .map(String::trim)
                .anyMatch("PASSENGER"::equalsIgnoreCase);
        if (!passenger) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.FORBIDDEN, "Passenger role required");
        }
    }

    private <T> ApiResponse<T> response(String message, T data, String requestId, HttpServletRequest httpRequest) { return ApiResponse.<T>builder().success(true).message(message).data(data).timestamp(OffsetDateTime.now()).requestId(RequestIdSupport.resolve(requestId, httpRequest)).build(); }
}
