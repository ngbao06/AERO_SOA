package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.respone.ApiResponse;
import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.TicketRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/tickets")
public class TicketController {
    private final TicketRepository ticketRepository;
    public TicketController(TicketRepository ticketRepository) { this.ticketRepository = ticketRepository; }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Ticket>>> list() { return ResponseEntity.ok(ApiResponse.<List<Ticket>>builder().success(true).message("Tickets retrieved successfully").data(ticketRepository.findByDeletedAtIsNullOrderByCreatedAtDesc()).timestamp(OffsetDateTime.now()).requestId(UUID.randomUUID().toString()).build()); }

    @GetMapping("/{ticketId}")
    public ResponseEntity<ApiResponse<Ticket>> get(@PathVariable UUID ticketId) { return ticketRepository.findByIdAndDeletedAtIsNull(ticketId).map(ticket -> ResponseEntity.ok(ApiResponse.<Ticket>builder().success(true).message("Ticket retrieved successfully").data(ticket).timestamp(OffsetDateTime.now()).requestId(UUID.randomUUID().toString()).build())).orElseGet(() -> ResponseEntity.notFound().build()); }

    @GetMapping("/pnr/{pnrCode}")
    public ResponseEntity<ApiResponse<Ticket>> byPnr(@PathVariable String pnrCode) { return ticketRepository.findByPnrCodeAndDeletedAtIsNull(pnrCode).map(ticket -> ResponseEntity.ok(ApiResponse.<Ticket>builder().success(true).message("Ticket retrieved successfully").data(ticket).timestamp(OffsetDateTime.now()).requestId(UUID.randomUUID().toString()).build())).orElseGet(() -> ResponseEntity.notFound().build()); }

    @PostMapping("/verify")
    public ResponseEntity<ApiResponse<Map<String, Object>>> verify(@RequestBody Map<String, Object> request) {
        String pnrCode = String.valueOf(request.get("pnrCode"));
        Ticket ticket = ticketRepository.findByPnrCodeAndDeletedAtIsNull(pnrCode).orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Ticket not found"));
        boolean valid = ticket.getStatus() == TicketStatus.ISSUED;
        Map<String, Object> result = Map.of("valid", valid, "ticketId", ticket.getId(), "pnrCode", ticket.getPnrCode(), "ticketStatus", ticket.getStatus());
        return ResponseEntity.ok(ApiResponse.<Map<String, Object>>builder().success(true).message("Ticket verification completed").data(result).timestamp(OffsetDateTime.now()).requestId(UUID.randomUUID().toString()).build());
    }

    @PostMapping("/{ticketId}/use")
    @Transactional
    public ResponseEntity<ApiResponse<Map<String, Object>>> use(@PathVariable UUID ticketId) {
        Ticket ticket = ticketRepository.findByIdAndDeletedAtIsNull(ticketId).orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Ticket not found"));
        if (ticket.getStatus() != TicketStatus.ISSUED) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "Only issued tickets can be used");
        ticket.setStatus(TicketStatus.USED);
        ticket.setUsedAt(OffsetDateTime.now());
        ticketRepository.save(ticket);
        Map<String, Object> result = Map.of("ticketId", ticket.getId(), "status", ticket.getStatus(), "usedAt", ticket.getUsedAt());
        return ResponseEntity.ok(ApiResponse.<Map<String, Object>>builder().success(true).message("Ticket marked as used").data(result).timestamp(OffsetDateTime.now()).requestId(UUID.randomUUID().toString()).build());
    }
}
