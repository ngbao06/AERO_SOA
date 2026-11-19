package com.aerosoa.booking.controller;

import com.aerosoa.booking.service.BookingService;
import com.aerosoa.booking.service.BookingPaymentService;
import com.aerosoa.booking.model.enums.BookingStatus;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.util.UUID;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class BookingListControllerTest {
    @Test
    void adminCanFilterAcrossUsersButPassengerCannotOverrideIdentity() throws Exception {
        BookingService service = mock(BookingService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new BookingController(service, mock(BookingPaymentService.class))).build();
        UUID user = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        when(service.list(null, BookingStatus.CONFIRMED, 1, 20)).thenReturn(Page.empty());
        when(service.list(user, BookingStatus.CONFIRMED, 1, 20)).thenReturn(Page.empty());
        // These are trusted gateway headers, not client-controlled JWT claims.
        mvc.perform(get("/api/v1/bookings").header("X-User-Id", user).header("X-User-Roles", "ADMIN")
                .param("status", "CONFIRMED"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items").isArray());
        verify(service).list(null, BookingStatus.CONFIRMED, 1, 20);
        mvc.perform(get("/api/v1/bookings").header("X-User-Id", user).header("X-User-Roles", "PASSENGER")
                .param("userId", other.toString()).param("status", "CONFIRMED"))
                .andExpect(status().isOk());
        verify(service).list(user, BookingStatus.CONFIRMED, 1, 20);
        mvc.perform(get("/api/v1/bookings").header("X-User-Id", user).param("pageSize", "101"))
                .andExpect(status().isBadRequest());
        verifyNoMoreInteractions(service);
    }

    @Test
    void gateAgentCannotFilterAcrossUsersAfterRoleRemoval() throws Exception {
        BookingService service = mock(BookingService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new BookingController(service, mock(BookingPaymentService.class))).build();
        UUID caller = UUID.randomUUID();
        UUID targetUser = UUID.randomUUID();
        when(service.list(caller, BookingStatus.CONFIRMED, 1, 20)).thenReturn(Page.empty());

        mvc.perform(get("/api/v1/bookings").header("X-User-Id", caller).header("X-User-Roles", "PASSENGER")
                .param("userId", targetUser.toString()).param("status", "CONFIRMED"))
                .andExpect(status().isOk());

        verify(service).list(caller, BookingStatus.CONFIRMED, 1, 20);
        verifyNoMoreInteractions(service);
    }
}
