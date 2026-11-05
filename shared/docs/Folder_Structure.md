# AERO_SOA — Cấu trúc thư mục Python/FastAPI

Tài liệu này là cấu trúc đích của nhánh `FAST_API`. Backend và API Gateway dùng Python 3.14/FastAPI, chạy trực tiếp trên Windows bằng một `.venv` tại root. Docker chỉ chạy PostgreSQL, MongoDB, Redis, RabbitMQ và Mailpit.

Các thư mục rỗng được giữ bằng `.gitkeep` trong giai đoạn scaffold. Khi có file Python thật, xóa `.gitkeep` của thư mục tương ứng.

## 1. Cây monorepo đầy đủ

```text
AERO_SOA/
├── .agents/skills/                         # Skills nội bộ của repository
├── .github/workflows/                      # CI: pytest, Ruff, contract, frontend build
├── infrastructure/
│   ├── docker-compose.yml                  # Chỉ chạy hạ tầng dùng chung
│   ├── init-db/                            # DDL nguồn cho PostgreSQL/MongoDB
│   ├── seed-data/                          # Dữ liệu development và demo
│   └── message-broker/                     # RabbitMQ definitions và health check
├── scripts/
│   ├── setup_venv.ps1
│   ├── generate_keys.ps1
│   ├── start_infra.ps1
│   ├── seed_data.ps1
│   ├── run_all.ps1
│   ├── stop_all.ps1
├── shared/
│   ├── contracts/                          # JSON event schemas cho RabbitMQ
│   └── docs/                               # SRS, APIs, database, Saga và kế hoạch
├── src/
│   ├── frontend/
│   │   ├── web-client/                     # React/Vite, port 3000
│   │   └── web-admin/                      # React/Vite, port 3001
│   ├── gateway/
│   │   └── api_gateway/
│   │       ├── app/
│   │       │   ├── api/                    # Health, docs index và proxy routes
│   │       │   ├── clients/                # REST client gọi Identity
│   │       │   ├── core/                   # Config, CORS, security, route map
│   │       │   ├── services/               # Reverse proxy và RBAC orchestration
│   │       │   └── main.py
│   │       └── tests/
│   └── backend/
│       ├── shared/                         # Chỉ technical cross-cutting types
│       │   ├── envelopes/                  # ResponseEnvelope, pagination
│       │   ├── exceptions/                 # ErrorCode, AppException, mapping HTTP
│       │   ├── security/                   # Kiểu JWT claims, không ký token
│       │   └── utils/                      # Request ID middleware
│       ├── identity_notification/
│       ├── flight_catalog/
│       ├── booking_seat/
│       ├── payment/
│       ├── loyalty_voucher/
│       └── analytics_reporting/
├── tests/
│   ├── contract/                           # OpenAPI/envelope contract tests
│   ├── integration/                        # PostgreSQL, MongoDB, Redis, gateway
│   └── e2e/                                # Passenger và Admin smoke flows
├── test-new/                               # Postman collections và validators
├── .env.example
├── .gitignore
├── AGENTS.md
├── DOCKER.md
├── pyproject.toml
├── requirements.txt
├── requirements-dev.txt
└── README.md
```

## 2. Cấu trúc chuẩn chung của một FastAPI service

```text
src/backend/<service>/
├── app/
│   ├── api/
│   │   ├── internal.py                     # Chỉ tạo khi service có REST nội bộ
│   │   └── v1/
│   │       ├── router.py
│   │       └── <resource>.py               # Handler theo resource, không chứa business rule
│   ├── clients/                            # Chỉ tạo khi cần gọi service khác qua REST
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py                     # Engine/session/Base riêng của service
│   │   ├── redis.py                        # Chỉ service dùng Redis mới có
│   │   └── security.py                     # Chỉ service cần auth dependency mới có
│   ├── models/                             # SQLAlchemy/PyMongo persistence models
│   ├── repositories/                       # PostgreSQL/MongoDB/Redis access
│   ├── schemas/                            # Pydantic request/response DTOs
│   ├── services/                           # Business rules và local transactions
│   └── main.py                             # FastAPI app và lifespan
├── tests/                                  # Unit và integration test của service
└── README.md                               # Cấu hình và lệnh chạy riêng
```

