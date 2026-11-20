package com.aerosoa.booking;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.config.InternalServiceAuthVerifier;
import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.controller.BookingController;
import com.aerosoa.booking.controller.InternalBookingController;
import com.aerosoa.booking.controller.SeatController;
import com.aerosoa.booking.controller.TicketController;
import com.aerosoa.booking.middleware.RequestIdFilter;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.PaymentMethod;
import com.aerosoa.booking.model.repository.BookingInboxRepository;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.aerosoa.booking.service.BookingPaymentService;
import com.aerosoa.booking.service.BookingSagaOrchestrator;
import com.aerosoa.booking.service.BookingService;
import com.aerosoa.booking.service.SeatLockManager;
import com.aerosoa.booking.service.SeatService;
import com.aerosoa.booking.service.TicketService;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.lang.reflect.Field;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class Phase3FlightLifecycleTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void onFlightCreatedInitializesSeatsIdempotentlyAndRejectsEmptySeats() {
        BookingRepository bookings = mock(BookingRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        SeatRepository seats = mock(SeatRepository.class);
        SagaInstanceStateRepository sagas = mock(SagaInstanceStateRepository.class);
        BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
        BookingInboxRepository inbox = mock(BookingInboxRepository.class);
        SeatLockManager locks = mock(SeatLockManager.class);
        FlightCatalogGrpcClient flightCatalog = mock(FlightCatalogGrpcClient.class);

        BookingSagaOrchestrator orchestrator = new BookingSagaOrchestrator(
                bookings, seats, tickets, sagas, outbox, inbox, locks,
                new TicketQrCodeService("test-qr-secret"), mapper, PaymentMethod.MOMO, flightCatalog);

        UUID eventId = UUID.randomUUID();
        UUID flightId = UUID.randomUUID();
        UUID planeId = UUID.randomUUID();
        UUID nilSaga = new UUID(0L, 0L);

        ObjectNode envelope = mapper.createObjectNode();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "FlightCreated");
        envelope.put("eventVersion", 1);
        envelope.put("occurredAt", OffsetDateTime.now().toString());
        envelope.put("producer", "flight-catalog-service");
        envelope.put("sagaId", nilSaga.toString());
        envelope.put("correlationId", flightId.toString());
        envelope.put("causationId", flightId.toString());
        ObjectNode payload = envelope.putObject("payload");
        payload.put("flightId", flightId.toString());
        payload.put("flightNumber", "VN321");
        payload.put("planeId", planeId.toString());
        ArrayNode seatsArr = payload.putArray("seats");
        seatsArr.addObject().put("seatNumber", "1A").put("cabinClass", "BUSINESS");
        seatsArr.addObject().put("seatNumber", "12A").put("cabinClass", "ECONOMY");

        when(inbox.insertIfNew(eventId, nilSaga, "FlightCreated")).thenReturn(1, 0);
        when(seats.insertIfAbsent(flightId, "1A", "BUSINESS")).thenReturn(1);
        when(seats.insertIfAbsent(flightId, "12A", "ECONOMY")).thenReturn(1);

        orchestrator.onFlightCreated(envelope);
        orchestrator.onFlightCreated(envelope); // duplicate delivery

        verify(seats, times(1)).insertIfAbsent(flightId, "1A", "BUSINESS");
        verify(seats, times(1)).insertIfAbsent(flightId, "12A", "ECONOMY");

        ObjectNode invalidEnvelope = envelope.deepCopy();
        invalidEnvelope.put("eventId", UUID.randomUUID().toString());
        invalidEnvelope.withObject("/payload").putArray("seats");
        assertThatThrownBy(() -> orchestrator.onFlightCreated(invalidEnvelope))
                .isInstanceOf(IllegalArgumentException.class);
        verify(inbox, never()).insertIfNew(UUID.fromString(invalidEnvelope.get("eventId").asText()), nilSaga, "FlightCreated");
    }

    @Test
    void completedFlightStatusBlocksPendingCancellation() {
        BookingRepository bookings = mock(BookingRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        SeatRepository seats = mock(SeatRepository.class);
        SagaInstanceStateRepository sagas = mock(SagaInstanceStateRepository.class);
        BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
        BookingInboxRepository inbox = mock(BookingInboxRepository.class);
        SeatLockManager locks = mock(SeatLockManager.class);
        FlightCatalogGrpcClient flightCatalog = mock(FlightCatalogGrpcClient.class);

        BookingSagaOrchestrator orchestrator = new BookingSagaOrchestrator(
                bookings, seats, tickets, sagas, outbox, inbox, locks,
                new TicketQrCodeService("test-qr-secret"), mapper, PaymentMethod.MOMO, flightCatalog);

        UUID bookingId = UUID.randomUUID();
        UUID flightId = UUID.randomUUID();
        Booking booking = Booking.builder()
                .id(bookingId)
                .flightId(flightId)
                .status(BookingStatus.PENDING_PAYMENT)
                .build();
        when(bookings.findByIdAndDeletedAtIsNullForUpdate(bookingId)).thenReturn(Optional.of(booking));
        when(flightCatalog.verifyFlightStatus(flightId.toString())).thenReturn(
                VerifyFlightStatusResponse.newBuilder()
                        .setFlightId(flightId.toString())
                        .setStatus(FlightStatus.COMPLETED)
                        .build());

        assertThatThrownBy(() -> orchestrator.cancelBooking(bookingId, "User request"))
                .hasMessageContaining("after flight departure");
        verify(sagas, never()).findById(booking.getSagaId());
    }

    @Test
    void controllersNeverInjectRepositoriesAndPropagateRequestId() throws Exception {
        for (Class<?> ctrl : List.of(BookingController.class, SeatController.class, TicketController.class, InternalBookingController.class)) {
            for (Field field : ctrl.getDeclaredFields()) {
                assertThat(JpaRepository.class.isAssignableFrom(field.getType()))
                        .as("Controller %s must not inject repository field %s", ctrl.getSimpleName(), field.getName())
                        .isFalse();
            }
        }

        BookingService bookingService = mock(BookingService.class);
        BookingPaymentService paymentService = mock(BookingPaymentService.class);
        SeatService seatService = mock(SeatService.class);
        TicketService ticketService = mock(TicketService.class);

        UUID userId = UUID.randomUUID();
        UUID flightId = UUID.randomUUID();
        String expectedReqId = UUID.randomUUID().toString();

        when(bookingService.list(userId, null, 1, 20)).thenReturn(Page.empty());
        when(ticketService.list(userId, null, null)).thenReturn(List.of());
        when(bookingService.countConfirmedBookings(flightId)).thenReturn(0L);

        MockMvc mvc = MockMvcBuilders.standaloneSetup(
                        new BookingController(bookingService, paymentService),
                        new SeatController(seatService),
                        new TicketController(ticketService),
                        new InternalBookingController(new InternalServiceAuthVerifier("sec"), bookingService))
                .addFilters(new RequestIdFilter())
                .build();

        mvc.perform(get("/api/v1/bookings")
                        .header("X-User-Id", userId)
                        .header("X-Request-Id", expectedReqId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(expectedReqId));

        mvc.perform(get("/api/v1/tickets")
                        .header("X-User-Id", userId)
                        .header("X-Request-Id", expectedReqId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(expectedReqId));

        mvc.perform(get("/api/v1/flights/{flightId}/seats", flightId)
                        .header("X-Request-Id", expectedReqId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(expectedReqId));

        mvc.perform(get("/internal/v1/flights/{flightId}/confirmed-bookings", flightId)
                        .header("X-Internal-Service", "flight-catalog-service")
                        .header("X-Internal-Secret", "sec")
                        .header("X-Request-Id", expectedReqId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(expectedReqId));
    }

    @Test
    void flightCompletedTransitionsIssuedTicketsToUsedOnce() {
        BookingRepository bookings = mock(BookingRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        SeatRepository seats = mock(SeatRepository.class);
        SagaInstanceStateRepository sagas = mock(SagaInstanceStateRepository.class);
        BookingOutboxRepository outbox = mock(BookingOutboxRepository.class);
        BookingInboxRepository inbox = mock(BookingInboxRepository.class);
        SeatLockManager locks = mock(SeatLockManager.class);
        FlightCatalogGrpcClient flightCatalog = mock(FlightCatalogGrpcClient.class);

        BookingSagaOrchestrator orchestrator = new BookingSagaOrchestrator(
                bookings, seats, tickets, sagas, outbox, inbox, locks,
                new TicketQrCodeService("test-qr-secret"), mapper, PaymentMethod.STRIPE, flightCatalog);

        UUID eventId = UUID.randomUUID();
        UUID flightId = UUID.randomUUID();
        UUID nilSaga = new UUID(0L, 0L);

        ObjectNode envelope = mapper.createObjectNode();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "FlightCompleted");
        envelope.put("eventVersion", 1);
        envelope.put("occurredAt", OffsetDateTime.now().toString());
        envelope.put("producer", "flight-catalog-service");
        envelope.put("sagaId", nilSaga.toString());
        envelope.put("correlationId", flightId.toString());
        envelope.put("causationId", flightId.toString());
        envelope.putObject("payload").put("flightId", flightId.toString());

        when(inbox.insertIfNew(eventId, nilSaga, "FlightCompleted")).thenReturn(1, 0);
        when(tickets.markIssuedTicketsUsedByFlightId(eq(flightId), any())).thenReturn(2);

        orchestrator.onFlightCompleted(envelope);
        orchestrator.onFlightCompleted(envelope);

        verify(tickets, times(1)).markIssuedTicketsUsedByFlightId(eq(flightId), any());
    }
}
