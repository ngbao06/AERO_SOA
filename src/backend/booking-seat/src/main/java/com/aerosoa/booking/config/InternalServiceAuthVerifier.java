package com.aerosoa.booking.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
public class InternalServiceAuthVerifier {
    private final String expectedSecret;

    public InternalServiceAuthVerifier(
            @Value("${booking.internal.secret:${INTERNAL_SERVICE_SECRET:local-internal-service-secret}}")
            String expectedSecret) {
        this.expectedSecret = expectedSecret != null ? expectedSecret.trim() : "";
    }

    public String verify(String serviceName, String providedSecret) {
        if (expectedSecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Internal service authentication is not configured");
        }
        if (serviceName == null || serviceName.isBlank() || providedSecret == null || providedSecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Missing internal service credentials");
        }
        byte[] expectedBytes = expectedSecret.getBytes(StandardCharsets.UTF_8);
        byte[] providedBytes = providedSecret.trim().getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expectedBytes, providedBytes)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Invalid internal service credentials");
        }
        return serviceName.trim();
    }
}
