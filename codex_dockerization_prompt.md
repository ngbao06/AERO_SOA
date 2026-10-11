# TASK: Production Dockerization, Multi-Stage Dockerfiles, Nginx Gateway, and Root Compose Orchestration for AERO_SOA

You are an expert DevOps Engineer and Microservices System Architect.
Implement a clean, production-grade containerization architecture for the `AERO_SOA` repository based on the project layout and technical stack below.

---

## 1. Project Directory Structure & Technology Matrix

```text
AERO_SOA/
├── docker-compose.yml                      # Root Compose file (To be completed)
├── .env.example                            # Unified environment configurations
├── src/
│   ├── frontend/
│   │   ├── web-client/                     # React / Vite (Ports 80/3000/5173)
│   │   └── web-admin/                      # (Placeholder)
│   ├── gateway/
│   │   └── api-gateway/
│   │       └── nginx.conf                  # Main ingress reverse proxy
│   └── backend/
│       ├── flight-catalog-service/         # Go 1.22 / Gin (Internal port: 8081)
│       ├── booking-seat-service/           # Java 21 / Spring Boot (Internal port: 8082)
│       ├── payment-service/                # PHP 8.2 / Laravel (Internal port: 8083)
│       ├── loyalty-voucher-service/        # Python 3.11 / FastAPI (Internal port: 8084)
│       ├── identity-notification-service/  # Node.js 20 / Express (Internal port: 8085)
│       └── analytics-reporting-service/    # Python 3.11 / FastAPI (Internal port: 8086)
├── shared/
│   ├── contracts/                          # OpenAPI, Protobuf, JSON schemas, Saga events
│   └── docs/
└── infrastructure/
    ├── docker-compose.yml                  # Postgres, MongoDB, Redis, RabbitMQ
    ├── nginx/default.conf                  # Base infrastructure proxy template
    ├── message-broker/
    └── init-db/
```

---

## 2. Requirements & Implementation Details

### A. Multi-Stage Dockerfiles for 6 Backend Services
Generate production-ready, secure, and lean multi-stage `Dockerfile`s for each service under `src/backend/<service>/Dockerfile`. Ensure:
- Non-root user execution (`USER nonroot` / `USER appuser` / `USER 10001`).
- Layer caching for dependencies before source code copying.
- Minimal final base images (`alpine`, `distroless`, or `slim`).
- Multi-architecture and container awareness.

1. **`src/backend/flight-catalog-service/Dockerfile` (Go / Gin)**
   - Stage 1: `golang:1.22-alpine` as builder. Set `CGO_ENABLED=0`, compile binary with `-ldflags="-s -w"`.
   - Stage 2: `alpine:3.19` (or `gcr.io/distroless/static-debian12`) as runner. Expose port `8081`. Healthcheck endpoint `/healthz` or `/api/v1/flights/health`.

2. **`src/backend/booking-seat-service/Dockerfile` (Java 21 / Spring Boot)**
   - Stage 1: `eclipse-temurin:21-jdk-alpine` as builder. Support Maven/Gradle caching (copy `pom.xml` / `build.gradle` first, then compile executable JAR with layered layout).
   - Stage 2: `eclipse-temurin:21-jre-alpine` as runner. Configure optimized container JVM arguments (`-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0`). Expose port `8082`.

3. **`src/backend/payment-service/Dockerfile` (PHP 8.2 / Laravel)**
   - Multi-stage build installing composer packages (`--no-dev --optimize-autoloader`).
   - Runner: `php:8.2-cli-alpine` or `php:8.2-fpm-alpine` with required extensions (`pdo_pgsql`, `redis`, `bcmath`, `amqp`). Expose port `8083`.

