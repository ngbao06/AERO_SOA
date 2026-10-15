package com.aerosoa.booking.client;

import com.aerosoa.flight.v1.FlightCatalogServiceGrpc;
import com.aerosoa.flight.v1.FlightStatus;
import com.aerosoa.flight.v1.VerifyFlightStatusRequest;
import com.aerosoa.flight.v1.VerifyFlightStatusResponse;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.grpc.ManagedChannel;
import io.grpc.StatusRuntimeException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.concurrent.TimeUnit;

/**
 * gRPC client for the Flight Catalog Service.
 *
 * <p>Wraps the generated blocking stub and adds:
 * <ul>
 *   <li>Resilience4j Circuit Breaker ("flightCatalogGrpc") — trips after 50% failures
 *       over a 10-call sliding window; waits 30s before allowing half-open probes.</li>
 *   <li>Response-time logging for SLA monitoring.</li>
 *   <li>Strict fallback: when the circuit is OPEN or the call fails definitively,
 *       a 503 SERVICE_UNAVAILABLE is thrown so the booking is rejected cleanly.</li>
 * </ul>
 */
@Component
public class FlightCatalogGrpcClient {

    private static final Logger log = LoggerFactory.getLogger(FlightCatalogGrpcClient.class);
    private static final long DEADLINE_SECONDS = 3;

    private final FlightCatalogServiceGrpc.FlightCatalogServiceBlockingStub stub;

    public FlightCatalogGrpcClient(ManagedChannel flightCatalogChannel) {
        this.stub = FlightCatalogServiceGrpc.newBlockingStub(flightCatalogChannel);
    }

    /**
     * Calls {@code VerifyFlightStatus} on the Flight Catalog Service.
     *
     * @param flightId UUID string of the flight to check
     * @return {@link VerifyFlightStatusResponse} from the flight service
     * @throws ResponseStatusException 422 if flight is not SCHEDULED,
     *                                 503 if circuit breaker open or flight service is down
     */
    @CircuitBreaker(name = "flightCatalogGrpc", fallbackMethod = "verifyFlightStatusFallback")
    public VerifyFlightStatusResponse verifyFlightStatus(String flightId) {
        long start = System.currentTimeMillis();
        try {
            VerifyFlightStatusRequest request = VerifyFlightStatusRequest.newBuilder()
                    .setFlightId(flightId)
                    .build();
            VerifyFlightStatusResponse response = stub
                    .withDeadlineAfter(DEADLINE_SECONDS, TimeUnit.SECONDS)
                    .verifyFlightStatus(request);
            log.info("[gRPC] VerifyFlightStatus flightId={} status={} took={}ms",
                    flightId, response.getStatus(), System.currentTimeMillis() - start);
            return response;
        } catch (StatusRuntimeException e) {
            log.error("[gRPC] VerifyFlightStatus failed flightId={} grpcCode={} message={}",
                    flightId, e.getStatus().getCode(), e.getMessage());
            throw e;
        }
    }

    /**
     * Fallback invoked when the circuit is OPEN or the primary call threw an exception.
     * Strict policy: reject the booking with 503 so the user retries later.
     *
     * @param flightId the original flight ID argument (required by Resilience4j signature)
     * @param t        the exception that triggered the fallback
     */
    public VerifyFlightStatusResponse verifyFlightStatusFallback(String flightId, Throwable t) {
        log.warn("[gRPC] Circuit breaker fallback for flightId={}: {}", flightId, t.getMessage());
        throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Flight catalog service is temporarily unavailable. Please try again later.");
    }

    // -----------------------------------------------------------------------
    // Convenience helper used by BookingService
    // -----------------------------------------------------------------------

    /**
     * Returns {@code true} only if the flight is currently {@code SCHEDULED}.
     * All other statuses (DELAYED, BOARDING, DEPARTED, CANCELLED, UNSPECIFIED) are rejected.
     */
    public boolean isScheduled(String flightId) {
        VerifyFlightStatusResponse response = verifyFlightStatus(flightId);
        return response.getStatus() == FlightStatus.SCHEDULED;
    }
}
