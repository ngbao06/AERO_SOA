package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.dto.response.PnrTicketResponse;
import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
public class TicketService {
    private final TicketRepository ticketRepository;
    private final SeatRepository seatRepository;
    private final BookingRepository bookingRepository;
    private final TicketQrCodeService ticketQrCodeService;

    @Autowired
    public TicketService(TicketRepository ticketRepository, SeatRepository seatRepository, BookingRepository bookingRepository,
                         TicketQrCodeService ticketQrCodeService) {
        this.ticketRepository = ticketRepository;
        this.seatRepository = seatRepository;
        this.bookingRepository = bookingRepository;
        this.ticketQrCodeService = ticketQrCodeService;
    }

    public List<TicketResponse> list(UUID userId, TicketStatus status, UUID flightId) {
        return ticketRepository.findForUser(userId).stream()
                .filter(ticket -> status == null || ticket.getStatus() == status)
                .filter(ticket -> flightId == null || seatRepository.findById(ticket.getSeatId())
                        .map(seat -> flightId.equals(seat.getFlightId())).orElse(false))
                .map(this::toResponse)
                .toList();
    }

    public TicketResponse get(UUID ticketId, UUID userId, boolean privileged) {
        Ticket ticket = findTicket(ticketId);
        verifyOwner(ticket, userId, privileged);
        return toResponse(ticket);
    }

    public PnrTicketResponse getByPnr(String pnrCode) {
        return getByPnr(pnrCode, null, true);
    }

    public PnrTicketResponse getByPnr(String pnrCode, UUID userId, boolean privileged) {
        Ticket ticket = ticketRepository.findByPnrCodeAndDeletedAtIsNull(pnrCode)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
        verifyOwner(ticket, userId, privileged);
        Seat seat = seatRepository.findById(ticket.getSeatId()).orElseThrow(
            () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket seat not found"));
        return PnrTicketResponse.builder()
            .ticketId(ticket.getId())
            .pnrCode(ticket.getPnrCode())
            .flightId(seat.getFlightId())
            .passenger(PnrTicketResponse.PassengerSummary.builder().fullName(ticket.getPassengerFullName()).build())
            .cabinClass(ticket.getCabinClass())
            .seatNumber(seat.getSeatNumber())
            .status(ticket.getStatus())
            .build();
    }

    private Ticket findTicket(UUID ticketId) {
        return ticketRepository.findByIdAndDeletedAtIsNull(ticketId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
    }

    private void verifyOwner(Ticket ticket, UUID userId, boolean privileged) {
        if (privileged) {
            return;
        }
        if (userId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNull(ticket.getBookingId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
        if (!booking.getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found");
        }
    }

    private TicketResponse toResponse(Ticket ticket) {
        Seat seat = seatRepository.findById(ticket.getSeatId()).orElse(null);
        return TicketResponse.builder()
                .id(ticket.getId())
                .bookingId(ticket.getBookingId())
                .seatNumber(seat == null ? null : seat.getSeatNumber())
                .cabinClass(ticket.getCabinClass())
                .pnrCode(ticket.getPnrCode())
                .qrCode(seat != null && (ticket.getStatus() == TicketStatus.ISSUED || ticket.getStatus() == TicketStatus.USED)
                    ? ticketQrCodeService.issue(ticket, seat) : null)
                .status(ticket.getStatus())
                .issuedAt(ticket.getIssuedAt())
                .usedAt(ticket.getUsedAt())
                .build();
    }
}
