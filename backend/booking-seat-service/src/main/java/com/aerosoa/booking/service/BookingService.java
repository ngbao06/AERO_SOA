package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.dto.respone.BookingResponse;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class BookingService {
    private static final BigDecimal PRICE_PER_PASSENGER = new BigDecimal("1200000.00");
    private final BookingRepository bookingRepository;
    private final SeatRepository seatRepository;
    private final TicketRepository ticketRepository;

    public BookingService(BookingRepository bookingRepository, SeatRepository seatRepository, TicketRepository ticketRepository) {
        this.bookingRepository = bookingRepository;
        this.seatRepository = seatRepository;
        this.ticketRepository = ticketRepository;
    }

    @Transactional
    public BookingResponse create(BookingCreateRequest request, UUID userId) {
        List<Seat> seats = seatRepository.findByLockTokenAndDeletedAtIsNull(request.getSeatLockId());
        if (seats.isEmpty() || seats.stream().anyMatch(seat -> !request.getFlightId().equals(seat.getFlightId()) || seat.getLockedUntil() == null || seat.getLockedUntil().isBefore(OffsetDateTime.now()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock expired or invalid");
        }
        if (request.getPassengers().size() != seats.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Passenger count must match locked seats");
        }
        OffsetDateTime expiresAt = OffsetDateTime.now().plusMinutes(5);
        BigDecimal subtotal = PRICE_PER_PASSENGER.multiply(BigDecimal.valueOf(seats.size()));
        Booking booking = Booking.builder().userId(userId).flightId(request.getFlightId()).status(BookingStatus.PENDING_PAYMENT)
                .subtotalAmount(subtotal).discountAmount(BigDecimal.ZERO).totalAmount(subtotal).sagaId(UUID.randomUUID()).expiresAt(expiresAt).build();
        booking = bookingRepository.save(booking);
        for (int index = 0; index < seats.size(); index++) {
            Seat seat = seats.get(index);
            seat.setStatus(com.aerosoa.booking.model.enums.SeatStatus.SOLD);
            seat.setLockToken(null);
            seat.setLockedUntil(null);
            seatRepository.save(seat);
            ticketRepository.save(Ticket.builder().bookingId(booking.getId()).seatId(seat.getId()).pnrCode(pnr()).status(TicketStatus.LOCKED).cabinClass(seat.getCabinClass()).build());
        }
        return toResponse(booking);
    }

    public BookingResponse get(UUID id, UUID userId) {
        return toResponse(findOwned(id, userId));
    }

    public List<BookingResponse> list(UUID userId, BookingStatus status) {
        List<Booking> bookings = status == null ? bookingRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId) : bookingRepository.findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, status);
        return bookings.stream().map(this::toResponse).toList();
    }

    @Transactional
    public BookingResponse cancel(UUID id, UUID userId) {
        Booking booking = findOwned(id, userId);
        if (booking.getStatus() != BookingStatus.PENDING_PAYMENT) throw new ResponseStatusException(HttpStatus.CONFLICT, "Booking cannot be cancelled in its current status");
        booking.setStatus(BookingStatus.CANCELLED);
        return toResponse(bookingRepository.save(booking));
    }

    private Booking findOwned(UUID id, UUID userId) {
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
        if (!booking.getUserId().equals(userId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found");
        return booking;
    }

    private BookingResponse toResponse(Booking booking) {
        List<TicketResponse> tickets = ticketRepository.findByBookingIdAndDeletedAtIsNull(booking.getId()).stream().map(ticket -> toTicketResponse(ticket)).toList();
        return BookingResponse.builder().id(booking.getId()).userId(booking.getUserId()).flightId(booking.getFlightId()).status(booking.getStatus()).subtotalAmount(booking.getSubtotalAmount()).discountAmount(booking.getDiscountAmount()).totalAmount(booking.getTotalAmount()).sagaId(booking.getSagaId()).expiresAt(booking.getExpiresAt()).paymentDeadline(booking.getExpiresAt()).tickets(tickets).build();
    }

    private TicketResponse toTicketResponse(Ticket ticket) {
        Seat seat = seatRepository.findById(ticket.getSeatId()).orElse(null);
        return TicketResponse.builder().id(ticket.getId()).bookingId(ticket.getBookingId()).seatNumber(seat == null ? null : seat.getSeatNumber()).cabinClass(ticket.getCabinClass()).pnrCode(ticket.getPnrCode()).status(ticket.getStatus()).issuedAt(ticket.getIssuedAt()).usedAt(ticket.getUsedAt()).build();
    }

    private String pnr() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase();
    }
}
