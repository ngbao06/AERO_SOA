# Shared Contracts

This directory contains versioned contracts shared across AERO services.

- `flight_contract.yaml`: Flight Catalog HTTP/internal contract.
- `flight_contract.proto`: Booking-to-Flight synchronous gRPC contract.
- `booking_contract.yaml`: Booking and seat HTTP contract.
- `loyalty_contract.yaml`: Loyalty and voucher HTTP contract.
- `payment_contract.yaml`: Payment Service HTTP and Webhook IPN contract.
- `identity_contract.yaml`: Identity and Authentication HTTP contract.
- `events/envelope.json`: Common RabbitMQ command/event envelope.
- `events/saga-messages.json`: Registry for all Saga commands, events and compensations, version 1.
- `events/booking-created.json`, `events/payment-completed.json`, `events/payment-failed.json`: Standalone schemas required by the repository structure.
- `events/user-registered-v1.json`: Identity registration domain event on `identity.user.registered`.

## Message rules

Every Saga message uses `eventVersion: 1`, `sagaId`, `correlationId`, `causationId`, `occurredAt`, and either `eventId` or `commandId`. Consumers must validate the message type and version, apply an Inbox/idempotency guard, and route unrecoverable failures to the bounded-context DLQ.

Non-Saga domain events use their standalone versioned schema. `UserRegistered` v1 therefore has `correlationId` and `causationId` but intentionally has no `sagaId`.

Seat-lock payloads carry `lockToken`, `expectedVersion`, and `lockedUntil`. PostgreSQL remains the source of truth for seat state; Redis is only the distributed contention lock.

Breaking changes require a new schema version and a transition period in which consumers support both versions.
