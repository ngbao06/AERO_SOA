package com.aerosoa.booking.controller;

import com.aerosoa.booking.client.PaymentServiceClient;
import com.aerosoa.booking.dto.response.BookingPaymentResponse;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.service.BookingPaymentService;
import com.aerosoa.booking.service.BookingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class BookingPaymentControllerTest {
    private final UUID bookingId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final String requestId = UUID.randomUUID().toString();
    private final String token = "Bearer test-token";

    @Mock private BookingService bookingService;
    @Mock private PaymentServiceClient paymentServiceClient;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        BookingPaymentService paymentService = new BookingPaymentService(bookingService, paymentServiceClient);
        mvc = MockMvcBuilders.standaloneSetup(new BookingController(bookingService, paymentService))
                .setControllerAdvice(new ApiExceptionHandler())
                .addFilters(new RequestIdFilter())
                .build();
    }

    @Test
    void returnsAuthoritativeSummaryWithStringAmountAndStandardEnvelope() throws Exception {
        when(paymentServiceClient.getPayment(bookingId, token, requestId)).thenReturn(payment());

        mvc.perform(request(token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Booking payment retrieved successfully"))
                .andExpect(jsonPath("$.data.bookingId").value(bookingId.toString()))
                .andExpect(jsonPath("$.data.amount").isString())
                .andExpect(jsonPath("$.data.amount").value("1200000.00"))
                .andExpect(jsonPath("$.data.status").value("PROCESSING"))
                .andExpect(jsonPath("$.data.method").doesNotExist())
                .andExpect(jsonPath("$.data.checkoutUrl").doesNotExist())
                .andExpect(jsonPath("$.requestId").value(requestId))
                .andExpect(header().string("X-Request-Id", requestId));
        verify(bookingService).get(bookingId, userId, false);
    }

    @Test
    void allowsAdminToReadAnotherOwnersPayment() throws Exception {
        when(paymentServiceClient.getPayment(bookingId, token, requestId)).thenReturn(payment());

        mvc.perform(request(token).header("X-User-Roles", "PASSENGER, ADMIN"))
                .andExpect(status().isOk());

        verify(bookingService).get(bookingId, userId, true);
    }

    @Test
    void returnsDistinctNotFoundWhenPaymentHasNotBeenCreated() throws Exception {
        when(paymentServiceClient.getPayment(bookingId, token, requestId))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found for booking"));

        mvc.perform(request(token)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Payment not found for booking"))
                .andExpect(jsonPath("$.error.code").value("RESOURCE_NOT_FOUND"));
    }

    @Test
    void doesNotQueryPaymentForMissingBooking() throws Exception {
        when(bookingService.get(bookingId, userId, false))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));

        mvc.perform(request(token)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Booking not found"));

        verifyNoInteractions(paymentServiceClient);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PASSENGER", "UNKNOWN_ROLE"})
    void wrongOwnerCannotReadPaymentWithoutAdminRole(String role) throws Exception {
        when(bookingService.get(bookingId, userId, false))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));

        mvc.perform(request(token).header("X-User-Roles", role)).andExpect(status().isNotFound());

        verifyNoInteractions(paymentServiceClient);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"Basic invalid", "Bearer ", "Bearer    "})
    void missingBearerTokenReturnsUnauthorizedBeforeAnyLookup(String authorization) throws Exception {
        mvc.perform(request(authorization)).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("AUTHENTICATION_REQUIRED"));

        verifyNoInteractions(bookingService, paymentServiceClient);
    }

    private MockHttpServletRequestBuilder request(String authorization) {
        MockHttpServletRequestBuilder request = get("/api/v1/bookings/{bookingId}/payment", bookingId)
                .header("X-User-Id", userId.toString()).header("X-Request-Id", requestId);
        if (authorization != null) {
            request.header("Authorization", authorization);
        }
        return request;
    }

    private BookingPaymentResponse payment() {
        return BookingPaymentResponse.builder().paymentId(UUID.randomUUID()).bookingId(bookingId)
                .amount(new BigDecimal("1200000.00")).status("PROCESSING")
                .expiresAt(OffsetDateTime.parse("2026-10-22T10:00:00Z")).build();
    }
}
