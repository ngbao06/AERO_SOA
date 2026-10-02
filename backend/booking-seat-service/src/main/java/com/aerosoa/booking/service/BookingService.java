package com.aerosoa.booking.service;

import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.request.BookingInitiateRequest;
import com.aerosoa.booking.dto.request.PassengerRequest;
import com.aerosoa.booking.dto.response.BookingInitiateResponse;
import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.dto.response.BookingResponse;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.entity.Passenger;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.aerosoa.booking.model.repository.PassengerRepository;
import com.aerosoa.booking.config.SensitiveDataEncryptionService;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import com.aerosoa.booking.model.entity.SagaInstanceState;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;

@Service
public class BookingService {
    private static final BigDecimal PRICE_PER_PASSENGER = new BigDecimal("1200000.00");
    private final BookingRepository bookingRepository;
    private final SeatRepository seatRepository;
    private final TicketRepository ticketRepository;
    private final SeatLockManager seatLockManager;
    private final SagaInstanceStateRepository sagaInstanceStateRepository;
    private final PassengerRepository passengerRepository;
    private final SensitiveDataEncryptionService encryptionService;

    public BookingService(BookingRepository bookingRepository, SeatRepository seatRepository,
                          TicketRepository ticketRepository, SeatLockManager seatLockManager,
                          SagaInstanceStateRepository sagaInstanceStateRepository,
                          PassengerRepository passengerRepository,
                          SensitiveDataEncryptionService encryptionService) {
        this.bookingRepository = bookingRepository;
        this.seatRepository = seatRepository;
        this.ticketRepository = ticketRepository;
        this.seatLockManager = seatLockManager;
        this.sagaInstanceStateRepository = sagaInstanceStateRepository;
        this.passengerRepository = passengerRepository;
        this.encryptionService = encryptionService;
    }

