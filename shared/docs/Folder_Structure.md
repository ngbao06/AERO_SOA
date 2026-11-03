# AERO_SOA — Cấu trúc Thư mục Dự án (Kiến trúc Chuẩn Python/FastAPI)

Tài liệu mô tả cấu trúc thư mục toàn diện của hệ thống **AERO_SOA** theo kiến trúc vi dịch vụ đồng nhất **Python/FastAPI**. Toàn bộ mã nguồn backend và gateway được chuẩn hóa bằng Python 3.14, chạy trực tiếp trên môi trường Windows thông qua một Virtual Environment (`.venv`) tập trung tại thư mục gốc. Hạ tầng lưu trữ và message broker (PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit) chạy cô lập trong Docker.

---

## 1. Cấu trúc Tổng quan Monorepo

```text
AERO_SOA/
├── .agents/skills/                     # Skills hỗ trợ agent (coding, backend-service, saga, ui-ux)
├── .github/                            # CI/CD workflows, pull request templates
├── .venv/                              # Python 3.14 Virtual Environment dùng chung (tại gốc, gitignored)
├── AGENTS.md                           # Quy tắc và chuẩn mực phát triển trong repository
├── README.md                           # Hướng dẫn khởi chạy toàn bộ hệ thống
├── .env.example                        # Biến môi trường mẫu cho hạ tầng và 7 tiến trình FastAPI
├── .gitattributes
├── .gitignore
├── pyproject.toml                      # Cấu hình công cụ phát triển (Ruff, pytest, dependencies)
├── requirements.txt                    # Danh sách pinned dependencies Python 3.14
├── scripts/                            # PowerShell scripts tự động hóa phát triển cục bộ
│   ├── setup_venv.ps1                  # Khởi tạo .venv và cài đặt dependencies
│   ├── generate_keys.ps1               # Sinh cặp khóa RS256 2048-bit vào .keys/ (gitignored)
│   ├── start_infra.ps1                 # Khởi động Docker containers hạ tầng
│   ├── seed_data.ps1                   # Nạp dữ liệu mẫu vào PostgreSQL & MongoDB
│   ├── run_all.ps1                     # Khởi chạy đồng loạt 7 tiến trình FastAPI Uvicorn
│   └── stop_all.ps1                    # Dừng toàn bộ tiến trình Uvicorn trên cổng 8080-8086
├── src/                                # Toàn bộ mã nguồn ứng dụng
│   ├── frontend/                       # Hai ứng dụng giao diện React/Vite (giữ nguyên UI/UX)
│   │   ├── web-client/                 # Cổng hành khách (Port 3000)
│   │   └── web-admin/                  # Cổng quản trị viên & nhân viên cửa (Port 3001)
│   ├── gateway/                        # API Gateway tập trung (Python/FastAPI)
│   │   └── api_gateway/                # Module API Gateway (Port 8080)
│   │       └── app/                    # Mã nguồn Gateway
│   │           ├── core/               # Cấu hình, reverse proxy client (HTTPX)
│   │           └── main.py             # Điểm khởi chạy FastAPI Gateway
│   └── backend/                        # Sáu business microservices độc lập
│       ├── shared/                     # Thư viện dùng chung nội bộ (không chứa business logic)
│       │   ├── envelopes/              # Response envelope (ResponseEnvelope, PaginationMeta)
│       │   ├── exceptions/             # Mã lỗi chuẩn (ErrorCode) và base AppException
│       │   ├── security/               # Định nghĩa JWT claims (TokenPayload, UserRole)
│       │   ├── utils/                  # Request ID middleware, exception handlers
│       │   └── database/               # Helpers kết nối async SQLAlchemy, Motor/PyMongo, Redis
│       ├── flight_catalog/             # Flight Catalog Service (Port 8081)
│       ├── booking_seat/               # Booking & Seat Service (Port 8082, Saga Orchestrator)
│       ├── payment/                    # Payment Service (Port 8083)
│       ├── loyalty_voucher/            # Loyalty & Voucher Service (Port 8084)
│       ├── identity_notification/      # Identity & Notification Service (Port 8085)
│       └── analytics_reporting/        # Analytics & Reporting Service (Port 8086, CQRS Read-Model)
├── shared/
│   ├── contracts/                      # Hợp đồng giao tiếp (OpenAPI YAML, JSON Schemas cho Event)
│   │   ├── README.md
│   │   ├── gateway_contract.yaml
│   │   ├── flight_contract.yaml
│   │   ├── booking_contract.yaml
│   │   ├── payment_contract.yaml
│   │   ├── loyalty_contract.yaml
│   │   ├── identity_contract.yaml
│   │   ├── analytics_contract.yaml
│   │   └── events/                     # Schemas của domain events và Saga messages
│   └── docs/                           # Tài liệu kỹ thuật nguồn sự thật (Source of Truth)
│       ├── SRS.md                      # Đặc tả yêu cầu phần mềm IEEE 830
│       ├── APIs.md                     # Đặc tả chi tiết hợp đồng API Gateway và REST nội bộ
│       ├── Database_Design.md          # Thiết kế CSDL Polyglot (PostgreSQL + MongoDB + Redis)
│       ├── Saga_Transaction_Flow.md    # Thiết kế điều phối giao dịch phân tán Saga
│       ├── PROJECT_PLAN.md             # Kế hoạch phát triển chi tiết theo từng Sprint
│       ├── Folder_Structure.md         # Tài liệu cấu trúc thư mục này
│       └── Git_Commit_Convention.md    # Chuẩn commit Conventional Commits
├── infrastructure/                     # Hạ tầng Docker dùng chung
│   ├── docker-compose.yml              # Chỉ chạy PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit
│   ├── init-db/                        # DDL scripts SQL và NoSQL khởi tạo database tự động
│   ├── message-broker/                 # Cấu hình rabbitmq.conf, definitions.json (exchanges, queues)
│   └── seed-data/                      # Dữ liệu mẫu (PostgreSQL SQL seeds, MongoDB scripts)
├── tests/                              # Pytest test suite cho microservices và shared package
│   ├── test_shared_module.py           # Kiểm thử ResponseEnvelope, exceptions, JWT claims
│   ├── test_service_skeletons.py       # Kiểm thử health probes và request ID propagation
│   └── test_sprint2_api_skeletons.py   # Kiểm thử toàn bộ REST API skeletons Sprint 2
└── test-new/                           # Bộ kiểm thử Postman Collections (L1 isolated, E2E)
    ├── AERO_SOA.postman_environment.json
    ├── L1_isolated/                    # Collections kiểm thử cách ly từng service
    └── scripts/                        # Mock payment provider, postman validator
```

