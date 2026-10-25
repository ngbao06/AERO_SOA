package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.dto.response.PnrTicketResponse;
import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class TicketService {
    private final TicketRepository ticketRepository;
    private final SeatRepository seatRepository;
    private final BookingRepository bookingRepository;
    private final TicketQrCodeService ticketQrCodeService;
    private final SeatLockManager seatLockManager;

    public TicketService(TicketRepository ticketRepository, SeatRepository seatRepository, BookingRepository bookingRepository,
                         TicketQrCodeService ticketQrCodeService,
                         SeatLockManager seatLockManager) {
        this.ticketRepository = ticketRepository;
        this.seatRepository = seatRepository;
        this.bookingRepository = bookingRepository;
        this.ticketQrCodeService = ticketQrCodeService;
        this.seatLockManager = seatLockManager;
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
        Ticket ticket = ticketRepository.findByPnrCodeAndDeletedAtIsNull(pnrCode)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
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

    public Map<String, Object> verify(String pnrCode, String qrCode, UUID flightId) {
        Ticket ticket = ticketRepository.findByPnrCodeAndDeletedAtIsNull(pnrCode)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found"));
        if (ticket.getStatus() != TicketStatus.ISSUED) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Ticket is not in ISSUED status");
        }
        Seat seat = seatRepository.findById(ticket.getSeatId()).orElse(null);
        if (seat == null || !flightId.equals(seat.getFlightId())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Ticket does not belong to the requested flight");
        }
        if (!ticketQrCodeService.verify(qrCode, ticket, flightId)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Ticket QR code is invalid");
        }
        return Map.of(
            "valid", true,
            "ticketId", ticket.getId(),
            "pnrCode", ticket.getPnrCode(),
            "ticketStatus", ticket.getStatus(),
            "passengerName", ticket.getPassengerFullName(),
            "cabinClass", ticket.getCabinClass(),
            "seatNumber", seat.getSeatNumber(),
            "flightId", seat.getFlightId()
        );
    }

    @Transactional
    public Map<String, Object> use(UUID ticketId) {
        Ticket ticket = findTicket(ticketId);
        if (ticket.getStatus() != TicketStatus.ISSUED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only issued tickets can be used");
        }
        ticket.setStatus(TicketStatus.USED);
        ticket.setUsedAt(OffsetDateTime.now());
        ticketRepository.save(ticket);
        return Map.of("ticketId", ticket.getId(), "status", ticket.getStatus(), "usedAt", ticket.getUsedAt());
    }

    @Transactional
    public Map<String, Object> upgrade(UUID ticketId, CabinClass targetCabinClass, String reason, String paymentReference) {
        Ticket ticket = findTicket(ticketId);
        if (targetCabinClass != CabinClass.BUSINESS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only BUSINESS cabin upgrades are supported");
        }
        if (ticket.getStatus() != TicketStatus.ISSUED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ticket status must be ISSUED before upgrade");
        }
        if (ticket.getCabinClass() == CabinClass.BUSINESS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ticket is already BUSINESS class");
        }

        // TODO: bỏ comment và triển khai khi kết nối được với Flight Service
        // --- Kiểm tra flight status: không cho upgrade nếu chuyến bay đã bay / hoàn thành / bị hủy ---
        // Seat currentSeatForFlightCheck = seatRepository.findById(ticket.getSeatId())
        //         .orElseThrow(() -> new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Seat not found"));
        // UUID flightIdForCheck = currentSeatForFlightCheck.getFlightId();
        // String flightStatus = flightServiceClient.getFlightStatus(flightIdForCheck);
        // if ("DEPARTED".equals(flightStatus) || "COMPLETED".equals(flightStatus) || "CANCELLED".equals(flightStatus)) {
        //     throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
        //             "Cannot upgrade ticket: flight is " + flightStatus);
        // }
        // --- End flight status check ---
        
        Seat currentSeat = seatRepository.findById(ticket.getSeatId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Seat not found"));
        
        // Find available business class seat for same flight
        List<Seat> availableBusinessSeats = seatRepository.findByFlightIdAndDeletedAtIsNullOrderBySeatNumber(currentSeat.getFlightId()).stream()
            .filter(s -> s.getCabinClass() == CabinClass.BUSINESS && s.getStatus() == SeatStatus.AVAILABLE)
            .toList();
            
        if (availableBusinessSeats.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No BUSINESS class seats available for upgrade");
        }
        
        for (Seat newSeat : availableBusinessSeats) {
            SeatLockManager.LockHandle lock = seatLockManager.tryAcquire(currentSeat.getFlightId(), List.of(newSeat.getSeatNumber()));
            if (lock == null) {
                continue;
            }
            try {
                OffsetDateTime lockExpiresAt = OffsetDateTime.now().plus(seatLockManager.getLockTtl());
                if (seatRepository.lockIfAvailable(newSeat.getId(), SeatStatus.LOCKED.name(), lock.ownerToken(),
                        lockExpiresAt, OffsetDateTime.now(), newSeat.getVersion()) != 1) {
                    seatLockManager.release(lock);
                    continue;
                }

                String oldSeatNumber = currentSeat.getSeatNumber();
                currentSeat.setStatus(SeatStatus.AVAILABLE);
                seatRepository.save(currentSeat);

                if (seatRepository.transitionLockedSeat(newSeat.getId(), lock.ownerToken(), newSeat.getVersion() + 1,
                        SeatStatus.SOLD.name()) != 1) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock changed before upgrade");
                }

                ticket.setSeatId(newSeat.getId());
                ticket.setCabinClass(CabinClass.BUSINESS);
                ticketRepository.save(ticket);
                seatLockManager.release(lock);

                return Map.of(
                        "ticketId", ticket.getId(),
                        "oldSeatNumber", oldSeatNumber,
                        "seatNumber", newSeat.getSeatNumber(),
                        "cabinClass", ticket.getCabinClass(),
                        "status", ticket.getStatus(),
                        "reason", reason != null ? reason : "",
                        "paymentReference", paymentReference != null ? paymentReference : "");
            } catch (RuntimeException exception) {
                seatLockManager.release(lock);
                throw exception;
            }
        }
        throw new ResponseStatusException(HttpStatus.CONFLICT, "No BUSINESS class seats available for upgrade");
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