    /**
     * POST /api/v1/bookings/initiate
     * Xác thực yêu cầu → Cố gắng giành Redlock trên danh sách ghế → Lưu trạng thái PENDING vào PostgreSQL.
     */
    @Transactional
    public BookingInitiateResponse initiate(BookingInitiateRequest request, UUID userId) {
        // 1. Validate seats exist and belong to the flight
        List<Seat> seats = request.getSeatNumbers().stream()
                .map(number -> seatRepository.findByFlightIdAndSeatNumberAndDeletedAtIsNull(request.getFlightId(), number)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat not found: " + number)))
                .toList();

        // 2. Check seats are available (not SOLD/BLOCKED)
        for (Seat seat : seats) {
            if (seat.getStatus() == SeatStatus.SOLD || seat.getStatus() == SeatStatus.BLOCKED) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat " + seat.getSeatNumber() + " is not available");
            }
        }

        // 3. Validate passenger count matches seat count
        if (request.getPassengers().size() != seats.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Passenger count must match seat count");
        }

        // 4. Try to acquire Redlock on all seats (atomic — all or nothing)
        SeatLockManager.LockHandle lock = seatLockManager.tryAcquire(request.getFlightId(), request.getSeatNumbers());
        if (lock == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already locked by another passenger");
        }

        try {
            OffsetDateTime now = OffsetDateTime.now();
            OffsetDateTime expiresAt = now.plus(SeatLockManager.LOCK_TTL);

            // 5. Update seats in PostgreSQL with optimistic locking
            for (Seat seat : seats) {
                int updated = seatRepository.lockIfAvailable(seat.getId(), SeatStatus.LOCKED.name(), lock.ownerToken(), expiresAt, now);
                if (updated != 1) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock conflict on " + seat.getSeatNumber());
                }
            }

            // 6. Create booking with PENDING_PAYMENT status
            BigDecimal subtotal = PRICE_PER_PASSENGER.multiply(BigDecimal.valueOf(seats.size()));
            Booking booking = Booking.builder()
                    .userId(userId)
                    .flightId(request.getFlightId())
                    .status(BookingStatus.PENDING_PAYMENT)
                    .subtotalAmount(subtotal)
                    .discountAmount(BigDecimal.ZERO)
                    .totalAmount(subtotal)
                    .sagaId(UUID.randomUUID())
                    .expiresAt(expiresAt)
                    .build();
            booking = bookingRepository.save(booking);

            // 7. Save Saga state in MongoDB
            SagaInstanceState sagaState = SagaInstanceState.builder()
                    .sagaId(booking.getSagaId())
                    .bookingId(booking.getId())
                    .userId(userId)
                    .flightId(request.getFlightId())
                    .state("SEATS_LOCKED")
                    .completedSteps(Collections.singletonList("SEATS_LOCKED"))
                    .seatLockOwner(lock.ownerToken())
                    .amountSnapshot(subtotal)
                    .createdAt(java.time.Instant.now())
                    .updatedAt(java.time.Instant.now())
                    .build();
            sagaInstanceStateRepository.save(sagaState);

            // 8. Create tickets for each seat
            for (int i = 0; i < seats.size(); i++) {
                Seat seat = seats.get(i);
                Ticket ticket = ticketRepository.save(Ticket.builder()
                        .bookingId(booking.getId())
                        .seatId(seat.getId())
                        .pnrCode(generatePnr())
                        .status(TicketStatus.LOCKED)
                        .cabinClass(seat.getCabinClass())
                        .build());
                    savePassenger(booking.getId(), ticket.getId(), request.getPassengers().get(i));
            }

            // 9. Build response
            List<TicketResponse> ticketResponses = ticketRepository.findByBookingIdAndDeletedAtIsNull(booking.getId())
                    .stream().map(this::toTicketResponse).toList();

            return BookingInitiateResponse.builder()
                    .bookingId(booking.getId())
                    .userId(booking.getUserId())
                    .flightId(booking.getFlightId())
                    .status(booking.getStatus())
                    .subtotalAmount(booking.getSubtotalAmount())
                    .discountAmount(booking.getDiscountAmount())
                    .totalAmount(booking.getTotalAmount())
                    .sagaId(booking.getSagaId())
                    .lockId(lock.ownerToken())
                    .lockedSeats(request.getSeatNumbers())
                    .expiresAt(booking.getExpiresAt())
                    .paymentDeadline(booking.getExpiresAt())
                    .tickets(ticketResponses)
                    .build();

        } catch (RuntimeException ex) {
            // Compensate: release all Redis locks if PostgreSQL update fails
            seatLockManager.release(lock);
            throw ex;
        }
    }

    @Transactional
    public BookingResponse create(BookingCreateRequest request, UUID userId) {
        List<Seat> seats = seatRepository.findByLockTokenAndDeletedAtIsNull(request.getSeatLockId());
        if (seats.isEmpty() || seats.stream().anyMatch(seat -> !request.getFlightId().equals(seat.getFlightId())
                || seat.getLockedUntil() == null || seat.getLockedUntil().isBefore(OffsetDateTime.now()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock expired or invalid");
        }
        if (request.getPassengers().size() != seats.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Passenger count must match locked seats");
        }
        OffsetDateTime expiresAt = OffsetDateTime.now().plusMinutes(5);
        BigDecimal subtotal = PRICE_PER_PASSENGER.multiply(BigDecimal.valueOf(seats.size()));
        Booking booking = Booking.builder()
                .userId(userId)
                .flightId(request.getFlightId())
                .status(BookingStatus.PENDING_PAYMENT)
                .subtotalAmount(subtotal)
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(subtotal)
                .sagaId(UUID.randomUUID())
                .expiresAt(expiresAt)
                .build();
        booking = bookingRepository.save(booking);

        SagaInstanceState sagaState = SagaInstanceState.builder()
                .sagaId(booking.getSagaId())
                .bookingId(booking.getId())
                .userId(booking.getUserId())
                .flightId(booking.getFlightId())
                .state("STARTED")
                .completedSteps(Collections.singletonList("SEATS_LOCKED"))
                .seatLockOwner(request.getSeatLockId())
                .amountSnapshot(subtotal)
                .createdAt(java.time.Instant.now())
                .updatedAt(java.time.Instant.now())
                .build();
        sagaInstanceStateRepository.save(sagaState);

        for (int index = 0; index < seats.size(); index++) {
            Seat seat = seats.get(index);
            seat.setStatus(SeatStatus.SOLD);
            seat.setLockToken(null);
            seat.setLockedUntil(null);
            seatRepository.save(seat);
                Ticket ticket = ticketRepository.save(Ticket.builder()
                    .bookingId(booking.getId())
                    .seatId(seat.getId())
                    .pnrCode(generatePnr())
                    .status(TicketStatus.LOCKED)
                    .cabinClass(seat.getCabinClass())
                    .build());
                    savePassenger(booking.getId(), ticket.getId(), request.getPassengers().get(index));
        }
        return toResponse(booking);
    }

    public BookingResponse get(UUID id, UUID userId) {
        return toResponse(findOwned(id, userId));
    }

    public List<BookingResponse> list(UUID userId, BookingStatus status) {
        List<Booking> bookings = status == null
                ? bookingRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId)
                : bookingRepository.findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, status);
        return bookings.stream().map(this::toResponse).toList();
    }

    public Page<BookingResponse> list(UUID userId, BookingStatus status, int page, int pageSize) {
        Pageable pageable = PageRequest.of(page - 1, pageSize);
        Page<Booking> bookings = status == null
                ? bookingRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId, pageable)
                : bookingRepository.findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, status, pageable);
        return bookings.map(this::toResponse);
    }

    @Transactional
    public BookingResponse cancel(UUID id, UUID userId, String reason) {
        Booking booking = findOwned(id, userId);
        if (booking.getStatus() == BookingStatus.CANCELLED
                || booking.getStatus() == BookingStatus.EXPIRED
                || booking.getStatus() == BookingStatus.PAYMENT_FAILED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Booking cannot be cancelled in its current status");
        }
        booking.setStatus(BookingStatus.CANCELLED);
        booking = bookingRepository.save(booking);

        sagaInstanceStateRepository.findById(booking.getSagaId()).ifPresent(sagaState -> {
            sagaState.setState("COMPENSATING");
            sagaState.setCompensationState("STARTED");
            sagaState.setCompensationReason(reason);
            sagaState.setUpdatedAt(java.time.Instant.now());
            sagaInstanceStateRepository.save(sagaState);
        });

        return toResponse(booking);
    }

    public String getSagaStatus(UUID sagaId) {
        return sagaInstanceStateRepository.findById(sagaId)
                .map(SagaInstanceState::getState)
                .orElse("UNKNOWN");
    }

    public String getSagaCurrentStep(UUID sagaId) {
        return sagaInstanceStateRepository.findById(sagaId)
                .map(state -> {
                    List<String> steps = state.getCompletedSteps();
                    return (steps != null && !steps.isEmpty()) ? steps.get(steps.size() - 1) : "UNKNOWN";
                })
                .orElse("UNKNOWN");
    }

    private Booking findOwned(UUID id, UUID userId) {
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
        if (!booking.getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found");
        }
        return booking;
    }

    private BookingResponse toResponse(Booking booking) {
        List<TicketResponse> tickets = ticketRepository.findByBookingIdAndDeletedAtIsNull(booking.getId())
                .stream().map(this::toTicketResponse).toList();
        return BookingResponse.builder()
                .bookingId(booking.getId())
                .userId(booking.getUserId())
                .flightId(booking.getFlightId())
                .status(booking.getStatus())
                .subtotalAmount(booking.getSubtotalAmount())
                .discountAmount(booking.getDiscountAmount())
                .totalAmount(booking.getTotalAmount())
                .sagaId(booking.getSagaId())
                .expiresAt(booking.getExpiresAt())
                .paymentDeadline(booking.getExpiresAt())
                .tickets(tickets)
                .build();
    }

    private TicketResponse toTicketResponse(Ticket ticket) {
        Seat seat = seatRepository.findById(ticket.getSeatId()).orElse(null);
        return TicketResponse.builder()
                .id(ticket.getId())
                .bookingId(ticket.getBookingId())
                .seatNumber(seat == null ? null : seat.getSeatNumber())
                .cabinClass(ticket.getCabinClass())
                .pnrCode(ticket.getPnrCode())
                .status(ticket.getStatus())
                .issuedAt(ticket.getIssuedAt())
                .usedAt(ticket.getUsedAt())
                .build();
    }

    private String generatePnr() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase();
    }

    private void savePassenger(UUID bookingId, UUID ticketId, PassengerRequest request) {
        passengerRepository.save(Passenger.builder()
                .bookingId(bookingId)
                .ticketId(ticketId)
                .fullName(request.getFullName())
                .identityDocumentCiphertext(encryptionService.encrypt(request.getIdentityDocument()))
                .build());
    }
}
