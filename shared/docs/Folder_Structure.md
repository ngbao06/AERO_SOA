# AERO_SOA - Cấu trúc thư mục chuẩn

Cây thư mục này là quy ước kiến trúc cho toàn bộ monorepo. Mọi request đồng bộ đi theo luồng:
`api (route / router) -> middleware -> controller -> service -> repository / model`.

Các thư mục `events`, `grpc`, `config`, `database`, `migrations`, `tests` và `infrastructure` là adapter hoặc phần hỗ trợ của service; chúng không được đưa business logic vào để phá vỡ luồng layer chính.

```text
AERO_SOA/
├── .gitignore                                                   # Quy tắc loại trừ file sinh ra và secret cục bộ
├── README.md                                                    # Hướng dẫn chạy, phát triển và tích hợp hệ thống
├── docker-compose.yml                                           # Compose entrypoint cho toàn bộ hệ thống cục bộ
│
├── frontend/                                                    # Các ứng dụng giao diện người dùng
│   ├── web-client/                                              # React/Vite: đặt vé và hồ sơ khách hàng
│   │   ├── src/
│   │   │   ├── api/                                              # HTTP client gọi API Gateway
│   │   │   ├── components/                                       # SeatSelector, FlightCard, VoucherList
│   │   │   ├── pages/                                            # Home, Flights, Booking, Payment, LoyaltyProfile
│   │   │   └── stores/                                            # Redux Toolkit hoặc Zustand state
│   │   ├── package.json                                          # Dependencies và scripts frontend
│   │   └── Dockerfile                                             # Image build/serve web client
│   └── web-admin/                                                # React/Vite: vận hành và Gate Agent
│       ├── src/
│       │   ├── api/                                               # HTTP client gọi API Gateway
│       │   ├── components/                                        # Thành phần dashboard dùng lại
│       │   ├── pages/                                             # GateAgentDashboard, FlightManager, ReportAnalytics
│       │   └── stores/                                             # State phiên đăng nhập và nghiệp vụ quản trị
│       ├── package.json                                           # Dependencies và scripts frontend
│       └── Dockerfile                                              # Image build/serve web admin
│
├── gateway/                                                      # Cổng vào tập trung
│   └── api-gateway/                                               # Nginx reverse proxy và JWT pre-check
│       ├── nginx.conf                                             # Định tuyến đến các backend service
│       └── Dockerfile                                              # Image API Gateway
│
├── backend/                                                      # Sáu bounded context backend
│   ├── flight-catalog-service/                                   # Go + Gin: Flight & Catalog
│   │   ├── cmd/server/                                            # Bootstrap, config và dependency injection
│   │   ├── internal/
│   │   │   ├── router/                                            # Khai báo Gin routes và gắn middleware/controller
│   │   │   ├── middleware/                                        # Gin HandlerFunc: JWT, RBAC, logging, recovery
│   │   │   ├── controller/                                        # Bind/validate DTO và format response
│   │   │   │   ├── airport/                                       # CRUD và trạng thái sân bay
│   │   │   │   ├── airline/                                       # Quản lý hãng bay
│   │   │   │   ├── plane/                                         # Tàu bay, sơ đồ khoang và sức chứa
│   │   │   │   └── flight/                                        # Tìm kiếm, lịch trình và trạng thái chuyến bay
│   │   │   ├── service/                                           # Luật nghiệp vụ và điều phối use case
│   │   │   │   ├── airport/                                       # Validate IATA/ICAO và bảo trì sân bay
│   │   │   │   ├── airline/                                       # Kiểm tra thẩm quyền khai thác
│   │   │   │   ├── plane/                                         # Kiểm tra cấu hình và sức chứa
│   │   │   │   └── flight/                                        # Tra cứu, DEPARTED và phát event
│   │   │   ├── repository/                                        # Data access, không chứa business rule
│   │   │   │   ├── postgres/                                      # PostgreSQL flight_db
│   │   │   │   │   └── migrations/                                # Phiên bản schema danh mục/lịch bay
│   │   │   │   └── redis/                                         # Cache tìm kiếm TTL 60-120 giây
│   │   │   ├── model/                                             # Struct Flight, Airport, Plane
│   │   │   ├── dto/                                               # Request/response DTO và envelope chuẩn
│   │   │   │   ├── request/                                       # DTO input tìm kiếm và đổi trạng thái
│   │   │   │   └── response/                                      # DTO output danh mục và chuyến bay
│   │   │   ├── grpc/                                              # Server gRPC nội bộ cho Booking
│   │   │   │   ├── pb/                                            # Protobuf generated interfaces
│   │   │   │   └── server/                                        # VerifyFlightStatusRPC
│   │   │   ├── events/                                            # RabbitMQ publisher/consumer và DLQ
│   │   │   │   ├── publisher/                                     # FlightDeparted, FlightStatusChanged
│   │   │   │   └── consumer/                                      # Consumer event/DLQ
│   │   │   └── config/                                            # Environment và connection pools
│   │   ├── pkg/                                                   # Helper nội bộ phạm vi service
│   │   ├── test/                                                  # Unit và integration test/Testcontainers
│   │   ├── go.mod                                                 # Go module, dùng github.com/gin-gonic/gin
│   │   ├── go.sum                                                 # Go dependency checksums
│   │   ├── Dockerfile                                              # Image flight service
│   │   └── README.md                                               # Hướng dẫn service
│   │
│   ├── booking-seat-service/                                     # Java Spring Boot: Booking & Seat
│   │   ├── src/main/java/com/aerosoa/booking/
│   │   │   ├── config/                                            # Spring, RabbitMQ, Redis và gRPC config
│   │   │   ├── controller/                                        # REST controllers, gồm command/query method
│   │   │   ├── middleware/                                        # Filter/Interceptor: JWT, RBAC, correlation ID
│   │   │   ├── service/                                           # Business logic và orchestration
│   │   │   │   ├── booking/                                       # Tạo booking, xuất vé và PNR
│   │   │   │   ├── seat/                                          # Seat lock, race condition và overbooking
│   │   │   │   ├── upgrade/                                       # Gate Agent/Admin nâng hạng ghế
│   │   │   │   └── saga/                                          # Saga orchestrator, state và compensation
│   │   │   │       ├── orchestrator/                              # LockSeat -> Voucher -> Pay -> Issue -> Points
│   │   │   │       ├── state/                                     # Saga state trong MongoDB
│   │   │   │       └── compensator/                               # Release seat, refund, restore voucher
│   │   │   ├── repository/                                        # Spring Data/JPA và Redis repositories
│   │   │   │   ├── postgres/                                      # booking_db repositories
│   │   │   │   └── redis/                                         # Redlock TTL 300 giây và Lua release
│   │   │   ├── model/                                             # Booking, Seat, Ticket và persistence model
│   │   │   ├── dto/                                               # Request/response DTO và mapper
│   │   │   ├── grpc/client/                                       # Client gọi Flight Catalog
│   │   │   ├── events/                                            # RabbitMQ publisher/listener
│   │   │   │   ├── publisher/                                     # BookingInitiated, SeatLocked, TicketIssued
│   │   │   │   └── listener/                                      # PaymentCompleted, PaymentFailed, FlightDeparted
│   │   │   ├── scheduler/                                         # Đối soát booking PENDING quá TTL
│   │   │   └── exception/                                         # GlobalExceptionHandler và exceptions
│   │   ├── src/main/resources/                                   # application.yml và Flyway migrations
│   │   ├── src/test/java/com/aerosoa/booking/                    # Unit/integration Saga và seat lock tests
│   │   ├── pom.xml                                                # Maven dependencies và build
│   │   ├── Dockerfile                                              # Image booking service
│   │   └── README.md                                               # Hướng dẫn service
│   │
│   ├── payment-service/                                          # PHP Laravel: Payment
│   │   ├── routes/
│   │   │   └── api.php                                             # API route và middleware chain
│   │   ├── app/
│   │   │   ├── Http/Middleware/                                   # JWT, webhook signature và idempotency
│   │   │   ├── Http/Controllers/                                  # Payment, callback IPN và refund controller
│   │   │   ├── Http/Requests/                                     # Validate request và fixed-price input
│   │   │   ├── Services/                                           # Payment business logic và compensation
│   │   │   │   ├── Payment/                                       # Adapter VNPAY/MoMo
│   │   │   │   ├── Saga/                                          # RefundPaymentAction
│   │   │   │   └── Security/                                      # Idempotency-Key TTL 24 giờ
│   │   │   ├── Repositories/                                      # Data access abstraction
│   │   │   │   ├── Contracts/                                     # Repository interfaces
│   │   │   │   ├── Postgres/                                      # Eloquent payment_db access
│   │   │   │   └── Redis/                                         # Idempotency key storage
│   │   │   ├── Models/                                            # Payment và TransactionAudit models
│   │   │   ├── Events/                                            # PaymentSucceeded và PaymentFailed
│   │   │   ├── Listeners/                                         # Đẩy domain event ra RabbitMQ
│   │   │   └── Jobs/                                              # Job hủy payment sau TTL 5 phút
│   │   ├── database/migrations/                                  # Schema payments và audit
│   │   ├── config/                                                # Credentials gateway và queue worker
│   │   ├── tests/                                                 # Unit idempotency và IPN feature test
│   │   ├── composer.json                                          # PHP dependencies
│   │   ├── Dockerfile                                              # Image payment service
│   │   └── README.md                                               # Hướng dẫn service
│   │
│   ├── loyalty-voucher-service/                                  # C# ASP.NET Core: Loyalty & Voucher
│   │   ├── Controllers/                                           # Web API controllers, chỉ điều phối request
│   │   ├── Middlewares/                                           # JWT, RBAC, exception và correlation ID
│   │   ├── Services/                                              # Tier, points, voucher và Saga business logic
│   │   ├── Repositories/                                          # EF Core/Mongo data access
│   │   │   ├── Postgres/                                          # loyalty_db và migrations
│   │   │   └── Mongo/                                             # Immutable mileage audit ledger
│   │   ├── Models/                                                # MemberProfile, Voucher, TierRule và entities
│   │   ├── Dtos/                                                  # Request/response DTO và mapping
│   │   ├── Messaging/                                             # MassTransit/RabbitMQ adapters
│   │   │   ├── Consumers/                                         # UserRegistered, FlightCompleted
│   │   │   └── Publishers/                                        # VoucherApplied, TierUpgraded
│   │   ├── Migrations/                                            # EF Core schema migrations
│   │   ├── tests/                                                 # Unit tier và integration voucher tests
│   │   ├── appsettings.json                                       # Cấu hình runtime không chứa secret
│   │   ├── LoyaltyVoucherService.csproj                           # .NET dependencies và build
│   │   ├── Dockerfile                                              # Image loyalty service
│   │   └── README.md                                               # Hướng dẫn service
│   │
│   ├── identity-notification-service/                             # Node.js/Express: Identity & Notification
│   │   ├── src/
│   │   │   ├── routes/                                            # Express routes và route composition
│   │   │   ├── middlewares/                                       # JWT, RBAC, validation và error handler
│   │   │   ├── controllers/                                       # Auth, token và user controllers
│   │   │   ├── services/                                          # Auth, notification và RBAC business logic
│   │   │   │   ├── auth/                                          # JWT access/refresh và OAuth
│   │   │   │   ├── notification/                                  # Email, PDF e-ticket, SMS OTP, WebSocket
│   │   │   │   └── rbac/                                          # Passenger, Gate Agent, Admin rules
│   │   │   ├── repositories/                                      # PostgreSQL/Mongo/Redis data access
│   │   │   │   ├── user/                                          # identity_db user và roles
│   │   │   │   ├── notification/                                  # notification_logs và templates
│   │   │   │   └── token/                                         # Refresh whitelist và blacklist
│   │   │   ├── models/                                            # Sequelize và Mongoose models
│   │   │   ├── dto/                                               # Joi/Zod request/response schemas
│   │   │   ├── events/                                            # RabbitMQ consumers/publishers
│   │   │   │   ├── consumers/                                     # TicketIssued -> gửi e-ticket
│   │   │   │   └── publishers/                                    # UserRegistered -> Loyalty
│   │   │   ├── config/                                            # Environment và connection setup
│   │   │   ├── migrations/                                        # PostgreSQL schema migrations
│   │   │   └── server.js                                          # Express/Socket.io bootstrap
│   │   ├── tests/                                                 # Auth token và login integration tests
│   │   ├── package.json                                           # Node dependencies và scripts
│   │   ├── Dockerfile                                              # Image identity service
│   │   └── README.md                                               # Hướng dẫn service
│   │
│   └── analytics-reporting-service/                               # Python FastAPI: Analytics & Reporting
│       ├── app/
│       │   ├── api/v1/routes/                                     # APIRouter và route registration
│       │   ├── middlewares/                                       # JWT/RBAC Admin, logging và error handling
│       │   ├── controllers/                                       # Handler mỏng: nhận request, gọi service
│       │   ├── services/                                          # Doanh thu, load factor, custom range
│       │   ├── repositories/                                      # MongoDB read-model/snapshot access
│       │   │   └── mongo/                                         # reporting_db repositories
│       │   ├── models/                                            # Pydantic request/response/read models
│       │   ├── events/                                            # RabbitMQ read-model builders
│       │   │   └── consumers/                                     # TicketIssued, PaymentCompleted
│       │   └── core/                                              # Pydantic Settings, logging và app config
│       ├── tests/                                                 # Unit load factor và API tests
│       ├── requirements.txt                                       # Python dependencies
│       ├── Dockerfile                                              # Image analytics service
│       └── README.md                                               # Hướng dẫn service
│
├── shared/                                                        # Hợp đồng dùng chung, không chứa business logic
│   ├── contracts/                                                 # OpenAPI, Protobuf và event contracts
│   │   ├── events/                                                # JSON schema cho Saga/RabbitMQ events
│   │   │   ├── envelope.json                                      # Envelope chung: eventVersion, correlation và causation
│   │   │   ├── saga-messages.json                                 # Registry version 1 cho toàn bộ Saga commands/events
│   │   │   ├── booking-created.json
│   │   │   ├── payment-completed.json
│   │   │   └── payment-failed.json
│   │   ├── README.md                                              # Quy ước validate, versioning và consumer contract
│   │   ├── flight_contract.yaml                                   # Flight API contract
│   │   ├── flight_contract.proto                                  # Flight gRPC contract cho Booking Service
│   │   ├── booking_contract.yaml                                  # Booking/seat API contract
│   │   └── loyalty_contract.yaml                                  # Loyalty/voucher API contract
│   └── docs/                                                      # SRS, API, database và Saga design docs
│       ├── SRS.md                                                 # Business requirements
│       ├── APIs.md                                                # API specification
│       ├── Database_Design.md                                     # Polyglot persistence design
│       ├── Saga_Transaction_Flow.md                               # Orchestration và compensation flow
│       └── Folder_Structure.md                                    # Tài liệu cây thư mục này
│
└── infrastructure/                                               # Hạ tầng dùng chung và local runtime
    ├── docker-compose.yml                                         # Compose override/cấu hình hạ tầng
    ├── nginx/                                                     # Gateway config dự phòng
    │   └── default.conf
    ├── message-broker/                                            # RabbitMQ exchanges, queues, DLQ
    │   ├── definitions.json
    │   └── rabbitmq.conf
    └── init-db/                                                    # Schema riêng từng database
        ├── 00_init-roles.sh                                      # init user cho từng service
        ├── 01_flight_db.sql                                       # flight_db
        ├── 02_booking_db.sql                                      # booking_db
        ├── 03_loyalty_db.sql                                     # loyalty_db
        ├── 04_identity_db.sql                                     # identity_db
        ├── 05_payment_db.sql                                      # payment_db
        └── 06_init-mongo.js                                      # init mongo db
```

## Quy ước luồng code

- `api`: Chỉ khai báo route/router, bind endpoint và gắn middleware; không xử lý nghiệp vụ.
- `middleware`: Xác thực JWT, RBAC, validation, logging, correlation ID và xử lý lỗi xuyên suốt request.
- `controller`: Nhận DTO, gọi một service use case và trả REST response envelope thống nhất.
- `service`: Nơi duy nhất xử lý business rule, transaction, Saga orchestration và compensation.
- `repository`: Chỉ truy cập database/cache; mỗi service giữ database riêng, không query chéo service.
- `model`/`entity`: Mô hình persistence của chính service; `dto` là hợp đồng HTTP, không dùng thay model.
- `events`, `grpc`, `Messaging`: Adapter giao tiếp liên service. RabbitMQ dùng event bất đồng bộ; gRPC/REST dùng gọi đồng bộ.
- `config`: Chỉ đọc cấu hình và khởi tạo dependency, không chứa business rule.

Các đặc tính bắt buộc vẫn được giữ nguyên: RabbitMQ events và DLQ, gRPC nội bộ, PostgreSQL/MongoDB/Redis theo bounded context, Redis cache/Redlock/idempotency, JWT/RBAC, Saga compensation, fixed-price payment và immutable audit ledger.