---

## 2. Cấu trúc Chuẩn cho mỗi Backend Service

Mỗi microservice trong `src/backend/<service>/` tuân thủ kiến trúc phân lớp sạch (Clean Layered Architecture) đồng nhất:

```text
src/backend/<service>/
├── alembic/                            # Quản lý migration cơ sở dữ liệu PostgreSQL (nếu dùng SQL)
│   ├── versions/                       # Các file migration versioned (.py)
│   └── env.py                          # Cấu hình môi trường kết nối Alembic
├── alembic.ini                         # File cấu hình Alembic của service
├── app/
│   ├── api/                            # Transport / Controller Layer
│   │   └── v1/                         # Endpoints phiên bản 1 (FastAPI APIRouter)
│   │       ├── router.py               # Gom nhóm các sub-routers
│   │       └── endpoints/              # Từng cụm chức năng (handlers)
│   ├── core/                           # Cấu hình nội bộ service
│   │   ├── config.py                   # pydantic-settings nạp biến môi trường
│   │   ├── database.py                 # Kết nối SQLAlchemy async engine / PyMongo async client
│   │   ├── redis.py                    # Kết nối redis-py asyncio
│   │   ├── rabbitmq.py                 # aio-pika connection & channel lifecycle
│   │   └── security.py                 # Dependencies xác thực claims, helper hashing
│   ├── models/                         # Persistence Layer (SQLAlchemy Models hoặc PyMongo Documents)
│   ├── repositories/                   # Data Access Layer (Truy vấn PostgreSQL/MongoDB/Redis)
│   ├── schemas/                        # Data Transfer Objects (Pydantic v2 validation schemas)
│   ├── services/                       # Business Logic Layer & Orchestration
│   └── main.py                         # Điểm khởi tạo ứng dụng FastAPI và vòng đời lifespan
├── tests/                              # Unit test và integration test nội bộ của service
│   ├── conftest.py                     # Fixtures (async client, test db, mock broker)
│   ├── test_api.py
│   └── test_service.py
└── README.md                           # Hướng dẫn chạy và cấu hình riêng của service
```

---

## 3. Vai trò các Lớp Kiến trúc (Layer Responsibilities)

1. **Controller / Handler Layer (`app/api/v1/`):**
   - Chỉ chịu trách nhiệm: Kiểm tra request header/params, validate input thông qua Pydantic schema, phân quyền vai trò qua FastAPI `Depends()`, gọi service layer tương ứng, và đóng gói output vào Response Envelope chuẩn.
   - **Tuyệt đối không:** Viết business logic, transaction SQL, hoặc query database trực tiếp tại controller.

2. **Application / Service Layer (`app/services/`):**
   - Chịu trách nhiệm: Cài đặt toàn bộ business rules, điều phối giao dịch cục bộ (local transactions), tính toán giá, validate điều kiện nghiệp vụ, phát sinh event và điều phối Saga (đối với Booking & Seat Service).
   - Phối hợp giữa các repositories và các client giao tiếp ngoài (HTTPX, aio-pika).

3. **Repository Layer (`app/repositories/`):**
   - Chịu trách nhiệm: Thao tác trực tiếp với cơ sở dữ liệu được gán quyền (PostgreSQL thông qua SQLAlchemy async, MongoDB qua PyMongo async, hoặc Redis qua redis-py).
   - **Tuyệt đối không:** Chứa business rules; không query cross-database sang dữ liệu của service khác.

