# Shared Contracts

This directory contains versioned contracts shared across AERO microservices (Python/FastAPI).

- `gateway_contract.yaml`: Unified API Gateway OpenAPI 3.0.3 contract aggregating all 6 microservices and Gateway health/readiness probes.
- `flight_contract.yaml`: Flight Catalog public, administrative, and internal REST HTTP contract (active).
- `flight_contract.proto`: [FUTURE / NOT ACTIVE] Kept for potential future gRPC benchmarking; active inter-service contract is internal REST via HTTPX.
- `booking_contract.yaml`: Booking, seat, ticket, and gate operations HTTP contract.
- `loyalty_contract.yaml`: Loyalty, voucher, and tier rules HTTP contract.
- `payment_contract.yaml`: Payment Service HTTP and Webhook IPN contract.
- `identity_contract.yaml`: Identity, Authentication, User Profile, RBAC, and Notification HTTP contract.
- `analytics_contract.yaml`: Analytics & Reporting CQRS read-model HTTP contract.
- `events/envelope.json`: Common RabbitMQ command/event envelope.
- `events/saga-messages.json`: Registry for all Saga commands, events and compensations, version 1.
- `events/booking-created.json`, `events/payment-completed.json`, `events/payment-failed.json`: Standalone schemas required by the repository structure.
- `events/user-registered-v1.json`: Identity registration domain event on `identity.user.registered`.

## Message rules

Every Saga message uses `eventVersion: 1`, `sagaId`, `correlationId`, `causationId`, `occurredAt`, and either `eventId` or `commandId`. Consumers must validate the message type and version, apply an Inbox/idempotency guard, and route unrecoverable failures to the bounded-context DLQ.

Non-Saga domain events use their standalone versioned schema. `UserRegistered` v1 therefore has `correlationId` and `causationId` but intentionally has no `sagaId`.

Seat-lock payloads carry `lockToken`, `expectedVersion`, and `lockedUntil`. PostgreSQL remains the source of truth for seat state; Redis is only the distributed contention lock.

Breaking changes require a new schema version and a transition period in which consumers support both versions.
