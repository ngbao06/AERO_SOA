package com.aerosoa.booking.service;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.dto.request.BookingCreateRequest;
import com.aerosoa.booking.dto.request.BookingInitiateRequest;
import com.aerosoa.booking.dto.request.PassengerRequest;
import com.aerosoa.booking.dto.response.BookingInitiateResponse;
import com.aerosoa.booking.dto.response.TicketResponse;
import com.aerosoa.booking.dto.response.BookingResponse;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.aerosoa.booking.config.SensitiveDataEncryptionService;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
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
    /** Fallback price when the flight service does not return a price. */
    private static final BigDecimal PRICE_PER_PASSENGER_FALLBACK = new BigDecimal("1200000.00");

    private final BookingRepository bookingRepository;
    private final SeatRepository seatRepository;
    private final TicketRepository ticketRepository;
    private final SeatLockManager seatLockManager;
    private final SagaInstanceStateRepository sagaInstanceStateRepository;
    private final SensitiveDataEncryptionService encryptionService;
    private final FlightCatalogGrpcClient flightCatalogGrpcClient;
    private final BookingSagaOrchestrator bookingSagaOrchestrator;

    public BookingService(BookingRepository bookingRepository, SeatRepository seatRepository,
                          TicketRepository ticketRepository, SeatLockManager seatLockManager,
                          SagaInstanceStateRepository sagaInstanceStateRepository,
                          SensitiveDataEncryptionService encryptionService,
                          FlightCatalogGrpcClient flightCatalogGrpcClient,
                          BookingSagaOrchestrator bookingSagaOrchestrator) {
        this.bookingRepository = bookingRepository;
        this.seatRepository = seatRepository;
        this.ticketRepository = ticketRepository;
        this.seatLockManager = seatLockManager;
        this.sagaInstanceStateRepository = sagaInstanceStateRepository;
        this.encryptionService = encryptionService;
        this.flightCatalogGrpcClient = flightCatalogGrpcClient;
        this.bookingSagaOrchestrator = bookingSagaOrchestrator;
    }

    /**
     * POST /api/v1/bookings/initiate
     * Xác thực yêu cầu → Cố gắng giành Redlock trên danh sách ghế → Lưu trạng thái PENDING vào PostgreSQL.
     */
    @Transactional
    public BookingInitiateResponse initiate(BookingInitiateRequest request, UUID userId) {
        // 0. Verify flight status via gRPC — must be SCHEDULED
        //    Circuit breaker protects this call; 503 is thrown if flight service is down.
        VerifyFlightStatusResponse flightInfo = flightCatalogGrpcClient
                .verifyFlightStatus(request.getFlightId().toString());
        if (flightInfo.getStatus() != FlightStatus.SCHEDULED) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Flight is not open for booking. Current status: " + flightInfo.getStatus().name());
        }

        BigDecimal economyPrice = parsePrice(flightInfo.getBasePriceEconomy().getAmount());
        BigDecimal businessPrice = parsePrice(flightInfo.getBasePriceBusiness().getAmount());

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
        SeatLockManager.LockHandle lock = seatLockManager.tryAcquire(request.getFlightId(), request.getSeatNumbers(), userId);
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
            BigDecimal subtotal = seats.stream()
                    .map(seat -> seat.getCabinClass() == CabinClass.BUSINESS ? businessPrice : economyPrice)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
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

            // 7. Create tickets for each seat (passenger data stored directly in ticket)
            for (int i = 0; i < seats.size(); i++) {
                Seat seat = seats.get(i);
                PassengerRequest passengerReq = request.getPassengers().get(i);
                
                String encDocument = passengerReq.getEffectiveIdentityDocument() != null 
                    ? encryptionService.encrypt(passengerReq.getEffectiveIdentityDocument()) 
                    : null;
                    
                ticketRepository.save(Ticket.builder()
                        .bookingId(booking.getId())
                        .seatId(seat.getId())
                        .pnrCode(generatePnr())
                        .status(TicketStatus.LOCKED)
                        .cabinClass(seat.getCabinClass())
                        .passengerFullName(passengerReq.getEffectiveFullName())
                        .passengerIdentityDocument(encDocument)
                        .build());
            }

            // Saga history is stored in Mongo; commands enter the PostgreSQL outbox
            // in the same booking transaction and are published asynchronously.
            bookingSagaOrchestrator.start(booking, lock.ownerToken(), seats,
                    request.getVoucherCode());

            // 8. Build response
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
        UUID effectiveLockId = request.getEffectiveLockId();
        if (effectiveLockId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "lockId or seatLockId is required");
        }
        List<Seat> seats = seatRepository.findByLockTokenAndDeletedAtIsNull(effectiveLockId);
        if (seats.isEmpty() || seats.stream().anyMatch(seat -> !request.getFlightId().equals(seat.getFlightId())
                || seat.getLockedUntil() == null || seat.getLockedUntil().isBefore(OffsetDateTime.now()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock expired or invalid");
        }
        if (!seatLockManager.isOwnedBy(effectiveLockId, userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat lock not found");
        }
        if (request.getPassengers().size() != seats.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Passenger count must match locked seats");
        }
        OffsetDateTime expiresAt = OffsetDateTime.now().plusMinutes(5);
        BigDecimal subtotal = PRICE_PER_PASSENGER_FALLBACK.multiply(BigDecimal.valueOf(seats.size()));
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
                .seatLockOwner(effectiveLockId)
                .amountSnapshot(subtotal)
                .createdAt(java.time.Instant.now())
                .updatedAt(java.time.Instant.now())
                .build();
        sagaInstanceStateRepository.save(sagaState);

        for (int index = 0; index < seats.size(); index++) {
            Seat seat = seats.get(index);
            // Seat remains LOCKED (NOT SOLD) — transition to SOLD only after payment success.
            // Do NOT clear lockToken/lockedUntil; they are needed for lock expiry/release.
            seatRepository.save(seat);
            PassengerRequest passengerReq = request.getPassengers().get(index);
            
            String encDocument = passengerReq.getEffectiveIdentityDocument() != null 
                ? encryptionService.encrypt(passengerReq.getEffectiveIdentityDocument()) 
                : null;
                
            ticketRepository.save(Ticket.builder()
                    .bookingId(booking.getId())
                    .seatId(seat.getId())
                    .pnrCode(generatePnr())
                    .status(TicketStatus.LOCKED)
                    .cabinClass(seat.getCabinClass())
                    .passengerFullName(passengerReq.getEffectiveFullName())
                    .passengerIdentityDocument(encDocument)
                    .build());
        }
        return toResponse(booking);
    }

    public BookingResponse get(UUID id, UUID userId) {
        return get(id, userId, false);
    }

    public BookingResponse get(UUID id, UUID userId, boolean privileged) {
        return toResponse(findAccessible(id, userId, privileged));
    }

    public List<BookingResponse> list(UUID userId, BookingStatus status) {
        List<Booking> bookings = status == null
                ? bookingRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId)
                : bookingRepository.findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, status);
        return bookings.stream().map(this::toResponse).toList();
    }

    public Page<BookingResponse> list(UUID userId, BookingStatus status, int page, int pageSize) {
        Pageable pageable = PageRequest.of(page - 1, pageSize);
        Page<Booking> bookings;
        if (userId == null) {
            // Admin querying all bookings — no user filter
            bookings = status == null
                    ? bookingRepository.findByDeletedAtIsNullOrderByCreatedAtDesc(pageable)
                    : bookingRepository.findByStatusAndDeletedAtIsNullOrderByCreatedAtDesc(status, pageable);
        } else {
            bookings = status == null
                    ? bookingRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId, pageable)
                    : bookingRepository.findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, status, pageable);
        }
        return bookings.map(this::toResponse);
    }

    @Transactional
    public BookingResponse cancel(UUID id, UUID userId, String reason) {
        return cancel(id, userId, false, reason);
    }

    @Transactional
    public BookingResponse cancel(UUID id, UUID userId, boolean privileged, String reason) {
        Booking booking = findAccessible(id, userId, privileged);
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
                .map(state -> state.getState() == null ? "UNKNOWN" : state.getState())
                .orElse("UNKNOWN");
    }

    private Booking findAccessible(UUID id, UUID userId, boolean privileged) {
        Booking booking = bookingRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
        if (!privileged && !booking.getUserId().equals(userId)) {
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

    private BigDecimal parsePrice(String amount) {
        if (amount == null || amount.isBlank()) {
            return PRICE_PER_PASSENGER_FALLBACK;
        }
        try {
            return new BigDecimal(amount);
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Flight catalog returned an invalid ticket price",
                    ex);
        }
    }
}
