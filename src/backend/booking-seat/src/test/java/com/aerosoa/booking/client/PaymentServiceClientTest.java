package com.aerosoa.booking.client;

import com.aerosoa.booking.dto.response.BookingPaymentResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.net.SocketTimeoutException;
import java.util.UUID;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class PaymentServiceClientTest {
    private static final UUID BOOKING_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID PAYMENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
    private static final String REQUEST_ID = "33333333-3333-4333-8333-333333333333";
    private static final String TOKEN = "Bearer test-token";
    private static final String SUMMARY = """
            {"success":true,"data":{"paymentId":"%s","bookingId":"%s",
            "amount":"1200000.00","status":"PROCESSING","expiresAt":"2026-10-22T10:00:00Z"}}
            """.formatted(PAYMENT_ID, BOOKING_ID);

    private MockRestServiceServer server;
    private PaymentServiceClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://payment-service:8083");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new PaymentServiceClient(builder.build());
    }

    @AfterEach
    void verifyRequests() {
        server.verify();
    }

    @Test
    void retrievesRealSummaryAndForwardsBearerAndRequestId() {
        server.expect(requestTo(paymentUrl()))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", TOKEN))
                .andExpect(header("X-Request-Id", REQUEST_ID))
                .andRespond(withSuccess(SUMMARY, MediaType.APPLICATION_JSON));

        BookingPaymentResponse result = client.getPayment(BOOKING_ID, TOKEN, REQUEST_ID);

        assertThat(result.getPaymentId()).isEqualTo(PAYMENT_ID);
        assertThat(result.getBookingId()).isEqualTo(BOOKING_ID);
        assertThat(result.getAmount()).isEqualByComparingTo("1200000.00");
        assertThat(result.getStatus()).isEqualTo("PROCESSING");
        assertThat(result.getExpiresAt()).hasToString("2026-10-22T10:00Z");
    }

    @ParameterizedTest
    @CsvSource({"401,401", "403,403", "404,404", "422,502", "500,502", "503,502"})
    void mapsUpstreamHttpErrorsWithoutLeakingResponseBody(int upstream, int expected) {
        server.expect(requestTo(paymentUrl())).andRespond(withStatus(HttpStatus.valueOf(upstream))
                .contentType(MediaType.APPLICATION_JSON).body("{\"providerSecret\":\"hidden\"}"));

        assertThatThrownBy(() -> client.getPayment(BOOKING_ID, TOKEN, REQUEST_ID))
                .isInstanceOfSatisfying(ResponseStatusException.class, exception -> {
                    assertThat(exception.getStatusCode().value()).isEqualTo(expected);
                    assertThat(exception.getReason()).doesNotContain("hidden");
                    if (upstream == 404) {
                        assertThat(exception.getReason()).isEqualTo("Payment not found for booking");
                    }
                });
    }

    @Test
    void mapsNetworkTimeoutToServiceUnavailable() {
        server.expect(requestTo(paymentUrl())).andRespond(withException(new SocketTimeoutException("timed out")));

        assertThatThrownBy(() -> client.getPayment(BOOKING_ID, TOKEN, REQUEST_ID))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        exception -> assertThat(exception.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @ParameterizedTest
    @MethodSource("invalidSummaries")
    void rejectsMalformedOrMismatchedSummaries(String body) {
        server.expect(requestTo(paymentUrl())).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.getPayment(BOOKING_ID, TOKEN, REQUEST_ID))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        exception -> assertThat(exception.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }

    private static Stream<String> invalidSummaries() {
        return Stream.of("not-json", "", "{}", "{\"success\":true,\"data\":null}",
                SUMMARY.replace("\"success\":true", "\"success\":false"),
                SUMMARY.replace(BOOKING_ID.toString(), UUID.randomUUID().toString()),
                SUMMARY.replace(PAYMENT_ID.toString(), "invalid-id"),
                SUMMARY.replace("\"1200000.00\"", "1200000.00"),
                SUMMARY.replace("1200000.00", "not-money"),
                SUMMARY.replace("PROCESSING", "UNKNOWN"),
                SUMMARY.replace("2026-10-22T10:00:00Z", "not-a-date"),
                SUMMARY.replace("\"expiresAt\":\"2026-10-22T10:00:00Z\"", "\"expiresAt\":null"));
    }

    private String paymentUrl() {
        return "http://payment-service:8083/api/v1/bookings/" + BOOKING_ID + "/payment";
    }
}
