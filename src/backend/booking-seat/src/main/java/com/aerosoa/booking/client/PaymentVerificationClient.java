package com.aerosoa.booking.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Component
public class PaymentVerificationClient {
    private final String baseUrl;
    private final String internalSecret;
    private final Duration readTimeout;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public PaymentVerificationClient(
            @Value("${booking.payment.base-url:http://payment-service:8083}") String baseUrl,
            @Value("${booking.internal.secret:${INTERNAL_SERVICE_SECRET:local-internal-service-secret}}") String internalSecret,
            @Value("${booking.payment.connect-timeout-ms:2000}") long connectTimeoutMs,
            @Value("${booking.payment.read-timeout-ms:5000}") long readTimeoutMs,
            ObjectMapper objectMapper) {
        this.baseUrl = baseUrl != null ? baseUrl.replaceAll("/+$", "") : "";
        this.internalSecret = internalSecret != null ? internalSecret.trim() : "";
        this.readTimeout = Duration.ofMillis(Math.max(500, readTimeoutMs));
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(Math.max(500, connectTimeoutMs)))
                .build();
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public Optional<VerifiedUpgradePayment> verifyPaymentReference(String paymentReference) {
        if (baseUrl.isBlank() || internalSecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Payment verification client is not configured");
        }
        String encodedRef = URLEncoder.encode(paymentReference.trim(), StandardCharsets.UTF_8);
        String url = baseUrl + "/api/v1/internal/payments/verify-reference/" + encodedRef;

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(readTimeout)
                .header("Accept", "application/json")
                .header("X-Internal-Service", "booking-seat-service")
                .header("X-Internal-Secret", internalSecret)
                .GET()
                .build();

        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == HttpStatus.NOT_FOUND.value()) {
                return Optional.empty();
            }
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Payment verification failed for reference {} with HTTP {}", paymentReference, response.statusCode());
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Unable to verify upgrade payment with Payment Service");
            }

            JsonNode root = objectMapper.readTree(response.body());
            if (!root.path("success").asBoolean(false)) {
                return Optional.empty();
            }
            JsonNode data = root.path("data");
            if (data.isMissingNode() || data.isNull()) {
                return Optional.empty();
            }

            String paymentId = textOrNull(data, "paymentId");
            UUID bookingId = uuidOrNull(textOrNull(data, "bookingId"));
            UUID userId = uuidOrNull(textOrNull(data, "userId"));
            BigDecimal amount = decimalOrNull(textOrNull(data, "amount"));
            String currency = textOrNull(data, "currency");
            String status = textOrNull(data, "status");
            String providerTxId = textOrNull(data, "providerTransactionId");

            return Optional.of(new VerifiedUpgradePayment(
                    paymentId, bookingId, userId, amount,
                    currency != null ? currency : "VND", status, providerTxId));
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Payment verification error for reference {}: {}", paymentReference, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Payment Service unavailable during upgrade verification");
        }
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return null;
        }
        String text = value.asText();
        return text == null || text.isBlank() ? null : text.trim();
    }

    private static UUID uuidOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static BigDecimal decimalOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return new BigDecimal(value);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    public record VerifiedUpgradePayment(
            String paymentId,
            UUID bookingId,
            UUID userId,
            BigDecimal amount,
            String currency,
            String status,
            String providerTransactionId
    ) {}
}
