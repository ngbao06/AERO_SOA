package com.aerosoa.booking.service;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.client.PaymentVerificationClient;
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
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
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
    private final FlightCatalogGrpcClient flightCatalogGrpcClient;
    private final PaymentVerificationClient paymentVerificationClient;

    public TicketService(TicketRepository ticketRepository, SeatRepository seatRepository, BookingRepository bookingRepository,
                         TicketQrCodeService ticketQrCodeService,
                         SeatLockManager seatLockManager) {
        this(ticketRepository, seatRepository, bookingRepository, ticketQrCodeService, seatLockManager, null, null);
    }

    public TicketService(TicketRepository ticketRepository, SeatRepository seatRepository, BookingRepository bookingRepository,
                         TicketQrCodeService ticketQrCodeService,
                         SeatLockManager seatLockManager,
                         FlightCatalogGrpcClient flightCatalogGrpcClient) {
        this(ticketRepository, seatRepository, bookingRepository, ticketQrCodeService, seatLockManager, flightCatalogGrpcClient, null);
    }

    @Autowired
    public TicketService(TicketRepository ticketRepository, SeatRepository seatRepository, BookingRepository bookingRepository,
                         TicketQrCodeService ticketQrCodeService,
                         SeatLockManager seatLockManager,
                         FlightCatalogGrpcClient flightCatalogGrpcClient,
                         PaymentVerificationClient paymentVerificationClient) {
        this.ticketRepository = ticketRepository;
        this.seatRepository = seatRepository;
        this.bookingRepository = bookingRepository;
        this.ticketQrCodeService = ticketQrCodeService;
        this.seatLockManager = seatLockManager;
        this.flightCatalogGrpcClient = flightCatalogGrpcClient;
        this.paymentVerificationClient = paymentVerificationClient;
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

        Seat currentSeat = seatRepository.findById(ticket.getSeatId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Seat not found"));
        BigDecimal upgradeFee = BigDecimal.ZERO;
        String verifiedPaymentRef = null;
        if (flightCatalogGrpcClient != null) {
            VerifyFlightStatusResponse flight = flightCatalogGrpcClient.verifyFlightStatus(currentSeat.getFlightId().toString());
            if (flight.getStatus() == FlightStatus.DEPARTED
                    || flight.getStatus() == FlightStatus.COMPLETED
                    || flight.getStatus() == FlightStatus.CANCELLED
                    || flight.getStatus() == FlightStatus.FLIGHT_STATUS_UNSPECIFIED
                    || flight.getStatus() == FlightStatus.UNRECOGNIZED) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Cannot upgrade ticket: flight is " + flight.getStatus().name());
            }
            BigDecimal economyPrice = parseMoneyAmount(
                    flight.hasBasePriceEconomy() ? flight.getBasePriceEconomy().getAmount() : null,
                    currentSeat.getFlightId(), CabinClass.ECONOMY);
            BigDecimal businessPrice = parseMoneyAmount(
                    flight.hasBasePriceBusiness() ? flight.getBasePriceBusiness().getAmount() : null,
                    currentSeat.getFlightId(), CabinClass.BUSINESS);
            upgradeFee = businessPrice.subtract(economyPrice).max(BigDecimal.ZERO);
            if (upgradeFee.signum() > 0) {
                verifiedPaymentRef = verifyAuthoritativeUpgradePayment(ticket, upgradeFee, paymentReference);
            }
        }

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
            boolean lockReleasedOrScheduled = false;
            try {
                OffsetDateTime lockExpiresAt = OffsetDateTime.now().plus(seatLockManager.getLockTtl());
                if (seatRepository.lockIfAvailable(newSeat.getId(), SeatStatus.LOCKED.name(), lock.ownerToken(),
                        lockExpiresAt, OffsetDateTime.now(), newSeat.getVersion()) != 1) {
                    seatLockManager.release(lock);
                    lockReleasedOrScheduled = true;
                    continue;
                }

                // Hold the Redis seat lock across the DB transaction; release only on commit/rollback.
                lockReleasedOrScheduled = scheduleLockReleaseAfterCompletion(lock);
                String oldSeatNumber = currentSeat.getSeatNumber();
                currentSeat.setStatus(SeatStatus.AVAILABLE);
                seatRepository.save(currentSeat);

                if (seatRepository.transitionLockedSeat(newSeat.getId(), lock.ownerToken(), newSeat.getVersion() + 1,
                        SeatStatus.SOLD.name()) != 1) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat lock changed before upgrade");
                }

                ticket.setSeatId(newSeat.getId());
                ticket.setCabinClass(CabinClass.BUSINESS);
                if (verifiedPaymentRef != null) {
                    ticket.setUpgradePaymentReference(verifiedPaymentRef);
                }
                ticketRepository.save(ticket);
                if (!lockReleasedOrScheduled) {
                    seatLockManager.release(lock);
                    lockReleasedOrScheduled = true;
                }

                Map<String, Object> result = new LinkedHashMap<>();
                result.put("ticketId", ticket.getId());
                result.put("oldSeatNumber", oldSeatNumber);
                result.put("seatNumber", newSeat.getSeatNumber());
                result.put("cabinClass", ticket.getCabinClass());
                result.put("status", ticket.getStatus());
                result.put("upgradeFee", upgradeFee.toPlainString());
                result.put("reason", reason != null ? reason : "");
                result.put("paymentReference", paymentReference != null ? paymentReference : "");
                return result;
            } catch (RuntimeException exception) {
                if (!lockReleasedOrScheduled) {
                    seatLockManager.release(lock);
                }
                throw exception;
            }
        }
        throw new ResponseStatusException(HttpStatus.CONFLICT, "No BUSINESS class seats available for upgrade");
    }

    private String verifyAuthoritativeUpgradePayment(Ticket ticket, BigDecimal upgradeFee, String paymentReference) {
        if (paymentReference == null || paymentReference.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Authoritative paymentReference is required for paid cabin upgrade");
        }
        String normalizedRef = paymentReference.trim();
        if (ticketRepository.existsByUpgradePaymentReferenceAndDeletedAtIsNull(normalizedRef)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Payment reference has already been used for a cabin upgrade");
        }
        if (paymentVerificationClient == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Payment verification service is not configured");
        }

        PaymentVerificationClient.VerifiedUpgradePayment payment = paymentVerificationClient
                .verifyPaymentReference(normalizedRef)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Payment reference could not be verified with Payment Service"));

        if (payment.status() == null
                || (!"COMPLETED".equalsIgnoreCase(payment.status()) && !"SUCCESS".equalsIgnoreCase(payment.status()))) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Upgrade payment is not completed (status=" + payment.status() + ")");
        }

        Booking booking = bookingRepository.findByIdAndDeletedAtIsNull(ticket.getBookingId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found for ticket"));

        if (payment.bookingId() == null || !booking.getId().equals(payment.bookingId())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Payment reference does not belong to this ticket booking");
        }
        if (payment.userId() != null && booking.getUserId() != null && !booking.getUserId().equals(payment.userId())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Payment owner does not match ticket owner");
        }
        if (payment.currency() != null && !"VND".equalsIgnoreCase(payment.currency())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Unsupported upgrade payment currency: " + payment.currency());
        }
        if (payment.amount() == null || payment.amount().compareTo(upgradeFee) != 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Upgrade payment amount must exactly match the required upgrade fee");
        }

        return normalizedRef;
    }

    private boolean scheduleLockReleaseAfterCompletion(SeatLockManager.LockHandle lock) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            return false;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                seatLockManager.release(lock);
            }
        });
        return true;
    }

    private BigDecimal parseMoneyAmount(String amount, UUID flightId, CabinClass cabinClass) {
        if (amount == null || amount.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Flight catalog did not provide authoritative price for flight " + flightId + " " + cabinClass);
        }
        try {
            BigDecimal value = new BigDecimal(amount);
            if (value.signum() <= 0) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Flight catalog returned non-positive price for flight " + flightId + " " + cabinClass);
            }
            return value;
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Flight catalog returned invalid price for flight " + flightId + " " + cabinClass, ex);
        }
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