4. **`src/backend/loyalty-voucher-service/Dockerfile` (Python 3.11 / FastAPI)**
   - Stage 1: `python:3.11-slim` builder installing dependencies into a virtual environment (`/opt/venv`).
   - Stage 2: `python:3.11-slim` runner. Copy virtualenv, set non-root user, run via `uvicorn app.main:app --host 0.0.0.0 --port 8084 --workers 2`. Expose port `8084`.

5. **`src/backend/identity-notification-service/Dockerfile` (Node.js 20 / Express)**
   - Stage 1: `node:20-alpine` builder. Run `npm ci` and optional build step (`npm run build`).
   - Stage 2: `node:20-alpine` runner. Run with `NODE_ENV=production`, omit devDependencies, run as `node` user. Expose port `8085`.

6. **`src/backend/analytics-reporting-service/Dockerfile` (Python 3.11 / FastAPI)**
   - Similar to loyalty service, using multi-stage virtualenv setup with Uvicorn running on port `8086`.

---

### B. API Gateway Nginx Configuration (`src/gateway/api-gateway/nginx.conf`)
Configure Nginx as the single entrypoint reverse proxy:
- Listening on port `80`.
- Upstream definitions using Docker service DNS names and internal ports.
- Route mappings:
  - `/api/v1/flights` $\to$ `http://flight-catalog-service:8081`
  - `/api/v1/bookings` $\to$ `http://booking-seat-service:8082`
  - `/api/v1/payments` $\to$ `http://payment-service:8083`
  - `/api/v1/loyalty` $\to$ `http://loyalty-voucher-service:8084`
  - `/api/v1/auth`, `/api/v1/users`, `/api/v1/notifications` $\to$ `http://identity-notification-service:8085`
  - `/api/v1/analytics` $\to$ `http://analytics-reporting-service:8086`
  - `/` $\to$ Route to frontend `http://web-client:3000` (or `http://web-client:80`) with fallback or SPA routing support.
- Proxy headers: `Host $host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $proxy_add_x_forwarded_for`, `X-Forwarded-Proto $scheme`.
- Enable WebSocket proxying (`Upgrade $http_upgrade`, `Connection $connection_upgrade`) for real-time notifications.
- Include proper timeout, buffer sizing, and basic CORS headers if applicable.

---

### C. Root `docker-compose.yml` Implementation
Implement the root Compose file utilizing modern Compose Specification (V2):

1. **`include` integration**:
   - Include `infrastructure/docker-compose.yml` to automatically manage databases (PostgreSQL, MongoDB, Redis) and message brokers (RabbitMQ).
2. **Unified Networking**:
   - Connect all services and infrastructure to a shared network `aero-network`.
3. **Resilience & Healthchecks**:
   - Services depending on databases or message brokers must specify `depends_on` with `condition: service_healthy`.
4. **Profiles Taxonomy**:
   Assign services to the following profiles so team members can start isolated components or subsets without overhead:
   - `profiles: ["flight", "backend", "full"]`
   - `profiles: ["booking", "backend", "full"]`
   - `profiles: ["payment", "backend", "full"]`
   - `profiles: ["loyalty", "backend", "full"]`
   - `profiles: ["identity", "backend", "full"]`
   - `profiles: ["analytics", "backend", "full"]`
   - `profiles: ["frontend", "full"]` for `web-client`
   - `profiles: ["gateway", "full"]` for `api-gateway`
   *(Infrastructure services remain default/core, running whenever targeted without requiring application builds).*

---

## 3. Required Outputs & Deliverables
Please generate complete code without placeholders or omissions for:
1. All 6 backend `Dockerfile`s (`src/backend/<service>/Dockerfile`).
2. The Gateway configuration `src/gateway/api-gateway/nginx.conf`.
3. The root `docker-compose.yml`.
4. Sample content for `.env.example` defining database URLs, broker hosts, credentials, and exposed ports.
5. Example CLI commands showing how developers run:
   - Only shared infrastructure for local IDE development.
   - An isolated single service (e.g., Booking service + its required DB/broker).
   - The entire system for full End-to-End integration testing.