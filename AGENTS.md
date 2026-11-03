# AERO_SOA — Agent Instructions

## 1. Repository

AERO_SOA is a monorepo containing:

- Frontend Web Client
- Frontend Web Admin
- API Gateway
- Flight Catalog Service
- Booking & Seat Service
- Payment Service
- Loyalty & Voucher Service
- Identity & Notification Service
- Analytics & Reporting Service

Each backend service may use a different language/framework and owns its own database.

---

## 2. Source of Truth

Before implementing or changing behavior, consult the relevant project documentation:

- `shared/docs/SRS.md` — business requirements
- `shared/docs/APIs.md` — API contracts
- `shared/docs/Database_Design.md` — database schemas and persistence rules
- `shared/docs/Folder_Structure.md` — repository structure
- `shared/docs/Saga_Transaction_Flow.md` — distributed transaction flows
- `shared/contracts/` — shared API/event contracts
- `infrastructure/docker-compose.yml` — local infrastructure and service configuration

When implementation and specification conflict, follow the specification.

Do not invent business rules, API contracts, database schemas, event payloads, or Saga behavior when the required information is not documented.

If required information is missing or contradictory, stop and ask for clarification before implementing it.

---

## 3. Scope Control

Before modifying files:

1. Identify the service/module affected by the task.
2. Inspect its existing structure and relevant documentation.
3. Modify only the required scope.
4. Do not make unrelated refactors.

Do not modify another service unless:

- the task explicitly requires it, or
- a shared contract must be changed.

When a shared contract changes, inspect all consumers before finalizing the change.

---

## 4. Service Boundaries

Follow Bounded Context and Database-per-Service principles.

A service must not:

- import another service's internal code;
- access another service's database;
- query another service's tables/collections;
- modify another service's persistence directly.

Cross-service communication must use:

- REST/gRPC for synchronous communication;
- RabbitMQ events for asynchronous communication.

Shared code must not contain service-specific business logic.

---

## 5. Internal Architecture

Backend services should follow:

    Transport/Controller/Handler
        ↓
    Application/Service
        ↓
    Repository
        ↓
    Database / External Infrastructure

### Controller / Handler

Responsible for:

- request validation;
- authentication/authorization checks;
- calling application services;
- mapping the result to the API response.

Do not place business logic here.

### Service / Application Layer

Responsible for:

- business rules;
- domain operations;
- transaction orchestration;
- calculations;
- coordinating repositories and external services.

### Repository

Responsible for:

- database access;
- ORM operations;
- raw queries;
- Redis access;
- MongoDB access.

Do not place business rules in repositories.

---

## 6. Distributed Transactions

The Booking & Seat Service owns the Saga orchestration.

Saga implementation must follow:

`shared/docs/Saga_Transaction_Flow.md`

Every forward Saga action must have a corresponding compensating action.

Examples:

- `LockSeat` → `ReleaseSeatLock`
- `ProcessPayment` → `RefundPayment`
- `ApplyVoucher` → `RestoreVoucher`

Do not invent new Saga transitions or compensation behavior without updating the Saga specification first.

---

## 7. API Contracts

Follow:

- `shared/docs/APIs.md`
- `shared/contracts/`

Do not silently change:

- endpoint paths;
- HTTP methods;
- request schemas;
- response schemas;
- event names;
- event payloads;
- error codes.

When an API or event contract must change:

1. Update the contract.
2. Identify all producers and consumers.
3. Update affected implementations.
4. Run relevant tests.

All externally exposed APIs should use the project's standard response envelope defined in `shared/docs/APIs.md`.

---

## 8. Security

Never trust identity or authorization data supplied by the client.

Use authenticated JWT claims for:

- `userId`;
- roles;
- permissions.

Never accept client-provided price/payment amounts as the source of truth.

Payment amounts must come from the authoritative booking/payment data defined by the system.

Payment operations must preserve idempotency according to the payment service specification.

Never commit:

- API keys;
- passwords;
- tokens;
- private keys;
- production credentials;
- `.env` secrets.

---

## 9. Data Ownership & Concurrency

Respect Database-per-Service.

Do not perform cross-service database queries.

Follow the database and concurrency rules defined in:

`shared/docs/Database_Design.md`

For seat locking, payment idempotency, audit logs, and other concurrency-sensitive operations, do not change TTLs, key formats, locking semantics, or persistence behavior without consulting the relevant specification.

---

## 10. Skills

Use repository skills when their scope matches the task.

Available skills:

- `$coding` — general coding workflow and repository coding conventions
- `$ui-ux` — frontend UI/UX work

Additional service/domain-specific skills may be added under:

`.agents/skills/`

Do not duplicate detailed workflow instructions from skills in this file.

---

## 11. Verification

After making changes:

1. Run the most relevant tests.
2. Run lint/type checks when available.
3. Verify the affected service builds successfully.
4. If Docker configuration is affected, verify the relevant Docker build/configuration.
5. Check that no unrelated files were modified.

Do not claim a change is complete without performing reasonable verification.

---

## 12. Change Discipline

Prefer small, focused changes.

Do not:

- rewrite working code without a reason;
- introduce new dependencies without justification;
- refactor unrelated modules;
- bypass existing architecture;
- weaken validation or security controls;
- silently change contracts.

When uncertain about business behavior or architectural boundaries, ask before coding.