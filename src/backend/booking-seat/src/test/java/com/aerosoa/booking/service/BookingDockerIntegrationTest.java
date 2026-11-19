package com.aerosoa.booking.service;

import com.aerosoa.booking.BookingSeatServiceApplication;
import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.dto.request.BookingInitiateRequest;
import com.aerosoa.booking.dto.request.PassengerRequest;
import com.aerosoa.booking.dto.response.BookingInitiateResponse;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.Money;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

/** Real Booking PostgreSQL, MongoDB, Redis and RabbitMQ; external service responses are simulated. */
@SpringBootTest(classes = BookingSeatServiceApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("integration")
@EnabledIfEnvironmentVariable(named = "BOOKING_DOCKER_TESTS", matches = "true")
class BookingDockerIntegrationTest {
    @Autowired BookingService service;
    @Autowired BookingRepository bookings;
    @Autowired SagaInstanceStateRepository sagas;
    @Autowired JdbcTemplate jdbc;
    @Autowired RabbitTemplate rabbit;
    @Autowired ObjectMapper mapper;
    @Autowired org.redisson.api.RedissonClient redis;
    @LocalServerPort int port;
    @MockBean FlightCatalogGrpcClient flight;

    @BeforeEach
    void externalServiceRoutes() {
        when(flight.verifyFlightStatus(anyString())).thenReturn(openFlight());
        RabbitAdmin admin = new RabbitAdmin(rabbit.getConnectionFactory());
        // Keep commands routable; this suite acts as Payment/Loyalty without accessing their DBs.
        admin.declareQueue(new org.springframework.amqp.core.Queue("booking.test.external", false));
        admin.declareQueue(new org.springframework.amqp.core.Queue("booking.test.dlq", false));
        admin.declareBinding(new Binding("booking.test.external", Binding.DestinationType.QUEUE,
                "aero.saga.commands", "payment.#", null));
        admin.declareBinding(new Binding("booking.test.external", Binding.DestinationType.QUEUE,
                "aero.saga.commands", "loyalty.#", null));
        admin.declareBinding(new Binding("booking.test.external", Binding.DestinationType.QUEUE,
                "aero.saga.events", "ticket.issued", null));
        admin.declareBinding(new Binding("booking.test.dlq", Binding.DestinationType.QUEUE,
                "aero.dlx", "dead-letter.booking", null));
        admin.purgeQueue("booking.test.dlq");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void completesSagaThroughBrokerAndDeduplicatesPayment(boolean voucher) throws Exception {
        var booking = service.initiate(request(seed(1), "1A", voucher), UUID.randomUUID());
        if (voucher) {
            var applied = event(booking, "VoucherApplied");
            applied.withObject("/payload").put("voucherId", UUID.randomUUID().toString())
                    .put("discountAmount", "10.00").put("finalAmount", "90.00");
            send("loyalty.voucher_applied", applied);
            await().atMost(Duration.ofSeconds(20)).untilAsserted(() ->
                    assertThat(sagas.findById(booking.getSagaId()).orElseThrow().getState()).isEqualTo("PAYMENT_PROCESSING"));
        }
        var paid = event(booking, "PaymentCompleted");
        paid.withObject("/payload").put("paymentId", UUID.randomUUID().toString())
                .put("amount", voucher ? "90.00" : "100.00").put("transactionReference", "test-bank-reference");
        send("payment.completed", paid);
        awaitStatus(booking.getBookingId(), BookingStatus.CONFIRMED);
        send("payment.completed", paid);
        await().atMost(Duration.ofSeconds(20)).untilAsserted(() -> {
            assertThat(sagas.findById(booking.getSagaId()).orElseThrow().getState()).isEqualTo("CONFIRMED");
            assertThat(count("select count(*) from tickets where booking_id = ? and status = 'ISSUED'", booking.getBookingId())).isEqualTo(1);
            assertThat(count("select count(*) from seats where flight_id = ? and status = 'SOLD'", booking.getFlightId())).isEqualTo(1);
            assertThat(count("select count(*) from booking_outbox_messages where saga_id = ? and event_type = 'TicketIssued' and status = 'PUBLISHED'", booking.getSagaId())).isEqualTo(1);
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"PaymentFailed", "PaymentExpired", "VoucherApplyFailed"})
    void failedSagaCompensatesThroughBroker(String type) throws Exception {
        var booking = service.initiate(request(seed(1), "1A", type.equals("VoucherApplyFailed")), UUID.randomUUID());
        var failed = event(booking, type);
        var payload = failed.withObject("/payload");
        payload.put("reason", "Integration test failure");
        String routing;
        BookingStatus expected;
        if (type.equals("VoucherApplyFailed")) {
            payload.put("code", "VOUCHER_NOT_FOUND");
            routing = "loyalty.voucher_apply_failed";
            expected = BookingStatus.CANCELLED;
        } else {
            payload.put("paymentId", UUID.randomUUID().toString());
            payload.put("code", type.equals("PaymentFailed") ? "PAYMENT_DECLINED" : "PAYMENT_EXPIRED");
            if (type.equals("PaymentExpired")) payload.put("expiresAt", Instant.now().toString());
            routing = type.equals("PaymentFailed") ? "payment.failed" : "payment.expired";
            expected = type.equals("PaymentFailed") ? BookingStatus.PAYMENT_FAILED : BookingStatus.EXPIRED;
        }
        send(routing, failed);
        awaitStatus(booking.getBookingId(), expected);
        awaitReleased(booking.getBookingId(), booking.getFlightId());
    }

    @Test
    void paymentFailureRestoresVoucherAndReleasesSeats() throws Exception {
        var booking = service.initiate(request(seed(1), "1A", true), UUID.randomUUID());
        UUID voucherId = UUID.randomUUID();
        var applied = event(booking, "VoucherApplied");
        applied.withObject("/payload").put("voucherId", voucherId.toString())
                .put("discountAmount", "10.00").put("finalAmount", "90.00");
        send("loyalty.voucher_applied", applied);
        await().atMost(Duration.ofSeconds(20)).untilAsserted(() ->
                assertThat(sagas.findById(booking.getSagaId()).orElseThrow().getState()).isEqualTo("PAYMENT_PROCESSING"));
        var failed = event(booking, "PaymentFailed");
        failed.withObject("/payload").put("paymentId", UUID.randomUUID().toString())
                .put("code", "PAYMENT_DECLINED").put("reason", "Test decline after voucher applied");
        send("payment.failed", failed);
        awaitStatus(booking.getBookingId(), BookingStatus.PAYMENT_FAILED);
        await().atMost(Duration.ofSeconds(20)).untilAsserted(() ->
                assertThat(count("select count(*) from booking_outbox_messages where saga_id = ? and event_type = 'RestoreVoucherCommand' and status = 'PUBLISHED'", booking.getSagaId())).isEqualTo(1));
        var restored = event(booking, "VoucherRestored");
        restored.withObject("/payload").put("voucherId", voucherId.toString()).put("status", "AVAILABLE");
        send("loyalty.voucher_restored", restored);
        awaitReleased(booking.getBookingId(), booking.getFlightId());
    }

    @Test
    void latePaymentAfterExpiryQueuesRefundWithoutIssuingTickets() throws Exception {
        var booking = service.initiate(request(seed(1), "1A", false), UUID.randomUUID());
        jdbc.update("update bookings set expires_at = now() - interval '1 second' where id = ?", booking.getBookingId());
        awaitStatus(booking.getBookingId(), BookingStatus.EXPIRED);
        awaitReleased(booking.getBookingId(), booking.getFlightId());
        var paid = event(booking, "PaymentCompleted");
        paid.withObject("/payload").put("paymentId", UUID.randomUUID().toString())
                .put("amount", "100.00").put("transactionReference", "late-payment");
        send("payment.completed", paid);
        await().atMost(Duration.ofSeconds(20)).untilAsserted(() -> {
            assertThat(sagas.findById(booking.getSagaId()).orElseThrow().getState()).isEqualTo("REFUND_PENDING");
            assertThat(count("select count(*) from booking_outbox_messages where saga_id = ? and event_type = 'RefundPaymentCommand' and status = 'PUBLISHED'", booking.getSagaId())).isEqualTo(1);
            assertThat(count("select count(*) from tickets where booking_id = ? and status = 'ISSUED'", booking.getBookingId())).isZero();
        });
    }

    @Test
    void disconnectDuringHttpRequestDoesNotLoseCommittedBookingAndExpiryReleasesSeat() throws Exception {
        UUID flightId = seed(1);
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch resume = new CountDownLatch(1);
        when(flight.verifyFlightStatus(flightId.toString())).thenAnswer(call -> {
            entered.countDown();
            if (!resume.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("client did not disconnect");
            return openFlight();
        });
        byte[] body = mapper.writeValueAsBytes(Map.of("flightId", flightId, "seatNumbers", List.of("1A"),
                "passengers", List.of(Map.of("fullName", "Integration Passenger"))));
        try (Socket client = new Socket("127.0.0.1", port)) {
            String headers = "POST /api/v1/bookings/initiate HTTP/1.1\r\nHost: localhost\r\n"
                    + "Content-Type: application/json\r\nX-User-Id: " + UUID.randomUUID()
                    + "\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n";
            client.getOutputStream().write(headers.getBytes(StandardCharsets.US_ASCII));
            client.getOutputStream().write(body);
            client.getOutputStream().flush();
            assertThat(entered.await(10, TimeUnit.SECONDS)).isTrue();
            client.setSoLinger(true, 0);
        } finally {
            resume.countDown();
        }
        await().atMost(Duration.ofSeconds(20)).untilAsserted(() ->
                assertThat(count("select count(*) from bookings where flight_id = ? and status = 'PENDING_PAYMENT'", flightId)).isEqualTo(1));
        UUID bookingId = jdbc.queryForObject("select id from bookings where flight_id = ?", UUID.class, flightId);
        // Advance only this fixture's persisted deadline; production lock TTL remains 300s.
        jdbc.update("update bookings set expires_at = now() - interval '1 second' where id = ?", bookingId);
        jdbc.update("update seats set locked_until = now() - interval '1 second' where flight_id = ?", flightId);
        awaitStatus(bookingId, BookingStatus.EXPIRED);
        awaitReleased(bookingId, flightId);
    }

    @Test
    void fiveHundredContendersForTenSeatsNeverOverbook() throws Exception {
        UUID flightId = seed(10);
        ExecutorService pool = Executors.newFixedThreadPool(500);
        CountDownLatch ready = new CountDownLatch(500);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<BookingInitiateResponse>> results = new ArrayList<>();
        long started = System.nanoTime();
        try {
            for (int i = 0; i < 500; i++) {
                String seat = (i % 10 + 1) + "A";
                results.add(pool.submit(() -> {
                    ready.countDown();
                    if (!start.await(30, TimeUnit.SECONDS)) throw new IllegalStateException("start barrier timed out");
                    try { return service.initiate(request(flightId, seat, false), UUID.randomUUID()); }
                    catch (ResponseStatusException failure) {
                        if (failure.getStatusCode().value() != 409) throw failure;
                        return null;
                    }
                }));
            }
            assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<BookingInitiateResponse> winners = new ArrayList<>();
            for (var result : results) {
                var winner = result.get(90, TimeUnit.SECONDS);
                if (winner != null) winners.add(winner);
            }
            assertThat(winners).hasSize(10);
            for (var winner : winners) {
                var paid = event(winner, "PaymentCompleted");
                paid.withObject("/payload").put("paymentId", UUID.randomUUID().toString())
                        .put("amount", "100.00").put("transactionReference", "stress-test");
                send("payment.completed", paid);
            }
            await().atMost(Duration.ofSeconds(30)).untilAsserted(() ->
                    assertThat(count("select count(*) from seats where flight_id = ? and status = 'SOLD'", flightId)).isEqualTo(10));
            assertThat(count("select count(*) from bookings where flight_id = ? and status = 'CONFIRMED'", flightId)).isEqualTo(10);
            assertThat(count("select count(*) from tickets t join seats s on s.id = t.seat_id where s.flight_id = ? and t.status = 'ISSUED'", flightId)).isEqualTo(10);
            assertThat(count("select count(*) from (select t.seat_id from tickets t join seats s on s.id = t.seat_id where s.flight_id = ? and t.status <> 'VOIDED' group by t.seat_id having count(*) > 1) duplicate_seats", flightId)).isZero();
            Files.createDirectories(Path.of("target"));
            Files.writeString(Path.of("target/booking-stress-result.json"), mapper.writeValueAsString(Map.of(
                    "at", Instant.now().toString(), "contenders", 500, "seats", 10, "confirmed", 10,
                    "conflicts", 490, "duplicateSeats", 0, "elapsedMs", (System.nanoTime() - started) / 1_000_000,
                    "scope", "Spring proxied service concurrency; real PostgreSQL Redis MongoDB RabbitMQ; simulated Flight/Payment")));
        } finally {
            start.countDown();
            pool.shutdownNow();
            assertThat(pool.awaitTermination(30, TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test
    void invalidBrokerMessageGoesToDlqAfterBoundedRetry() {
        rabbit.send("aero.saga.events", "payment.completed", new Message("{}".getBytes(StandardCharsets.UTF_8)));
        await().atMost(Duration.ofSeconds(20)).untilAsserted(() ->
                assertThat(rabbit.receive("booking.test.dlq")).isNotNull());
    }

    private UUID seed(int seats) {
        UUID flightId = UUID.randomUUID();
        for (int i = 1; i <= seats; i++) jdbc.update(
                "insert into seats(flight_id, seat_number, cabin_class) values (?, ?, 'ECONOMY')", flightId, i + "A");
        return flightId;
    }
    private BookingInitiateRequest request(UUID flightId, String seat, boolean voucher) {
        var request = new BookingInitiateRequest();
        request.setFlightId(flightId);
        request.setSeatNumbers(List.of(seat));
        var passenger = new PassengerRequest();
        passenger.setFullName("Integration Passenger");
        request.setPassengers(List.of(passenger));
        if (voucher) request.setVoucherCode("TEST10");
        return request;
    }
    private VerifyFlightStatusResponse openFlight() {
        return VerifyFlightStatusResponse.newBuilder().setStatus(FlightStatus.SCHEDULED)
                .setBasePriceEconomy(Money.newBuilder().setAmount("100.00").setCurrency("VND")).build();
    }
    private ObjectNode event(BookingInitiateResponse booking, String type) {
        ObjectNode event = mapper.createObjectNode();
        event.put("eventId", UUID.randomUUID().toString()).put("eventType", type).put("eventVersion", 1)
                .put("occurredAt", Instant.now().toString()).put("producer", type.startsWith("Voucher") ? "loyalty-voucher-service" : "payment-service")
                .put("sagaId", booking.getSagaId().toString()).put("correlationId", booking.getSagaId().toString())
                .put("causationId", UUID.randomUUID().toString());
        event.putObject("payload").put("bookingId", booking.getBookingId().toString());
        return event;
    }
    private void send(String routing, ObjectNode event) throws Exception {
        MessageProperties properties = new MessageProperties();
        properties.setContentType("application/json");
        rabbit.send("aero.saga.events", routing, new Message(mapper.writeValueAsBytes(event), properties));
    }
    private long count(String sql, UUID id) { return jdbc.queryForObject(sql, Long.class, id); }
    private void awaitStatus(UUID id, BookingStatus status) {
        await().atMost(Duration.ofSeconds(30)).untilAsserted(() ->
                assertThat(bookings.findById(id).orElseThrow().getStatus()).isEqualTo(status));
    }
    private void awaitReleased(UUID bookingId, UUID flightId) {
        await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> {
            assertThat(count("select count(*) from seats where flight_id = ? and status = 'AVAILABLE'", flightId)).isEqualTo(1);
            assertThat(count("select count(*) from tickets where booking_id = ? and status = 'VOIDED'", bookingId)).isEqualTo(1);
            UUID sagaId = bookings.findById(bookingId).orElseThrow().getSagaId();
            assertThat(sagas.findById(sagaId).orElseThrow().getCompensationState()).isEqualTo("COMPLETED");
            assertThat(redis.getBucket("lock:seat:" + flightId + ":1A").isExists()).isFalse();
        });
    }
}
