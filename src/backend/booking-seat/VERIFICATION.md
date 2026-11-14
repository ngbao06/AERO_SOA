# Booking runtime and concurrency verification

## Status — 2026-11-12

- Java 17 / Maven 3.9.16: `verify` built the executable JAR successfully: 154 reported tests, 141 passed, 13 skipped, zero failures/errors. Disabled parameterized methods are reported as skipped methods, not all expanded scenarios. See `target/verification.log` and `target/surefire-reports/` for this workspace's results.
- Docker/Podman were not available in this environment. Docker integration, stress execution, runtime image startup and image size are **NOT VERIFIED**. Skipped tests must not be counted as passing integration tests.
- No measured claim of zero overbooking or image size below 200 MB is made. The stress test writes `target/booking-stress-result.json` only after its invariants pass.
- Keep the documented `GET /api/v1/bookings?status=CONFIRMED&page=1&pageSize=20`. The existing Admin client already uses it. Controller regression tests cover Admin-wide access, passenger identity scoping, and the page-size bound. Trusted headers must come from the JWT-verifying gateway; Booking is not a public listener in Compose.

## Runtime changes

- Container heap: `-Xms256m -Xmx512m`; leave additional container memory for metaspace, direct buffers, threads and native libraries. A 512 MB heap is not a 512 MB process limit.
- Layered JAR, non-root runtime, and a compressed `jlink` Java runtime remove development tools. Image acceptance requires a real Docker build and startup smoke test below.
- Docker profile requires injected PostgreSQL/MongoDB/RabbitMQ addresses and credentials, Flight/Payment addresses, and signing/encryption secrets. Existing root Compose supplies these variables. Its development fallback credentials are unchanged; deployment must override them.
- Hikari defaults: max 10, minimum idle 2, acquire timeout 3000 ms, validation 1000 ms, idle timeout 60 s, max lifetime 30 min. Environment overrides are in `application.yml`. These bound waiting and connection use; they do not prove sufficient capacity under load. Budget PostgreSQL connections across all replicas and other services.
- Redisson now uses Spring Redis connect/command timeouts (2 s each), username/password, TLS and database. Connection pool defaults to 16/2; worker and Netty threads to 2/4. Acquisition does not automatically replay an operation with an uncertain outcome. The ownership-protected Lua protocol and 300 s hold TTL are unchanged. An uncertain acquisition can temporarily retain a lock until its TTL.
- Rabbit listener factory now applies Spring Boot configuration: prefetch 10, 1–2 consumers per container, AUTO ack after handler return, batch size 1, four attempts with bounded backoff then DLQ. No ack is sent before the proxied PostgreSQL transaction completes. Broker-wide consumer timeout and shared queue contracts are unchanged.
- Two scheduler threads allow expiry to run while the Outbox job waits for broker confirmation.
- Saga rollback cleanup is registered immediately after the first Mongo save, before subsequent Mongo/Outbox operations can fail. A regression test verifies rollback cleanup when the Outbox write fails.

## Concurrency review

| Path | Existing protection / finding |
| --- | --- |
| Initiate / seat lock | Atomic multi-seat Redis Lua, random owner, PostgreSQL status/version/deadline CAS; release on rollback. PostgreSQL remains authoritative. |
| Create from existing lock | Ordered row locks serialize lock reuse; checks ownership, deadline and existing non-voided tickets. |
| Payment / cancel / expiry | Booking row locks serialize competing transitions; Inbox deduplication and deterministic Outbox message IDs protect replay. Seat transitions check token/version; SOLD also checks the DB clock deadline. |
| Compensation | Checks the complete ticket/seat set and owner/version before release; duplicate release uses owner-checked Lua so it cannot remove another owner's lock. |
| Client disconnect | HTTP response delivery does not govern the transaction. Durable booking/Saga and expiry scheduler continue without a browser connection. The new socket test closes the client during server processing, verifies persistence, then advances only the fixture deadline and waits for broker-driven release. |
| Scheduling | One default scheduler thread could let up to 25 sequential 5-second confirms delay expiry. Separate scheduler capacity addresses this coupling; Outbox still holds one connection while publishing its batch. |
| DB pool pressure | Network I/O inside transactions, per-seat reads, and list-response ticket/seat queries can occupy connections or add round trips. Pool limits bound resource use; throughput needs measurement before further refactoring. |
| Mongo / PostgreSQL boundary | They are not one atomic transaction. Registering rollback cleanup earlier fixes a specific exception path; process death or Mongo failure during after-commit projection still requires recovery/replay. This change does not implement a new recovery protocol. |
| Gate upgrade / boarding | `TicketService` reads the ticket without a row lock or ticket version, and upgrade still has a TODO Flight status check. These remain open concurrency/validation findings; this patch does not certify these paths or exercise them in the 500-contender booking test. |

