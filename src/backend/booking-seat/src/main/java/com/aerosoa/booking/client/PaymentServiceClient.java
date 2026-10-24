package com.aerosoa.booking.client;

import com.aerosoa.booking.dto.response.BookingPaymentResponse;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.UUID;

@Component
public class PaymentServiceClient {
    private static final Logger log = LoggerFactory.getLogger(PaymentServiceClient.class);
    private static final Set<String> PAYMENT_STATUSES = Set.of(
            "PROCESSING", "COMPLETED", "FAILED", "CANCELLED", "REFUNDED");

    private final RestClient client;

    @Autowired
    public PaymentServiceClient(RestClient.Builder builder,
                                @Value("${booking.payment.base-url:http://localhost:8083}") String baseUrl,
                                @Value("${booking.payment.connect-timeout-ms:2000}") int connectTimeoutMs,
                                @Value("${booking.payment.read-timeout-ms:5000}") int readTimeoutMs) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(connectTimeoutMs))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        this.client = builder.baseUrl(baseUrl).requestFactory(requestFactory).build();
    }

    PaymentServiceClient(RestClient client) {
        this.client = client;
    }

    public BookingPaymentResponse getPayment(UUID bookingId, String authorization, String requestId) {
        try {
            JsonNode envelope = client.get()
                    .uri("/api/v1/bookings/{bookingId}/payment", bookingId)
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .header("X-Request-Id", requestId)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(JsonNode.class);
            return parsePayment(envelope, bookingId);
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (status == 404) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found for booking", exception);
            }
            if (status == 401 || status == 403) {
                throw new ResponseStatusException(HttpStatus.valueOf(status),
                        status == 401 ? "Payment authentication failed" : "Payment access denied", exception);
            }
            log.warn("Payment lookup failed bookingId={} requestId={} upstreamStatus={}", bookingId, requestId, status);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Payment service request failed", exception);
        } catch (ResourceAccessException exception) {
            log.warn("Payment lookup unavailable bookingId={} requestId={}", bookingId, requestId);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Payment service is unavailable", exception);
        } catch (RestClientException | IllegalArgumentException | DateTimeException exception) {
            log.warn("Invalid payment summary bookingId={} requestId={}", bookingId, requestId);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Payment service returned an invalid summary", exception);
        }
    }

    private BookingPaymentResponse parsePayment(JsonNode envelope, UUID bookingId) {
        if (envelope == null || !envelope.path("success").isBoolean() || !envelope.path("success").booleanValue()) {
            throw new IllegalArgumentException("Invalid payment response envelope");
        }
        JsonNode data = envelope.path("data");
        UUID responseBookingId = UUID.fromString(requiredText(data, "bookingId"));
        if (!bookingId.equals(responseBookingId)) {
            throw new IllegalArgumentException("Payment does not belong to the requested booking");
        }
        String status = requiredText(data, "status");
        if (!PAYMENT_STATUSES.contains(status)) {
            throw new IllegalArgumentException("Invalid payment status");
        }
        return BookingPaymentResponse.builder()
                .paymentId(UUID.fromString(requiredText(data, "paymentId")))
                .bookingId(responseBookingId)
                .amount(new BigDecimal(requiredText(data, "amount")))
                .status(status)
                .expiresAt(OffsetDateTime.parse(requiredText(data, "expiresAt")))
                .build();
    }

    private String requiredText(JsonNode data, String field) {
        JsonNode value = data.path(field);
        if (!value.isTextual() || value.textValue().isBlank()) {
            throw new IllegalArgumentException("Missing or invalid payment field: " + field);
        }
        return value.textValue();
    }
}