Không tạo Alembic trong Sprint 1–3. Schema hiện lấy từ `infrastructure/init-db/`; ứng dụng không gọi `create_all()` khi khởi động.

## 3. Cây chi tiết theo bounded context

### 3.1 Identity & Notification — port 8085

```text
identity_notification/
├── app/
│   ├── api/v1/                # auth.py, users.py, notifications.py, router.py
│   ├── core/                  # config, database, redis, security, mailer
│   ├── models/                # User, Notification
│   ├── repositories/          # User, token và notification persistence
│   ├── schemas/               # Auth, User, Notification DTOs
│   ├── services/              # Auth, token, user và notification rules
│   └── main.py
└── tests/
```

Identity sở hữu `identity_db`, refresh-token Redis và notification collections. Đây là service duy nhất phát hành access/refresh token.

### 3.2 Flight Catalog — port 8081

```text
flight_catalog/
├── app/
│   ├── api/internal.py        # Verify flight và cabin-layout source
│   ├── api/v1/                # airports, airlines, planes, flights
│   ├── core/                  # config, database, redis
│   ├── models/                # Airport, Airline, Plane, Flight
│   ├── repositories/          # Catalog persistence và search cache
│   ├── schemas/
│   ├── services/              # CRUD, status transition, search, seat-map source
│   └── main.py
└── tests/
```

Flight sở hữu `flight_db`. `planes.cabin_layout` là nguồn duy nhất để sinh sơ đồ ghế; Flight không sửa trạng thái ghế của Booking.

### 3.3 Booking & Seat — port 8082

```text
booking_seat/
├── app/
│   ├── api/v1/                # bookings, seats, tickets
│   ├── clients/               # Flight, Payment, Loyalty REST clients
│   ├── core/                  # config, database, redis
│   ├── models/                # Booking, Passenger, Seat, Ticket
│   ├── repositories/          # Booking/seat/ticket và Redis lock access
│   ├── schemas/
│   ├── services/              # Booking, seat lock, seat, ticket rules
│   └── main.py
└── tests/
```

Booking sở hữu `booking_db` và seat-lock Redis. REST client Flight được triển khai ở Sprint 3; Saga/RabbitMQ consumers chỉ bổ sung từ Sprint 5 theo `Saga_Transaction_Flow.md`.

### 3.4 Payment — port 8083

```text
payment/
├── app/
│   ├── api/v1/                # payments.py
│   ├── clients/               # Booking REST client lấy authoritative amount
│   ├── core/                  # config, database, redis
│   ├── gateways/              # VNPay, MoMo và Mock adapters
│   ├── models/                # Payment, PaymentTransaction
│   ├── repositories/          # Payment persistence và idempotency
│   ├── schemas/
│   ├── services/              # Payment và signature rules
│   └── main.py
└── tests/
```

Payment sở hữu `payment_db`. Giá tiền phải lấy từ Booking; callback/refund chưa triển khai phải trả `501`, không trả thành công giả.

### 3.5 Loyalty & Voucher — port 8084

```text
loyalty_voucher/
├── app/
│   ├── api/internal.py
│   ├── api/v1/                # loyalty, vouchers, tier_rules
│   ├── core/                  # config, database
│   ├── models/                # LoyaltyMember, Voucher, TierRule
│   ├── repositories/
│   ├── schemas/
│   ├── services/              # Point, voucher và tier rules
│   └── main.py
└── tests/
```

Loyalty sở hữu `loyalty_db`; không đọc trực tiếp Booking hoặc Flight database.

### 3.6 Analytics & Reporting — port 8086

