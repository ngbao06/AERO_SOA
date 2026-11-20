package com.aerosoa.booking;

import com.aerosoa.booking.dto.response.BookingInitiateResponse;
import com.aerosoa.booking.dto.response.BookingResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class BookingMoneyContractTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void bookingAmountsUseExactTwoDecimalStrings() throws Exception {
        var booking = BookingResponse.builder()
                .subtotalAmount(new BigDecimal("1200000.00"))
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("1200000.00"))
                .build();
        var data = mapper.readTree(mapper.writeValueAsString(booking));

        assertEquals("1200000.00", data.get("subtotalAmount").textValue());
        assertEquals("0.00", data.get("discountAmount").textValue());
        assertEquals("1200000.00", data.get("totalAmount").textValue());
    }

    @Test
    void initiatedBookingUsesSameMoneyWireFormat() throws Exception {
        var booking = BookingInitiateResponse.builder()
                .subtotalAmount(new BigDecimal("125.50"))
                .discountAmount(new BigDecimal("25.50"))
                .totalAmount(new BigDecimal("100.00"))
                .build();
        var data = mapper.readTree(mapper.writeValueAsString(booking));

        assertEquals("125.50", data.get("subtotalAmount").textValue());
        assertEquals("25.50", data.get("discountAmount").textValue());
        assertEquals("100.00", data.get("totalAmount").textValue());
    }

    @Test
    void serializerNeverSilentlyRounds() {
        var booking = BookingResponse.builder().totalAmount(new BigDecimal("100.001")).build();
        assertThrows(Exception.class, () -> mapper.writeValueAsString(booking));
    }
}