4. **Models & Schemas Layer (`app/models/`, `app/schemas/`):**
   - `models/`: Định nghĩa thực thể lưu trữ persistence (SQLAlchemy declarative models ánh xạ các bảng PostgreSQL hoặc Pydantic document models cho MongoDB).
   - `schemas/`: Định nghĩa Pydantic v2 schemas phục vụ request/response payload validation, serialization và sinh OpenAPI schema tự động.

---

## 4. Bảng Phân Bổ Tiến Trình & Cổng Mạng (Port Allocation)

| Phân hệ / Dịch vụ | Thư mục mã nguồn | Cổng lắng nghe | Công nghệ | Cơ sở dữ liệu sở hữu |
| :--- | :--- | :---: | :--- | :--- |
| **API Gateway** | `src/gateway/api_gateway/app/` | **8080** | Python / FastAPI | Redis (rate-limiting, token blacklist) |
| **Flight Catalog Service** | `src/backend/flight_catalog/` | **8081** | Python / FastAPI | PostgreSQL (`flight_db`), Redis (search cache), MongoDB (`flight_status_updates`) |
| **Booking & Seat Service** | `src/backend/booking_seat/` | **8082** | Python / FastAPI | PostgreSQL (`booking_db`), Redis (seat locks), MongoDB (`saga_instance_states`) |
| **Payment Service** | `src/backend/payment/` | **8083** | Python / FastAPI | PostgreSQL (`payment_db`), Redis (idempotency keys) |
| **Loyalty & Voucher Service** | `src/backend/loyalty_voucher/` | **8084** | Python / FastAPI | PostgreSQL (`loyalty_db`), MongoDB (`loyalty_audit_trail`, `transaction_history`) |
| **Identity & Notification Service** | `src/backend/identity_notification/` | **8085** | Python / FastAPI | PostgreSQL (`identity_db`), Redis (refresh tokens), MongoDB (`notification_logs`) |
| **Analytics & Reporting Service** | `src/backend/analytics_reporting/` | **8086** | Python / FastAPI | MongoDB (`reporting_db` — CQRS Read-Models) |
| **Frontend Web Client** | `src/frontend/web-client/` | **3000** | React / Vite | Giao diện khách hàng |
| **Frontend Web Admin** | `src/frontend/web-admin/` | **3001** | React / Vite | Giao diện quản trị & Gate Agent |
| *PostgreSQL Database* | `infrastructure/docker-compose.yml` | 5432 | Docker `postgres:15-alpine` | 5 database vật lý riêng biệt |
| *MongoDB Document Store* | `infrastructure/docker-compose.yml` | 27017 | Docker `mongo:6-jammy` | Multi-database NoSQL collections |
| *Redis In-Memory Cache/Lock* | `infrastructure/docker-compose.yml` | 6379 | Docker `redis:7-alpine` | Distributed lock, cache, session |
| *RabbitMQ Message Broker* | `infrastructure/docker-compose.yml` | 5672 / 15672 | Docker `rabbitmq:3.12-alpine` | Topic exchanges, DLQ, AMQP |
| *Mailpit Local SMTP* | `infrastructure/docker-compose.yml` | 1025 / 8025 | Docker `axllent/mailpit` | SMTP server giả lập kiểm thử email |

---

## 5. Quy Tắc Ranh Giới Dịch Vụ & Sở Hữu (Service Boundaries & Ownership)

1. **Nguyên tắc Bounded Context & Database-per-Service:**
   - Mỗi microservice hoàn toàn làm chủ cơ sở dữ liệu của mình. Tuyệt đối không có bất kỳ câu lệnh SQL hoặc kết nối NoSQL nào truy vấn trực tiếp vào database của dịch vụ khác.
   - Các ID liên kết xuyên service (ví dụ `user_id` trong `bookings`, `flight_id` trong `seats`) là **external references** (UUID), không dùng foreign key vật lý liên database.
2. **Giao tiếp Đồng bộ (Synchronous Inter-Service Communication):**
   - Thực hiện qua các internal REST endpoints sử dụng thư viện `httpx.AsyncClient`.
   - Tất cả các lệnh gọi nội bộ phải có thiết lập timeout tối đa (mặc định 3.0 giây) và graceful degradation/circuit breaking.
3. **Giao tiếp Bất đồng bộ (Asynchronous Event-Driven & Saga):**
   - Thực hiện qua RabbitMQ sử dụng thư viện `aio-pika`.
   - `Booking & Seat Service` là Saga Orchestrator trung tâm sở hữu luồng đặt vé.
   - Message payloads bắt buộc tuân thủ đúng Envelope Schema tại `shared/contracts/events/envelope.json` và đăng ký trong `saga-messages.json`.
4. **Thư viện Dùng chung (`src/backend/shared/`):**
   - Chỉ chứa: Định dạng Response Envelope chuẩn (`success`, `message`, `data`, `error`, `requestId`), middleware trích xuất/gán request ID, Pydantic event envelopes, base exceptions và mapping mã lỗi HTTP, JWT claim typing.
   - **Tuyệt đối không chứa:** Business rules, entity models của từng service, database connection instances hoặc các hàm tính toán nghiệp vụ (giá vé, điểm thưởng).
