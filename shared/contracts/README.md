# Shared Contracts

FastAPI controllers and Pydantic schemas are the runtime source for REST OpenAPI. Each running service exposes the generated document at `/openapi.json`, Swagger UI at `/docs`, and ReDoc at `/redoc`.

REST OpenAPI is not stored manually in this directory. RabbitMQ JSON schemas remain explicit versioned event contracts because FastAPI does not generate message-broker schemas.

- `events/envelope.json`: Common RabbitMQ command/event envelope.
- `events/saga-messages.json`: Registry for all Saga commands, events and compensations, version 1.
- `events/booking-created.json`, `events/payment-completed.json`, `events/payment-failed.json`: Standalone schemas required by the repository structure.
- `events/user-registered-v1.json`: Identity registration domain event on `identity.user.registered`.

## Message rules

Every Saga message uses `eventVersion: 1`, `sagaId`, `correlationId`, `causationId`, `occurredAt`, and either `eventId` or `commandId`. Consumers must validate the message type and version, apply an Inbox/idempotency guard, and route unrecoverable failures to the bounded-context DLQ.

Non-Saga domain events use their standalone versioned schema. `UserRegistered` v1 therefore has `correlationId` and `causationId` but intentionally has no `sagaId`.

Seat-lock payloads carry `lockToken`, `expectedVersion`, and `lockedUntil`. PostgreSQL remains the source of truth for seat state; Redis is only the distributed contention lock.

Breaking changes require a new schema version and a transition period in which consumers support both versions.
