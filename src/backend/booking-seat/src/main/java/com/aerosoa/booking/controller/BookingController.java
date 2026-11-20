package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.request.BookingCancelRequest;
import com.aerosoa.booking.dto.request.BookingInitiateRequest;
import com.aerosoa.booking.dto.response.ApiResponse;
import com.aerosoa.booking.dto.response.BookingInitiateResponse;
import com.aerosoa.booking.dto.response.BookingResponse;
import com.aerosoa.booking.dto.response.BookingStatusResponse;
import com.aerosoa.booking.dto.response.BookingPaymentResponse;
import com.aerosoa.booking.dto.response.PageResponse;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.middleware.RequestIdSupport;
import com.aerosoa.booking.service.BookingPaymentService;
import com.aerosoa.booking.service.BookingService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/bookings")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Bookings")
public class BookingController {
    private final BookingService bookingService;
    private final BookingPaymentService bookingPaymentService;

    public BookingController(BookingService bookingService, BookingPaymentService bookingPaymentService) {
        this.bookingService = bookingService;
        this.bookingPaymentService = bookingPaymentService;
    }

    /**
     * POST /api/v1/bookings/initiate
     * Xác thực yêu cầu → Giành Redlock → Lưu PENDING vào PostgreSQL
     */
    @PostMapping("/initiate")
    public ResponseEntity<ApiResponse<BookingInitiateResponse>> initiate(
            @Valid @RequestBody BookingInitiateRequest request,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        BookingInitiateResponse result = bookingService.initiate(request, userId);
        return ResponseEntity.status(201).body(response("Booking initiated successfully", result, requestId, httpRequest));
    }

    /**
     * POST /api/v1/bookings — standard booking with existing lock
     */
    @PostMapping
    public ResponseEntity<ApiResponse<BookingResponse>> create(
            @Valid @RequestBody BookingCreateRequest request,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.status(201).body(response("Booking created successfully", bookingService.create(request, userId), requestId, httpRequest));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<BookingResponse>>> list(
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles,
            @RequestParam(name = "userId", required = false) UUID userIdFilter,
            @RequestParam(required = false) UUID flightId,
            @RequestParam(required = false) BookingStatus status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        if (page < 1 || pageSize < 1 || pageSize > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be >= 1 and pageSize must be between 1 and 100");
        }
        UUID effectiveUserId = isPrivileged(roles)
                ? userIdFilter          // null → all bookings; non-null → filter by that user
                : userId;               // passenger always sees only their own bookings
        Page<BookingResponse> result = flightId == null
                ? bookingService.list(effectiveUserId, status, page, pageSize)
                : bookingService.list(effectiveUserId, flightId, status, page, pageSize);
        PageResponse<BookingResponse> data = PageResponse.<BookingResponse>builder()
                .items(result.getContent())
                .page(result.getNumber() + 1)
                .pageSize(result.getSize())
                .totalItems(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .build();
        return ResponseEntity.ok(response("Bookings retrieved successfully", data, requestId, httpRequest));
    }

    @GetMapping("/{bookingId}")
    public ResponseEntity<ApiResponse<BookingResponse>> get(
            @PathVariable UUID bookingId,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(response("Booking retrieved successfully", bookingService.get(bookingId, userId, isPrivileged(roles)), requestId, httpRequest));
    }

    /**
     * GET /api/v1/bookings/{bookingId}/status
     * Returns bookingStatus, sagaId, sagaStatus, currentStep, expiresAt per APIs.md section 12.2
     */
    @GetMapping("/{bookingId}/status")
    public ResponseEntity<ApiResponse<BookingStatusResponse>> status(
            @PathVariable UUID bookingId,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        BookingResponse booking = bookingService.get(bookingId, userId, isPrivileged(roles));
        BookingStatusResponse statusResponse = BookingStatusResponse.builder()
                .bookingId(booking.getBookingId())
                .bookingStatus(booking.getStatus())
                .sagaId(booking.getSagaId())
                .sagaStatus(bookingService.getSagaStatus(booking.getSagaId()))
                .currentStep(bookingService.getSagaCurrentStep(booking.getSagaId()))
                .expiresAt(booking.getExpiresAt())
                .build();
        return ResponseEntity.ok(response("Booking status retrieved successfully", statusResponse, requestId, httpRequest));
    }

    /**
     * POST /api/v1/bookings/{bookingId}/cancel
     * Returns 202 Accepted with bookingId, bookingStatus, operationStatus, compensationStarted per APIs.md
     */
    @PostMapping("/{bookingId}/cancel")
    public ResponseEntity<ApiResponse<Map<String, Object>>> cancel(
            @PathVariable UUID bookingId,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles,
            @Valid @RequestBody BookingCancelRequest body,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        BookingResponse booking = bookingService.cancel(bookingId, userId, isPrivileged(roles), body.getReason());
        Map<String, Object> result = Map.of(
                "bookingId", booking.getBookingId(),
                "bookingStatus", booking.getStatus(),
                "operationStatus", "COMPENSATING",
                "compensationStarted", true
        );
        return ResponseEntity.status(202).body(response("Booking cancellation started", result, requestId, httpRequest));
    }

    /**
     * GET /api/v1/bookings/{bookingId}/payment
     * Retrieves the authoritative payment summary per APIs.md section 12.3.
     */
    @GetMapping("/{bookingId}/payment")
    public ResponseEntity<ApiResponse<BookingPaymentResponse>> getPayment(
            @PathVariable UUID bookingId,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", defaultValue = "") String roles,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        if (authorization == null || !authorization.startsWith("Bearer ")
                || authorization.substring(7).isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A Bearer token is required");
        }
        boolean admin = List.of(roles.split(",")).stream()
                .map(String::trim)
                .anyMatch("ADMIN"::equalsIgnoreCase);
        String effectiveRequestId = RequestIdSupport.resolve(requestId, httpRequest);
        BookingPaymentResponse payment = bookingPaymentService.getPayment(
                bookingId, userId, admin, authorization, effectiveRequestId);
        return ResponseEntity.ok(response("Booking payment retrieved successfully", payment, effectiveRequestId, httpRequest));
    }

    private boolean isPrivileged(String roles) {
        return List.of(roles.split(",")).stream()
                .map(String::trim)
                .anyMatch("ADMIN"::equalsIgnoreCase);
    }

    private <T> ApiResponse<T> response(String message, T data, String requestId, HttpServletRequest httpRequest) {
        return ApiResponse.<T>builder()
                .success(true)
                .message(message)
                .data(data)
                .timestamp(OffsetDateTime.now())
                .requestId(RequestIdSupport.resolve(requestId, httpRequest))
                .build();
    }
}
