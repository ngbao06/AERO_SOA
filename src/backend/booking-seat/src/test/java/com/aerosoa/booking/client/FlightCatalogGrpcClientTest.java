package com.aerosoa.booking.client;

import com.aerosoa.flight.v1.FlightCatalogServiceGrpc;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.Money;
import com.aerosoa.flight.v1.VerifyFlightStatusRequest;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import io.grpc.ManagedChannel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.MockedStatic;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.util.concurrent.TimeUnit;

/**
 * Unit tests for {@link FlightCatalogGrpcClient}.
 *
 * <p>The gRPC blocking stub is mocked via Mockito so no real network call is made.
 * Circuit breaker annotations are NOT active in plain unit tests (no Spring context),
 * so fallback behaviour is tested directly by calling the fallback method.
 */
@ExtendWith(MockitoExtension.class)
class FlightCatalogGrpcClientTest {

    @Mock
    private ManagedChannel channel;

    @Mock
    private FlightCatalogServiceGrpc.FlightCatalogServiceBlockingStub stub;

    private FlightCatalogGrpcClient client;

    @BeforeEach
    void setUp() {
        // We cannot mock the static factory method newBlockingStub normally,
        // so we inject a pre-built stub via a test subclass constructor.
        client = new FlightCatalogGrpcClient(channel) {
            // Override stub field via constructor delegation — using a test helper.
        };
        // Replace internal stub via reflection for unit-level isolation.
        try {
            var field = FlightCatalogGrpcClient.class.getDeclaredField("stub");
            field.setAccessible(true);
            field.set(client, stub);
        } catch (Exception e) {
            throw new RuntimeException("Failed to inject mock stub", e);
        }
        lenient().when(stub.withDeadlineAfter(3, TimeUnit.SECONDS)).thenReturn(stub);
    }

    @Test
    @DisplayName("verifyFlightStatus returns response when gRPC call succeeds")
    void verifyFlightStatus_success() {
        // given
        VerifyFlightStatusResponse expected = VerifyFlightStatusResponse.newBuilder()
                .setFlightId("flight-123")
                .setStatus(FlightStatus.SCHEDULED)
                .setBasePriceEconomy(Money.newBuilder().setAmount("1200000.00").setCurrency("VND").build())
                .build();
        when(stub.verifyFlightStatus(any(VerifyFlightStatusRequest.class))).thenReturn(expected);

        // when
        VerifyFlightStatusResponse actual = client.verifyFlightStatus("flight-123");

        // then
        assertThat(actual.getStatus()).isEqualTo(FlightStatus.SCHEDULED);
        assertThat(actual.getBasePriceEconomy().getAmount()).isEqualTo("1200000.00");
    }

    @Test
    @DisplayName("verifyFlightStatus propagates StatusRuntimeException when gRPC call fails")
    void verifyFlightStatus_grpcError_propagatesException() {
        // given
        StatusRuntimeException grpcError = Status.UNAVAILABLE.withDescription("connection refused").asRuntimeException();
        when(stub.verifyFlightStatus(any(VerifyFlightStatusRequest.class))).thenThrow(grpcError);

        // when / then
        assertThatThrownBy(() -> client.verifyFlightStatus("flight-123"))
                .isInstanceOf(StatusRuntimeException.class)
                .hasMessageContaining("connection refused");
    }

    @Test
    @DisplayName("verifyFlightStatusFallback throws 503 SERVICE_UNAVAILABLE")
    void fallback_throws503() {
        // given
        Throwable cause = new RuntimeException("circuit open");

        // when / then
        assertThatThrownBy(() -> client.verifyFlightStatusFallback("flight-123", cause))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(rse.getReason()).containsIgnoringCase("temporarily unavailable");
                });
    }

    @Test
    @DisplayName("isScheduled returns true when flight status is SCHEDULED")
    void isScheduled_scheduled_returnsTrue() {
        // given
        VerifyFlightStatusResponse response = VerifyFlightStatusResponse.newBuilder()
                .setFlightId("flight-123")
                .setStatus(FlightStatus.SCHEDULED)
                .build();
        when(stub.verifyFlightStatus(any())).thenReturn(response);

        // when / then
        assertThat(client.isScheduled("flight-123")).isTrue();
    }

    @Test
    @DisplayName("isScheduled returns false when flight status is CANCELLED")
    void isScheduled_cancelled_returnsFalse() {
        // given
        VerifyFlightStatusResponse response = VerifyFlightStatusResponse.newBuilder()
                .setFlightId("flight-123")
                .setStatus(FlightStatus.CANCELLED)
                .build();
        when(stub.verifyFlightStatus(any())).thenReturn(response);

        // when / then
        assertThat(client.isScheduled("flight-123")).isFalse();
    }
}
