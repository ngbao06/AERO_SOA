package com.aerosoa.booking.controller;

import com.aerosoa.booking.config.InternalServiceAuthVerifier;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.service.BookingService;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class InternalBookingControllerTest {
    private static final String SECRET = "super-internal-secret";

    @Test
    void rejectsMissingOrWrongInternalCredentials() throws Exception {
        BookingService bookingService = mock(BookingService.class);
        InternalBookingController controller = new InternalBookingController(
                new InternalServiceAuthVerifier(SECRET), bookingService);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(controller).build();
        UUID flightId = UUID.randomUUID();

        // Missing headers -> 401
        mvc.perform(get("/internal/v1/flights/{id}/confirmed-bookings", flightId))
                .andExpect(status().isUnauthorized());

        // Missing secret -> 401
        mvc.perform(get("/internal/v1/flights/{id}/confirmed-bookings", flightId)
                        .header("X-Internal-Service", "flight-catalog-service"))
                .andExpect(status().isUnauthorized());

        // Wrong secret -> 403
        mvc.perform(get("/internal/v1/flights/{id}/confirmed-bookings", flightId)
                        .header("X-Internal-Service", "flight-catalog-service")
                        .header("X-Internal-Secret", "wrong-secret"))
                .andExpect(status().isForbidden());

        // Forged ADMIN user headers without internal secret -> 401
        mvc.perform(get("/internal/v1/flights/{id}/affected-passengers", flightId)
                        .header("X-User-Id", UUID.randomUUID().toString())
                        .header("X-User-Roles", "ADMIN"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(bookingService);
    }

    @Test
    void returnsConfirmedBookingsAffectedPassengersAndBookingWithValidInternalCredentials() throws Exception {
        BookingService bookingService = mock(BookingService.class);
        InternalBookingController controller = new InternalBookingController(
                new InternalServiceAuthVerifier(SECRET), bookingService);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(controller).build();

        UUID flightId = UUID.randomUUID();
        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();
        UUID bookingId = UUID.randomUUID();
        UUID sagaId = UUID.randomUUID();

        when(bookingService.countConfirmedBookings(flightId)).thenReturn(2L);
        when(bookingService.getAffectedConfirmedPassengerIds(flightId)).thenReturn(List.of(userA, userB));
        when(bookingService.getInternalBooking(bookingId)).thenReturn(Booking.builder()
                .id(bookingId)
                .userId(userA)
                .flightId(flightId)
                .status(BookingStatus.CONFIRMED)
                .subtotalAmount(new BigDecimal("1500000.00"))
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("1500000.00"))
                .sagaId(sagaId)
                .expiresAt(OffsetDateTime.now().plusMinutes(5))
                .build());

        mvc.perform(get("/internal/v1/flights/{id}/confirmed-bookings", flightId)
                        .header("X-Internal-Service", "flight-catalog-service")
                        .header("X-Internal-Secret", SECRET))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.hasConfirmedBookings").value(true))
                .andExpect(jsonPath("$.data.confirmedCount").value(2));

        mvc.perform(get("/internal/v1/flights/{id}/affected-passengers", flightId)
                        .header("X-Internal-Service", "identity-notification-service")
                        .header("X-Internal-Secret", SECRET))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.userIds[0]").value(userA.toString()))
                .andExpect(jsonPath("$.data.userIds[1]").value(userB.toString()));

        UUID ticketId = UUID.randomUUID();
        when(bookingService.getUsedTicketsForFlight(flightId)).thenReturn(List.of(Map.of(
                "ticketId", ticketId,
                "bookingId", bookingId,
                "userId", userA,
                "cabinClass", "BUSINESS",
                "status", "USED"
        )));
        mvc.perform(get("/internal/v1/flights/{id}/used-tickets", flightId)
                        .header("X-Internal-Service", "loyalty-voucher-service")
                        .header("X-Internal-Secret", SECRET))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.tickets[0].ticketId").value(ticketId.toString()))
                .andExpect(jsonPath("$.data.tickets[0].userId").value(userA.toString()))
                .andExpect(jsonPath("$.data.tickets[0].status").value("USED"));

        mvc.perform(get("/internal/v1/bookings/{id}", bookingId)
                        .header("X-Internal-Service", "payment-service")
                        .header("X-Internal-Secret", SECRET))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value(userA.toString()))
                .andExpect(jsonPath("$.data.sagaId").value(sagaId.toString()));
    }
}
