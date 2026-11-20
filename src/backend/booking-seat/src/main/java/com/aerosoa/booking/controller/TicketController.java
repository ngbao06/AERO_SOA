package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.response.ApiResponse;
import com.aerosoa.booking.dto.response.PageResponse;
import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.dto.response.PnrTicketResponse;
import com.aerosoa.booking.dto.request.TicketUpgradeRequest;
import com.aerosoa.booking.dto.request.TicketVerifyRequest;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.middleware.RequestIdSupport;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.service.TicketService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tickets")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Tickets")
public class TicketController {
    private final TicketService ticketService;

    public TicketController(TicketService ticketService) { this.ticketService = ticketService; }

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<TicketResponse>>> list(
            @RequestHeader("X-User-Id") UUID userId,
            @RequestParam(required = false) TicketStatus status,
            @RequestParam(required = false) UUID flightId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        if (page < 1 || pageSize < 1 || pageSize > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be >= 1 and pageSize must be between 1 and 100");
        }
        List<TicketResponse> tickets = ticketService.list(userId, status, flightId);
        int fromIndex = Math.min((page - 1) * pageSize, tickets.size());
        int toIndex = Math.min(fromIndex + pageSize, tickets.size());
        PageResponse<TicketResponse> data = PageResponse.<TicketResponse>builder()
                .items(tickets.subList(fromIndex, toIndex))
                .page(page)
                .pageSize(pageSize)
                .totalItems(tickets.size())
                .totalPages((int) Math.ceil((double) tickets.size() / pageSize))
                .build();
        return ResponseEntity.ok(success("Tickets retrieved successfully", data, requestId, httpRequest));
    }

    @GetMapping("/{ticketId}")
    public ResponseEntity<ApiResponse<TicketResponse>> get(
            @PathVariable UUID ticketId,
            @RequestHeader("X-User-Id") UUID userId,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(success("Ticket retrieved successfully", ticketService.get(ticketId, userId, hasPrivilegedRole(roles)), requestId, httpRequest));
    }

    @GetMapping("/pnr/{pnrCode}")
    public ResponseEntity<ApiResponse<PnrTicketResponse>> byPnr(
            @PathVariable String pnrCode,
            @RequestHeader(value = "X-User-Id", required = false) UUID userId,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        PnrTicketResponse result = ticketService.getByPnr(pnrCode, userId, hasPrivilegedRole(roles));
        return ResponseEntity.ok(success("Ticket retrieved successfully", result, requestId, httpRequest));
    }

    @PostMapping("/verify")
    public ResponseEntity<ApiResponse<Map<String, Object>>> verify(
            @Valid @RequestBody TicketVerifyRequest request,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        requireAdmin(roles);
        Map<String, Object> result = ticketService.verify(request.getPnrCode(), request.getQrCode(), request.getFlightId());
        return ResponseEntity.ok(success("Ticket verification completed", result, requestId, httpRequest));
    }

    @PostMapping("/{ticketId}/use")
    public ResponseEntity<ApiResponse<Map<String, Object>>> use(
            @PathVariable UUID ticketId,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        requireAdmin(roles);
        return ResponseEntity.ok(success("Ticket marked as used", ticketService.use(ticketId), requestId, httpRequest));
    }

    @PostMapping("/{ticketId}/upgrade")
    public ResponseEntity<ApiResponse<Map<String, Object>>> upgrade(
            @PathVariable UUID ticketId,
            @Valid @RequestBody TicketUpgradeRequest request,
            @RequestHeader(value = "X-User-Roles", required = false) String roles,
            @RequestAttribute(value = RequestIdFilter.ATTRIBUTE, required = false) String requestId,
            HttpServletRequest httpRequest) {
        requireAdmin(roles);
        return ResponseEntity.ok(success("Ticket upgraded successfully",
                ticketService.upgrade(ticketId, request.getTargetCabinClass(), request.getReason(), request.getPaymentReference()),
                requestId, httpRequest));
    }

    private boolean hasPrivilegedRole(String roles) {
        return roles != null && List.of(roles.split("[,\\s]+")).stream()
                .map(String::trim)
                .anyMatch("ADMIN"::equalsIgnoreCase);
    }

    private void requireAdmin(String roles) {
        if (!hasPrivilegedRole(roles)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "ROLE_REQUIRED");
        }
    }

    private <T> ApiResponse<T> success(String message, T data, String requestId, HttpServletRequest request) {
        return ApiResponse.<T>builder().success(true).message(message).data(data)
                .timestamp(OffsetDateTime.now()).requestId(RequestIdSupport.resolve(requestId, request)).build();
    }
}