```text
analytics_reporting/
├── app/
│   ├── api/v1/                # reports.py
│   ├── core/                  # config, mongodb
│   ├── models/                # MongoDB read models
│   ├── repositories/          # MongoDB report queries
│   ├── schemas/
│   ├── services/              # Dashboard, revenue, load factor
│   └── main.py
└── tests/
```

Sprint 3 chỉ đọc MongoDB seed/read-model. CQRS consumers được triển khai ở Sprint 7, không dựng giả trong Sprint 3.

## 4. Ánh xạ từ bản backend 5 ngôn ngữ

| Bản cũ                                                                           | FastAPI                                           | Trách nhiệm giữ nguyên                                      |
| ---------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| Spring `controller/`, Go controller, Node routes/controllers, Laravel controller | `app/api/v1/`                                   | Validate transport, auth dependency, gọi service, map response |
| Java DTO, Go request/response DTO, Node DTO, Laravel Request/Resource              | `app/schemas/`                                  | Request/response contract                                       |
| Java/Go/Node/Laravel service                                                       | `app/services/`                                 | Business rules và transaction orchestration                    |
| JPA/Laravel/Node/Go repository                                                     | `app/repositories/`                             | Database/Redis access                                           |
| Entity/Eloquent/Mongoose/Go model                                                  | `app/models/`                                   | Persistence model                                               |
| REST/gRPC clients                                                                  | `app/clients/`                                  | Cross-service synchronous calls                                 |
| Laravel payment gateways                                                           | `payment/app/gateways/`                         | Provider-specific signing và URL creation                      |
| Middleware/filter                                                                  | FastAPI dependency hoặc `app/core/security.py` | JWT/RBAC và request context                                    |

Cấu trúc framework được phép khác bản 5 ngôn ngữ. Controller/Pydantic là nguồn duy nhất của REST OpenAPI; error code, business rule, TTL, concurrency và database ownership phải tuân theo SRS/APIs.

## 5. Trách nhiệm các layer

1. `api/`: chỉ xử lý HTTP, validation, auth dependency và response mapping.
2. `services/`: chứa business rules, calculations và local transaction orchestration.
3. `repositories/`: chỉ truy cập database/Redis; không chứa business rules.
4. `models/`: persistence entities/documents thuộc riêng service.
5. `schemas/`: Pydantic DTOs, không phải database models.
6. `clients/`: gọi REST service khác bằng `httpx.AsyncClient`, có timeout và error mapping.

Luồng bắt buộc:

```text
Frontend -> Gateway -> API handler -> Service -> Repository -> Owned database
                                      |
                                      +-> REST client -> Other service API
```

## 6. Shared package

`src/backend/shared/` chỉ được chứa response envelope, exception/error mapping, request ID và kiểu JWT claims. Không đặt tại đây:

- SQLAlchemy `Base`, engine hoặc session dùng chung;
- repository hoặc entity của business service;
- pricing, loyalty, voucher, booking hoặc payment rules;
- client truy cập database của service khác.

Các helper database hiện có trong `src/backend/shared/database/` là phần chuyển tiếp từ skeleton và phải được chuyển về `app/core/` của từng service trước khi hoàn thiện persistence Sprint 3.

## 7. Cổng và data ownership

| Dịch vụ               |       Cổng | Data sở hữu                                             |
| ----------------------- | ----------: | --------------------------------------------------------- |
| API Gateway             |        8080 | Redis rate limit; không sở hữu business data           |
| Flight Catalog          |        8081 | `flight_db`, Redis search cache                         |
| Booking & Seat          |        8082 | `booking_db`, Redis seat locks                          |
| Payment                 |        8083 | `payment_db`, Redis idempotency                         |
| Loyalty & Voucher       |        8084 | `loyalty_db`, loyalty audit collections                 |
| Identity & Notification |        8085 | `identity_db`, refresh tokens, notification collections |
| Analytics & Reporting   |        8086 | MongoDB reporting read-models                             |
| Web Client / Admin      | 3000 / 3001 | Không sở hữu database                                  |

Không service nào được import code nội bộ hoặc truy vấn database của service khác.
