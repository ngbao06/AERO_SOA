package com.aerosoa.booking.config;

import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.entity.Seat;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;

@Component
public class TicketQrCodeService {
    private final byte[] secret;

    public TicketQrCodeService(@Value("${booking.qr.secret}") String secret) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    public String issue(Ticket ticket, Seat seat) {
        String payload = ticket.getId() + "." + seat.getFlightId() + "." + ticket.getPnrCode();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(payload.getBytes(StandardCharsets.UTF_8))
                + "." + sign(payload);
    }

    public boolean verify(String qrCode, Ticket ticket, UUID flightId) {
        if (qrCode == null || flightId == null) {
            return false;
        }
        String expectedPayload = ticket.getId() + "." + flightId + "." + ticket.getPnrCode();
        String expected = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(expectedPayload.getBytes(StandardCharsets.UTF_8)) + "." + sign(expectedPayload);
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), qrCode.getBytes(StandardCharsets.UTF_8));
    }

    private String sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to sign ticket QR payload", exception);
        }
    }
}