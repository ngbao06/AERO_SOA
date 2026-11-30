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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

import com.aerosoa.booking.model.entity.SagaInstanceState;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;

@Service
public class BookingService {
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

    @Transactional
    public BookingInitiateResponse initiate(BookingInitiateRequest request, UUID userId) {
        validateSeatNumbers(request.getSeatNumbers());
        VerifyFlightStatusResponse flight = verifyOpenFlight(request.getFlightId());
        List<Seat> seats = request.getSeatNumbers().stream()
                .map(number -> seatRepository.findByFlightIdAndSeatNumberAndDeletedAtIsNull(request.getFlightId(), number)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat not found: " + number)))
                .toList();
        validatePassengerCount(request.getPassengers(), seats);
        BigDecimal subtotal = priceForSeats(request.getFlightId(), flight, seats);
        if (seats.stream().anyMatch(seat -> seat.getStatus() != SeatStatus.AVAILABLE)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Selected seat is not available");
        }

        // Establish one deadline before acquiring Redis, so PostgreSQL never outlives that lock.
        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime expiresAt = now.plus(seatLockManager.getLockTtl());
        SeatLockManager.LockHandle lock = seatLockManager.tryAcquire(request.getFlightId(), request.getSeatNumbers(), userId);
        if (lock == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already locked by another passenger");
        }
        boolean transactionOwnsCleanup = releaseOnRollback(lock);
        try {
            for (Seat seat : seats) {
                if (seatRepository.lockIfAvailable(seat.getId(), SeatStatus.LOCKED.name(), lock.ownerToken(),
                        expiresAt, now, seat.getVersion()) != 1) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock conflict on " + seat.getSeatNumber());
                }
            }
            // Native CAS clears the persistence context; reload the incremented versions and tokens.
            List<Seat> lockedSeats = seats.stream().map(seat -> seatRepository.findById(seat.getId())
                    .orElseThrow(() -> new IllegalStateException("Locked seat disappeared"))).toList();
            Booking booking = persistBooking(request.getFlightId(), userId, lockedSeats, request.getPassengers(),
                    request.getVoucherCode(), lock.ownerToken(), expiresAt, subtotal);
            BookingResponse response = toResponse(booking);
            return BookingInitiateResponse.builder()
                    .bookingId(booking.getId()).userId(userId).flightId(booking.getFlightId())
                    .status(booking.getStatus()).subtotalAmount(booking.getSubtotalAmount())
                    .discountAmount(booking.getDiscountAmount()).totalAmount(booking.getTotalAmount())
                    .sagaId(booking.getSagaId()).lockId(lock.ownerToken()).lockedSeats(request.getSeatNumbers())
                    .expiresAt(expiresAt).paymentDeadline(expiresAt).tickets(response.getTickets()).build();
        } catch (RuntimeException exception) {
            if (!transactionOwnsCleanup) releaseAfterFailure(lock, exception);
            throw exception;
        }
    }

