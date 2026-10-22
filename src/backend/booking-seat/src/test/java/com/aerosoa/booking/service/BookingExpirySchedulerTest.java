package com.aerosoa.booking.service;

import com.aerosoa.booking.model.repository.BookingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BookingExpirySchedulerTest {
    @Mock private BookingRepository bookings;
    @Mock private BookingSagaOrchestrator orchestrator;
    private BookingExpiryScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new BookingExpiryScheduler(bookings, orchestrator, 2);
    }

    @Test
    void requestsBoundedBatchAndUsesSameUtcCutoffForEveryBooking() {
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        when(bookings.findExpiredPendingIds(any(), eq(PageRequest.of(0, 2)))).thenReturn(List.of(first, second));
        OffsetDateTime before = OffsetDateTime.now(ZoneOffset.UTC);

        scheduler.expireBookings();

        ArgumentCaptor<OffsetDateTime> cutoff = ArgumentCaptor.forClass(OffsetDateTime.class);
        verify(bookings).findExpiredPendingIds(cutoff.capture(), eq(PageRequest.of(0, 2)));
        assertThat(cutoff.getValue()).isBetween(before, OffsetDateTime.now(ZoneOffset.UTC));
        assertThat(cutoff.getValue().getOffset()).isEqualTo(ZoneOffset.UTC);
        verify(orchestrator).expireBooking(first, cutoff.getValue());
        verify(orchestrator).expireBooking(second, cutoff.getValue());
    }

    @Test
    void failingBookingDoesNotPreventRemainingBatchItems() {
        UUID failed = UUID.randomUUID();
        UUID next = UUID.randomUUID();
        when(bookings.findExpiredPendingIds(any(), eq(PageRequest.of(0, 2)))).thenReturn(List.of(failed, next));
        doThrow(new IllegalStateException("transaction failed")).when(orchestrator).expireBooking(eq(failed), any());

        scheduler.expireBookings();

        verify(orchestrator).expireBooking(eq(next), any());
    }

    @Test
    void emptyExpiredBatchDoesNotCallOrchestrator() {
        when(bookings.findExpiredPendingIds(any(), eq(PageRequest.of(0, 2)))).thenReturn(List.of());

        scheduler.expireBookings();

        verifyNoInteractions(orchestrator);
    }

    @Test
    void rejectsUnboundedOrEmptyBatchConfiguration() {
        assertThatThrownBy(() -> new BookingExpiryScheduler(bookings, orchestrator, 0))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
