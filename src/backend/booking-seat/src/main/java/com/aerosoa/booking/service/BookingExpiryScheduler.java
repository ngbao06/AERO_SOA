package com.aerosoa.booking.service;

import com.aerosoa.booking.model.repository.BookingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@Component
public class BookingExpiryScheduler {
    private static final Logger log = LoggerFactory.getLogger(BookingExpiryScheduler.class);
    private final BookingRepository bookings;
    private final BookingSagaOrchestrator orchestrator;
    private final int batchSize;

    public BookingExpiryScheduler(BookingRepository bookings, BookingSagaOrchestrator orchestrator,
                                 @Value("${booking.saga.expiry.batch-size:100}") int batchSize) {
        if (batchSize < 1) throw new IllegalArgumentException("Booking expiry batch size must be positive");
        this.bookings = bookings;
        this.orchestrator = orchestrator;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${booking.saga.expiry.fixed-delay-ms:10000}")
    public void expireBookings() {
        OffsetDateTime cutoff = OffsetDateTime.now(ZoneOffset.UTC);
        for (UUID bookingId : bookings.findExpiredPendingIds(cutoff, PageRequest.of(0, batchSize))) {
            try {
                // Each invocation enters its own proxied transaction; a failed item cannot roll back the batch.
                orchestrator.expireBooking(bookingId, cutoff);
            } catch (Exception failure) {
                log.error("Booking expiry failed bookingId={}", bookingId, failure);
            }
        }
    }
}