    @Transactional
    public BookingResponse create(BookingCreateRequest request, UUID userId) {
        UUID lockId = request.getEffectiveLockId();
        if (lockId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "lockId or seatLockId is required");
        }
        VerifyFlightStatusResponse flight = verifyOpenFlight(request.getFlightId());
        // Serialize reuse of a pre-existing lock, including simultaneous legacy create requests.
        List<Seat> seats = seatRepository.findByLockTokenAndDeletedAtIsNullForUpdate(lockId);
        OffsetDateTime now = OffsetDateTime.now();
        if (seats.isEmpty() || seats.stream().anyMatch(seat -> !request.getFlightId().equals(seat.getFlightId())
                || seat.getStatus() != SeatStatus.LOCKED || seat.getLockedUntil() == null
                || !seat.getLockedUntil().isAfter(now))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock expired or invalid");
        }
        if (!seatLockManager.isOwnedBy(lockId, userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Seat lock not found");
        }
        if (request.getSeatNumbers() != null) {
            validateSeatNumbers(request.getSeatNumbers());
            if (!new HashSet<>(request.getSeatNumbers()).equals(
                    new HashSet<>(seats.stream().map(Seat::getSeatNumber).toList()))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seat numbers must match the seat lock");
            }
            List<Seat> ordered = new ArrayList<>();
            for (String number : request.getSeatNumbers()) {
                ordered.add(seats.stream().filter(seat -> seat.getSeatNumber().equals(number)).findFirst().orElseThrow());
            }
            seats = ordered;
        }
        validatePassengerCount(request.getPassengers(), seats);
        for (Seat seat : seats) {
            if (ticketRepository.existsBySeatIdAndStatusNotAndDeletedAtIsNull(seat.getId(), TicketStatus.VOIDED)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock is already attached to a booking");
            }
        }
        OffsetDateTime expiresAt = seats.stream().map(Seat::getLockedUntil).min(OffsetDateTime::compareTo).orElseThrow();
        BigDecimal subtotal = priceForSeats(request.getFlightId(), flight, seats);
        return toResponse(persistBooking(request.getFlightId(), userId, seats, request.getPassengers(),
                request.getVoucherCode(), lockId, expiresAt, subtotal));
    }

    private Booking persistBooking(UUID flightId, UUID userId, List<Seat> seats, List<PassengerRequest> passengers,
                                   String voucherCode, UUID lockOwner, OffsetDateTime expiresAt, BigDecimal subtotal) {
        if (!expiresAt.isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock expired or invalid");
        }
        Booking booking = bookingRepository.save(Booking.builder()
                .userId(userId).flightId(flightId).status(BookingStatus.PENDING_PAYMENT)
                .subtotalAmount(subtotal).discountAmount(BigDecimal.ZERO).totalAmount(subtotal)
                .sagaId(UUID.randomUUID()).expiresAt(expiresAt).build());
        for (int index = 0; index < seats.size(); index++) {
            Seat seat = seats.get(index);
            PassengerRequest passenger = passengers.get(index);
            String document = passenger.getEffectiveIdentityDocument();
            ticketRepository.save(Ticket.builder().bookingId(booking.getId()).seatId(seat.getId())
                    .pnrCode(generatePnr()).status(TicketStatus.LOCKED).cabinClass(seat.getCabinClass())
                    .passengerFullName(passenger.getEffectiveFullName())
                    .passengerIdentityDocument(document == null ? null : encryptionService.encrypt(document)).build());
        }
        bookingSagaOrchestrator.start(booking, lockOwner, seats, voucherCode);
        return booking;
    }

