package com.aerosoa.booking.service;

import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.controller.TicketController;
import com.aerosoa.booking.dto.response.PnrTicketResponse;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TicketServiceTest {
    private final TicketRepository ticketRepository = mock(TicketRepository.class);
    private final SeatRepository seatRepository = mock(SeatRepository.class);
    private final BookingRepository bookingRepository = mock(BookingRepository.class);
    private final TicketQrCodeService qrCodeService = mock(TicketQrCodeService.class);

    @Test
    void ticketControllerSupportsOwnerOrAdminPnrLookupAndRemovesLegacyGateEndpoints() throws Exception {
        TicketService service = mock(TicketService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new TicketController(service))
                .addFilters(new RequestIdFilter())
                .build();
        UUID ticketId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID flightId = UUID.randomUUID();

        mvc.perform(post("/api/v1/tickets/verify")
                .header("X-User-Roles", "ADMIN")
                .content("{\"pnrCode\":\"PNR1\",\"qrCode\":\"QR\",\"flightId\":\"" + flightId + "\"}"))
                .andExpect(status().is4xxClientError());

        mvc.perform(post("/api/v1/tickets/{id}/use", ticketId)
                .header("X-User-Roles", "ADMIN"))
                .andExpect(status().isNotFound());

        mvc.perform(post("/api/v1/tickets/{id}/upgrade", ticketId)
                .header("X-User-Roles", "ADMIN"))
                .andExpect(status().isNotFound());

        String expectedRequestId = UUID.randomUUID().toString();
        when(service.getByPnr("PNR1", userId, false)).thenReturn(
                PnrTicketResponse.builder().ticketId(ticketId).pnrCode("PNR1").build());
        mvc.perform(get("/api/v1/tickets/pnr/PNR1")
                .header("X-User-Id", userId)
                .header("X-User-Roles", "PASSENGER")
                .header("X-Request-Id", expectedRequestId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(expectedRequestId));
    }

    @Test
    void verifyOwnerOnGetByPnrRejectsNonOwnerNonAdmin() {
        TicketService service = new TicketService(
                ticketRepository, seatRepository, bookingRepository, qrCodeService);
        UUID ownerId = UUID.randomUUID();
        UUID strangerId = UUID.randomUUID();
        Booking booking = Booking.builder().id(UUID.randomUUID()).userId(ownerId).build();
        Ticket ticket = Ticket.builder().id(UUID.randomUUID()).bookingId(booking.getId())
                .seatId(UUID.randomUUID()).pnrCode("PNR888").status(TicketStatus.ISSUED).cabinClass(CabinClass.ECONOMY).build();
        when(ticketRepository.findByPnrCodeAndDeletedAtIsNull("PNR888")).thenReturn(Optional.of(ticket));
        when(bookingRepository.findByIdAndDeletedAtIsNull(booking.getId())).thenReturn(Optional.of(booking));

        assertThatThrownBy(() -> service.getByPnr("PNR888", strangerId, false))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Ticket not found");
    }
}
