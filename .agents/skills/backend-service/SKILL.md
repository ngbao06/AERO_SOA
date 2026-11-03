---
name: backend-service
description: Use when implementing or modifying backend microservice code in AERO_SOA. Covers service boundaries, layered architecture, repositories, validation, testing, and cross-service communication.
---

# Backend Service Workflow

Use this skill when modifying backend microservices.

## Before coding

1. Identify the target service.
2. Read its relevant documentation.
3. Inspect existing implementation patterns.
4. Identify API/event contracts involved.
5. Check database ownership.

## When coding

Use skill `coding`

## Architecture

Follow:

Transport
→ Service/Application
→ Repository
→ Database/Infrastructure

Controllers/handlers must not contain business logic.

Repositories must not contain business rules.

## Cross-service communication

Never access another service's internal code or database.

Use:

- REST/gRPC for synchronous calls.
- RabbitMQ events for asynchronous communication.

## Implementation

Prefer the existing patterns of the target service.

Do not introduce a new architectural pattern unless required by the task.

## Testing

After implementation:

1. Run unit tests.
2. Run integration tests when relevant.
3. Run lint/type checks when available.
4. Verify the service builds.

## Final check

Before finishing:

- confirm only intended files changed;
- confirm API/event contracts remain compatible;
- confirm database ownership is respected;
- confirm tests pass.