    private VerifyFlightStatusResponse verifyOpenFlight(UUID flightId) {
        VerifyFlightStatusResponse flight = flightCatalogGrpcClient.verifyFlightStatus(flightId.toString());
        if (flight.getStatus() != FlightStatus.SCHEDULED && flight.getStatus() != FlightStatus.DELAYED) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Flight " + flightId + " is not open for booking: " + flight.getStatus().name());
        }
        return flight;
    }

    private BigDecimal priceForSeats(UUID flightId, VerifyFlightStatusResponse flight, List<Seat> seats) {
        EnumMap<CabinClass, BigDecimal> prices = new EnumMap<>(CabinClass.class);
        return seats.stream().map(seat -> prices.computeIfAbsent(seat.getCabinClass(), cabin -> parsePrice(
                cabin == CabinClass.BUSINESS ? flight.getBasePriceBusiness().getAmount()
                        : flight.getBasePriceEconomy().getAmount(), flightId, cabin)))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void validateSeatNumbers(List<String> seatNumbers) {
        if (seatNumbers == null || seatNumbers.isEmpty()
                || seatNumbers.stream().anyMatch(number -> number == null || number.isBlank())
                || new HashSet<>(seatNumbers).size() != seatNumbers.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seat numbers must be non-empty and unique");
        }
    }

    private void validatePassengerCount(List<PassengerRequest> passengers, List<Seat> seats) {
        if (passengers == null || passengers.size() != seats.size() || passengers.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Passenger count must match seat count");
        }
    }

    private boolean releaseOnRollback(SeatLockManager.LockHandle lock) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return false;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) seatLockManager.release(lock);
            }
        });
        return true;
    }

    private void releaseAfterFailure(SeatLockManager.LockHandle lock, RuntimeException original) {
        try {
            seatLockManager.release(lock);
        } catch (RuntimeException releaseFailure) {
            original.addSuppressed(releaseFailure);
        }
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
        return list(userId, null, status, page, pageSize);
    }

    public Page<BookingResponse> list(UUID userId, UUID flightId, BookingStatus status, int page, int pageSize) {
        Pageable pageable = PageRequest.of(page - 1, pageSize);
        Page<Booking> bookings;
        if (userId == null) {
            if (flightId != null && status != null) {
                bookings = bookingRepository.findByFlightIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(flightId, status, pageable);
            } else if (flightId != null) {
                bookings = bookingRepository.findByFlightIdAndDeletedAtIsNullOrderByCreatedAtDesc(flightId, pageable);
            } else if (status != null) {
                bookings = bookingRepository.findByStatusAndDeletedAtIsNullOrderByCreatedAtDesc(status, pageable);
            } else {
                bookings = bookingRepository.findByDeletedAtIsNullOrderByCreatedAtDesc(pageable);
            }
        } else {
            if (flightId != null && status != null) {
                bookings = bookingRepository.findByUserIdAndFlightIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, flightId, status, pageable);
            } else if (flightId != null) {
                bookings = bookingRepository.findByUserIdAndFlightIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId, flightId, pageable);
            } else if (status != null) {
                bookings = bookingRepository.findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(userId, status, pageable);
            } else {
                bookings = bookingRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId, pageable);
            }
        }
        return bookings.map(this::toResponse);
    }

    @Transactional
    public BookingResponse cancel(UUID id, UUID userId, String reason) {
        return cancel(id, userId, false, reason);
    }

    @Transactional
    public BookingResponse cancel(UUID id, UUID userId, boolean privileged, String reason) {
        findAccessible(id, userId, privileged);
        return toResponse(bookingSagaOrchestrator.cancelBooking(id, reason));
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

    public long countConfirmedBookings(UUID flightId) {
        return bookingRepository.countByFlightIdAndStatusAndDeletedAtIsNull(flightId, BookingStatus.CONFIRMED);
    }

    public List<UUID> getAffectedConfirmedPassengerIds(UUID flightId) {
        return bookingRepository.findDistinctUserIdsByFlightIdAndStatus(flightId, BookingStatus.CONFIRMED);
    }

    public Booking getInternalBooking(UUID bookingId) {
        return bookingRepository.findByIdAndDeletedAtIsNull(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
    }

    public List<Map<String, Object>> getUsedTicketsForFlight(UUID flightId) {
        return ticketRepository.findUsedTicketsByFlightId(flightId).stream()
                .map(row -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("ticketId", row.getTicketId());
                    item.put("bookingId", row.getBookingId());
                    item.put("userId", row.getUserId());
                    item.put("seatId", row.getSeatId());
                    item.put("pnrCode", row.getPnrCode());
                    item.put("cabinClass", row.getCabinClass() != null ? row.getCabinClass().name() : null);
                    item.put("status", row.getStatus() != null ? row.getStatus().name() : TicketStatus.USED.name());
                    item.put("usedAt", row.getUsedAt());
                    item.put("bookingTotalAmount", row.getBookingTotalAmount() != null ? row.getBookingTotalAmount().toPlainString() : null);
                    return item;
                })
                .toList();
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

    private BigDecimal parsePrice(String amount, UUID flightId, CabinClass cabinClass) {
        String context = "Flight catalog returned an invalid ticket price for flight " + flightId
                + ", fare class " + cabinClass;
        if (amount == null || amount.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, context + ": missing amount");
        }
        try {
            BigDecimal price = new BigDecimal(amount);
            if (price.signum() <= 0) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, context + ": amount must be positive");
            }
            return price;
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, context + ": malformed amount", ex);
        }
    }
}