## Run isolated Docker integration and stress tests

Use a Java 17 or 21 JDK, Maven 3.9+, Docker Compose, and free loopback ports 15432, 17017, 16379, 15672. From `src/backend/booking-seat` in PowerShell:

```powershell
docker compose -p booking-verification -f docker-compose.test.yml config --quiet
docker compose -p booking-verification -f docker-compose.test.yml up -d --wait
$env:BOOKING_DOCKER_TESTS = 'true'
mvn -B -ntp '-Dtest=BookingDockerIntegrationTest' test
Remove-Item Env:BOOKING_DOCKER_TESTS
Get-Content target/booking-stress-result.json
docker compose -p booking-verification -f docker-compose.test.yml down -v
```

Use `./mvnw.cmd` instead of `mvn` when the wrapper works in your environment. This workspace's wrapper failed to start; the installed cached Maven distribution was used directly. The Compose project mounts only the existing Booking schema, uses disposable test containers, and does not mount application data volumes. Never redirect these tests to development or production databases.

The suite starts the full Spring Boot application with real PostgreSQL, MongoDB, Redis and RabbitMQ. Flight verification is mocked; Payment/Loyalty responses are simulated via real broker messages. Scenarios include:

- Success with and without voucher, payment replay, issued tickets and published Outbox event.
- Payment failure/expiry, voucher rejection, voucher restoration, and owner-protected seat release.
- Late payment after expiry queues refund and enters manual review without issuing tickets.
- Broken HTTP connection during booking, durable commit, scheduler expiry and compensation.
- Invalid broker envelope reaches DLQ after bounded retries.
- 500 simultaneous service calls targeting 10 seats: require exactly 10 winners, 490 conflicts, then 10 confirmed bookings / SOLD seats / ISSUED tickets and zero duplicate active tickets. Unexpected errors fail the test. This is service-level contention, not a 500-browser HTTP throughput benchmark.

Payment's missing Saga command consumers and mismatched `sagaId` remain documented in `shared/docs/Saga_Transaction_Flow.md` §8.3. These tests do not certify actual Payment/Loyalty integration, refund completion, or every crash/recovery scenario.

## Image acceptance

From the repository root:

```powershell
docker build --build-context contracts=./shared/contracts -t aero/booking-seat-service:verify ./src/backend/booking-seat
$imageBytes = [long](docker image inspect aero/booking-seat-service:verify --format '{{.Size}}')
if ($imageBytes -ge 200000000) { throw "Booking image exceeds 200 MB: $imageBytes bytes" }
docker run --rm --entrypoint java aero/booking-seat-service:verify -version
```

Then start the image with the required Docker-profile environment and dependencies, verify `/actuator/health`, and run API smoke checks before accepting the reduced runtime. The size check uses uncompressed image bytes, not registry download size.

Configuration references: [Spring AMQP acknowledgment and batching](https://docs.spring.io/spring-amqp/reference/amqp/containerAttributes.html), [Spring Boot custom listener factories](https://docs.spring.io/spring-boot/reference/messaging/amqp.html), [Redisson connection timeout semantics](https://redisson.pro/docs/configuration/). Implementation compilation targets the dependency versions pinned by this repository, not the latest documentation examples.
