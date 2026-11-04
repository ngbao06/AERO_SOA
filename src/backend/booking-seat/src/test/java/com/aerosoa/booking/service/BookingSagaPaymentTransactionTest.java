package com.aerosoa.booking.service;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.config.TicketQrCodeService;
import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.entity.SagaInstanceState;
import com.aerosoa.booking.model.entity.Seat;
import com.aerosoa.booking.model.entity.Ticket;
import com.aerosoa.booking.model.enums.BookingStatus;
import com.aerosoa.booking.model.enums.CabinClass;
import com.aerosoa.booking.model.enums.SeatStatus;
import com.aerosoa.booking.model.enums.TicketStatus;
import com.aerosoa.booking.model.repository.BookingInboxRepository;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.aop.support.AopUtils;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.data.jpa.JpaRepositoriesAutoConfiguration;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration;
import org.springframework.boot.test.context.assertj.AssertableApplicationContext;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Opt in only against a disposable database named booking_saga_test.
 * Recreates its public schema from infrastructure init SQL; never point this test at the application database.
 */
@EnabledIfEnvironmentVariable(named = "BOOKING_SAGA_TEST_JDBC_URL", matches = ".+")
class BookingSagaPaymentTransactionTest {
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"PaymentFailed", "VoucherApplyFailed", "ExpireBooking"})
    @EnabledIfEnvironmentVariable(named = "BOOKING_SAGA_TEST_REDIS_URL", matches = ".+")
    void compensationReleasesRealPostgresSeatAndRedisLock(String trigger) {
        org.redisson.config.Config config = new org.redisson.config.Config();
        config.useSingleServer().setAddress(requiredEnvironment("BOOKING_SAGA_TEST_REDIS_URL"));
        org.redisson.api.RedissonClient redis = org.redisson.Redisson.create(config);
        SeatLockManager realLocks = new SeatLockManager(redis, 300);
        try {
            contextRunner().run(context -> {
                assertThat(context).hasNotFailed();
                Fixture fixture = seed(context);
                BookingSagaOrchestrator orchestrator = context.getBean(BookingSagaOrchestrator.class);
                SeatLockManager.LockHandle acquired = realLocks.tryAcquire(fixture.booking().getFlightId(), List.of("1A"));
                assertThat(acquired).isNotNull();
                SeatLockManager.LockHandle nextOwner = null;
                try {
                    JdbcTemplate jdbc = new JdbcTemplate(context.getBean(DataSource.class));
                    jdbc.update("update seats set lock_token = ? where id = ?", acquired.ownerToken(), fixture.seat().getId());
                    fixture.saga().setSeatLockOwner(acquired.ownerToken());
                    SeatLockManager mockLocks = context.getBean(SeatLockManager.class);
                    when(mockLocks.handle(fixture.booking().getFlightId(), List.of("1A"), acquired.ownerToken()))
                            .thenReturn(acquired);
                    org.mockito.Mockito.doAnswer(invocation -> {
                        realLocks.release(invocation.getArgument(0));
                        return null;
                    }).when(mockLocks).release(any());
                    when(context.getBean(FlightCatalogGrpcClient.class).verifyFlightStatus(fixture.booking().getFlightId().toString()))
                            .thenReturn(com.aerosoa.flight.v1.VerifyFlightStatusResponse.newBuilder()
                                    .setStatus(com.aerosoa.flight.v1.FlightStatus.SCHEDULED).build());
                    ObjectNode failure = fixture.event().deepCopy();
                    failure.put("eventType", trigger);
                    ObjectNode payload = failure.withObject("/payload");
                    payload.remove(List.of("amount", "transactionReference"));
                    BookingStatus expected;
                    if (trigger.equals("PaymentFailed")) {
                        payload.put("code", "PAYMENT_DECLINED").put("reason", "Integration test decline");
                        orchestrator.onPaymentFailed(failure);
                        expected = BookingStatus.PAYMENT_FAILED;
                    } else if (trigger.equals("VoucherApplyFailed")) {
                        fixture.saga().setState("SEATS_LOCKED");
                        payload.remove("paymentId");
                        payload.put("code", "VOUCHER_NOT_FOUND").put("reason", "Integration test voucher");
                        orchestrator.onVoucherApplyFailed(failure);
                        expected = BookingStatus.CANCELLED;
                    } else {
                        jdbc.update("update bookings set created_at = now() - interval '6 minutes', "
                                + "expires_at = now() - interval '1 minute' where id = ?", fixture.booking().getId());
                        new BookingExpiryScheduler(context.getBean(BookingRepository.class), orchestrator, 100).expireBookings();
                        expected = BookingStatus.EXPIRED;
                    }
                    assertThat(fixture.saga().getState()).isEqualTo("COMPENSATING");
                    var messages = context.getBean(BookingOutboxRepository.class).findAll();
                    assertThat(messages).hasSize(1);
                    assertThat(messages.get(0).getEventType()).isEqualTo("ReleaseSeatLocksCommand");
                    var command = new ObjectMapper().readTree(messages.get(0).getPayload());
                    orchestrator.releaseSeatLocks(command);
                    assertDatabaseState(context, fixture, expected, SeatStatus.AVAILABLE, TicketStatus.VOIDED);
                    assertThat(redis.getBucket(acquired.keys().get(0).toString()).isExists()).isFalse();
                    assertThat(fixture.saga().getCompensationState()).isEqualTo("COMPLETED");

                    nextOwner = realLocks.tryAcquire(fixture.booking().getFlightId(), List.of("1A"));
                    assertThat(nextOwner).as("Another booking can acquire the released seat").isNotNull();
                    orchestrator.releaseSeatLocks(command);
                    assertThat(redis.<String>getBucket(acquired.keys().get(0).toString(),
                            org.redisson.client.codec.StringCodec.INSTANCE).get()).isEqualTo(nextOwner.ownerToken().toString());
                    org.slf4j.LoggerFactory.getLogger(getClass()).info(
                            "REAL PostgreSQL/Redis PASS trigger={} booking={} seat=AVAILABLE ticket=VOIDED lockReacquired=true replayPreservesNewOwner=true",
                            trigger, expected);
                } finally {
                    realLocks.release(nextOwner);
                    realLocks.release(acquired);
                }
            });
        } finally {
            redis.shutdown();
        }
    }

    @Test
    void paymentCommitsTicketsSeatsBookingInboxAndOutboxAndDeduplicatesRedelivery() {
        contextRunner().run(context -> {
            assertThat(context).hasNotFailed();
            Fixture fixture = seed(context);
            BookingSagaOrchestrator orchestrator = context.getBean(BookingSagaOrchestrator.class);
            assertThat(AopUtils.isAopProxy(orchestrator)).isTrue();
            when(context.getBean(TicketQrCodeService.class).issue(any(Ticket.class), any(Seat.class)))
                    .thenReturn("test-signed-ticket-qr");

            orchestrator.onPaymentCompleted(fixture.event());

            assertDatabaseState(context, fixture, BookingStatus.CONFIRMED, SeatStatus.SOLD, TicketStatus.ISSUED);
            assertThat(context.getBean(BookingInboxRepository.class).count()).isEqualTo(1);
            BookingOutboxRepository outbox = context.getBean(BookingOutboxRepository.class);
            assertThat(outbox.count()).isEqualTo(1);
            assertThat(outbox.findAll().get(0).getEventType()).isEqualTo("TicketIssued");
            assertThat(fixture.saga().getState()).isEqualTo("CONFIRMED");
            int historySize = fixture.saga().getStepHistory().size();

            orchestrator.onPaymentCompleted(fixture.event());

            assertDatabaseState(context, fixture, BookingStatus.CONFIRMED, SeatStatus.SOLD, TicketStatus.ISSUED);
            assertThat(context.getBean(BookingInboxRepository.class).count()).isEqualTo(1);
            assertThat(outbox.count()).isEqualTo(1);
            assertThat(context.getBean(TicketRepository.class).count()).isEqualTo(1);
            assertThat(fixture.saga().getStepHistory()).hasSize(historySize);
        });
    }

    @Test
    void issuanceFailureRollsBackFlushedPostgresChangesAndDoesNotConfirmMongo() {
        contextRunner().run(context -> {
            assertThat(context).hasNotFailed();
            Fixture fixture = seed(context);
            JdbcTemplate jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            when(context.getBean(TicketQrCodeService.class).issue(any(Ticket.class), any(Seat.class)))
                    .thenAnswer(invocation -> {
                        // Flush inside the real transaction, proving SQL was written before rollback.
                        context.getBean(TicketRepository.class).flush();
                        assertThat(jdbc.queryForObject("select status::text from tickets where id = ?",
                                String.class, fixture.ticket().getId())).isEqualTo("ISSUED");
                        assertThat(jdbc.queryForObject("select status::text from seats where id = ?",
                                String.class, fixture.seat().getId())).isEqualTo("SOLD");
                        assertThat(jdbc.queryForObject("select count(*) from booking_inbox_messages",
                                Long.class)).isEqualTo(1L);
                        throw new IllegalStateException("QR signing failed");
                    });

            assertThatThrownBy(() -> context.getBean(BookingSagaOrchestrator.class)
                    .onPaymentCompleted(fixture.event()))
                    .isInstanceOf(IllegalStateException.class).hasMessage("QR signing failed");

            assertDatabaseState(context, fixture, BookingStatus.PENDING_PAYMENT, SeatStatus.LOCKED, TicketStatus.LOCKED);
            assertThat(context.getBean(BookingInboxRepository.class).count()).isZero();
            assertThat(context.getBean(BookingOutboxRepository.class).count()).isZero();
            assertThat(fixture.saga().getState()).isEqualTo("PAYMENT_PROCESSING");
            verify(context.getBean(SagaInstanceStateRepository.class), never()).save(any(SagaInstanceState.class));
            verify(context.getBean(SeatLockManager.class), never()).release(any());
        });
    }

    private ApplicationContextRunner contextRunner() {
        String url = requiredEnvironment("BOOKING_SAGA_TEST_JDBC_URL");
        assertThat(url).as("Only the dedicated disposable booking_saga_test database is allowed")
                .matches("^jdbc:postgresql://[^/]+/booking_saga_test(?:\\?.*)?$");
        initializeInfrastructureSchema(url);
        return new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class,
                        HibernateJpaAutoConfiguration.class, JpaRepositoriesAutoConfiguration.class))
                .withUserConfiguration(TestConfiguration.class)
                .withPropertyValues(
                        "spring.datasource.url=" + url,
                        "spring.datasource.username=" + requiredEnvironment("BOOKING_SAGA_TEST_DB_USER"),
                        "spring.datasource.password=" + requiredEnvironment("BOOKING_SAGA_TEST_DB_PASSWORD"),
                        "spring.datasource.driver-class-name=org.postgresql.Driver",
                        "spring.jpa.hibernate.ddl-auto=validate",
                        "spring.jpa.properties.hibernate.hbm2ddl.halt_on_error=true",
                        "spring.jpa.open-in-view=false",
                        "booking.saga.payment-method=BANK_TRANSFER");
    }

    private void initializeInfrastructureSchema(String url) {
        try (var connection = DriverManager.getConnection(url,
                requiredEnvironment("BOOKING_SAGA_TEST_DB_USER"),
                requiredEnvironment("BOOKING_SAGA_TEST_DB_PASSWORD"));
             var statement = connection.createStatement()) {
            try (var result = statement.executeQuery("select current_database()")) {
                assertThat(result.next()).isTrue();
                assertThat(result.getString(1)).isEqualTo("booking_saga_test");
            }
            String sql = Files.readString(Path.of("../../../infrastructure/init-db/02_booking_db.sql"))
                    .replace("\\c booking_db;", "");
            statement.execute("DROP SCHEMA public CASCADE");
            statement.execute("CREATE SCHEMA public");
            ScriptUtils.executeSqlScript(connection,
                    new ByteArrayResource(sql.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Could not initialize disposable Booking database from infra", ex);
        }
    }

    @Test
    void expiryQueriesUseDatabaseEnumAndOnlyTransitionPendingBookingsOnce() {
        contextRunner().run(context -> {
            assertThat(context).hasNotFailed();
            Fixture fixture = seed(context);
            BookingRepository bookings = context.getBean(BookingRepository.class);
            OffsetDateTime cutoff = OffsetDateTime.now();
            JdbcTemplate jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            jdbc.update("update bookings set expires_at = ? where id = ?", cutoff.minusSeconds(1), fixture.booking().getId());
            assertThat(bookings.findExpiredPendingIds(cutoff, PageRequest.of(0, 10)))
                    .containsExactly(fixture.booking().getId());
            TransactionTemplate transaction = new TransactionTemplate(context.getBean(PlatformTransactionManager.class));
            assertThat(transaction.<Integer>execute(status -> bookings.expirePending(fixture.booking().getId(), cutoff)))
                    .isEqualTo(1);
            assertThat(transaction.<Integer>execute(status -> bookings.expirePending(fixture.booking().getId(), cutoff)))
                    .isZero();
            assertThat(bookings.findById(fixture.booking().getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.EXPIRED);
            assertThat(bookings.findExpiredPendingIds(cutoff, PageRequest.of(0, 10))).isEmpty();
        });
    }

    @Test
    void pendingTransitionBindsDatabaseEnumWithoutChangingTerminalBooking() {
        contextRunner().run(context -> {
            assertThat(context).hasNotFailed();
            Fixture fixture = seed(context);
            BookingRepository bookings = context.getBean(BookingRepository.class);
            TransactionTemplate transaction = new TransactionTemplate(context.getBean(PlatformTransactionManager.class));
            assertThat(transaction.<Integer>execute(status -> bookings.transitionPending(fixture.booking().getId(),
                    BookingStatus.PAYMENT_FAILED, OffsetDateTime.now()))).isEqualTo(1);
            assertThat(transaction.<Integer>execute(status -> bookings.transitionPending(fixture.booking().getId(),
                    BookingStatus.CANCELLED, OffsetDateTime.now()))).isZero();
            assertThat(bookings.findById(fixture.booking().getId()).orElseThrow().getStatus())
                    .isEqualTo(BookingStatus.PAYMENT_FAILED);
        });
    }

    private String requiredEnvironment(String name) {
        String value = System.getenv(name);
        assertThat(value).as("Required integration-test environment variable %s", name).isNotBlank();
        return value;
    }

    private Fixture seed(AssertableApplicationContext context) {
        OffsetDateTime now = OffsetDateTime.now();
        UUID sagaId = UUID.randomUUID();
        UUID lockOwner = UUID.randomUUID();
        TransactionTemplate transaction = new TransactionTemplate(context.getBean(PlatformTransactionManager.class));
        Fixture fixture = transaction.execute(status -> {
            Booking booking = context.getBean(BookingRepository.class).saveAndFlush(Booking.builder()
                    .sagaId(sagaId).userId(UUID.randomUUID()).flightId(UUID.randomUUID())
                    .status(BookingStatus.PENDING_PAYMENT).subtotalAmount(new BigDecimal("100.00"))
                    .discountAmount(BigDecimal.ZERO).totalAmount(new BigDecimal("100.00"))
                    .expiresAt(now.plusMinutes(5)).build());
            Seat seat = context.getBean(SeatRepository.class).saveAndFlush(Seat.builder()
                    .flightId(booking.getFlightId()).seatNumber("1A").cabinClass(CabinClass.ECONOMY)
                    .status(SeatStatus.LOCKED).lockToken(lockOwner).lockedUntil(booking.getExpiresAt())
                    .createdAt(now).updatedAt(now).build());
            Ticket ticket = context.getBean(TicketRepository.class).saveAndFlush(Ticket.builder()
                    .bookingId(booking.getId()).seatId(seat.getId()).pnrCode("DEMO01")
                    .status(TicketStatus.LOCKED).cabinClass(CabinClass.ECONOMY)
                    .passengerFullName("Demo Passenger").build());
            SagaInstanceState saga = SagaInstanceState.builder()
                    .sagaId(sagaId).bookingId(booking.getId()).userId(booking.getUserId())
                    .flightId(booking.getFlightId()).seatLockOwner(lockOwner).state("PAYMENT_PROCESSING")
                    .paymentMethod("BANK_TRANSFER").amountSnapshot(booking.getTotalAmount())
                    .completedSteps(new ArrayList<>(List.of("SEATS_LOCKED"))).build();
            ObjectNode event = new ObjectMapper().createObjectNode()
                    .put("eventId", UUID.randomUUID().toString()).put("eventType", "PaymentCompleted")
                    .put("eventVersion", 1).put("occurredAt", now.toInstant().toString())
                    .put("producer", "payment-service").put("sagaId", sagaId.toString())
                    .put("correlationId", sagaId.toString()).put("causationId", UUID.randomUUID().toString());
            event.putObject("payload").put("bookingId", booking.getId().toString())
                    .put("paymentId", UUID.randomUUID().toString()).put("amount", "100.00")
                    .put("transactionReference", "integration-test-reference");
            return new Fixture(booking, seat, ticket, saga, event);
        });
        assertThat(fixture).isNotNull();
        SagaInstanceStateRepository sagas = context.getBean(SagaInstanceStateRepository.class);
        when(sagas.findById(sagaId)).thenReturn(Optional.of(fixture.saga()));
        when(sagas.save(any(SagaInstanceState.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(context.getBean(SeatLockManager.class).handle(fixture.booking().getFlightId(), List.of("1A"), lockOwner))
                .thenReturn(new SeatLockManager.LockHandle(lockOwner, List.of("test-seat-lock")));
        return fixture;
    }

    private void assertDatabaseState(AssertableApplicationContext context, Fixture fixture,
                                     BookingStatus bookingStatus, SeatStatus seatStatus, TicketStatus ticketStatus) {
        Booking booking = context.getBean(BookingRepository.class).findById(fixture.booking().getId()).orElseThrow();
        Seat seat = context.getBean(SeatRepository.class).findById(fixture.seat().getId()).orElseThrow();
        Ticket ticket = context.getBean(TicketRepository.class).findById(fixture.ticket().getId()).orElseThrow();
        assertThat(booking.getStatus()).isEqualTo(bookingStatus);
        assertThat(seat.getStatus()).isEqualTo(seatStatus);
        assertThat(ticket.getStatus()).isEqualTo(ticketStatus);
        if (seatStatus != SeatStatus.LOCKED) {
            if (ticketStatus == TicketStatus.ISSUED) assertThat(ticket.getIssuedAt()).isNotNull();
            else assertThat(ticket.getIssuedAt()).isNull();
            assertThat(seat.getLockToken()).isNull();
            assertThat(seat.getLockedUntil()).isNull();
        } else {
            assertThat(ticket.getIssuedAt()).isNull();
            assertThat(seat.getLockToken()).isEqualTo(fixture.saga().getSeatLockOwner());
            assertThat(seat.getLockedUntil()).isNotNull();
        }
    }

    private record Fixture(Booking booking, Seat seat, Ticket ticket, SagaInstanceState saga, ObjectNode event) {
    }

    @Configuration(proxyBeanMethods = false)
    @EnableTransactionManagement
    @EntityScan(basePackageClasses = Booking.class)
    @EnableJpaRepositories(basePackageClasses = BookingRepository.class,
            excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
                    classes = SagaInstanceStateRepository.class))
    @Import(BookingSagaOrchestrator.class)
    static class TestConfiguration {
        @Bean
        SagaInstanceStateRepository sagaRepository() {
            return mock(SagaInstanceStateRepository.class);
        }

        @Bean
        SeatLockManager seatLockManager() {
            return mock(SeatLockManager.class);
        }

        @Bean
        TicketQrCodeService ticketQrCodeService() {
            return mock(TicketQrCodeService.class);
        }

        @Bean
        FlightCatalogGrpcClient flightCatalogGrpcClient() {
            return mock(FlightCatalogGrpcClient.class);
        }

        @Bean
        ObjectMapper objectMapper() {
            return new ObjectMapper();
        }
    }
}
