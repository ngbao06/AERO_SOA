# KẾ HOẠCH TỔNG THỂ DỰ ÁN AERO_SOA (PROJECT PLAN)
## Hệ Thống Đặt Vé Máy Bay Phân Tán Đa Ngôn Ngữ (Polyglot Microservices Architecture)

- **Phiên bản:** 1.0.0
- **Ngày ban hành:** 16/09/2026
- **Tác giả:** Senior Software Architect & Tech Lead
- **Áp dụng cho:** Toàn bộ thành viên đội dự án AERO_SOA (5 Thành viên)
- **Tài liệu tham chiếu chuẩn:**
  - `AI_RULES.md`
  - `shared/docs/SRS.md`
  - `shared/docs/Database_Design.md`
  - `shared/docs/APIs.md`
  - `shared/docs/Saga_Transaction_Flow.md`
  - `shared/docs/Folder_Structure.md`
  - `shared/docs/Git_Commit_Convention.md`

---

## 1. GIỚI THIỆU TỔNG QUAN & CHIẾN LƯỢC TIẾP CẬN

### 1.1. Bối cảnh & Tuyên bố Sứ mệnh Hệ thống
AERO_SOA là hệ thống đặt vé máy bay trực tuyến chịu tải cao, tuân thủ chặt chẽ kiến trúc **Microservices Polyglot** kết hợp **Domain-Driven Design (DDD)** và **Event-Driven Architecture (EDA)**. Hệ thống bao gồm 6 microservices backend độc lập, 1 cổng API Gateway tập trung, và 2 ứng dụng Frontend (Client & Admin).

Dự án được xây dựng bởi đội ngũ 5 sinh viên năm 3 (Học kỳ 1) trong khuôn khổ môn học Kiến trúc Phần mềm Hướng Dịch vụ (SOA/Microservices). Điểm cốt lõi là giải quyết trọn vẹn bài toán **Giao dịch Phân tán (Distributed Transactions)** thông qua mô hình **Saga Orchestration** mà không dùng Two-Phase Commit (2PC), đảm bảo tính nhất quán cuối cùng (Eventual Consistency), chống bán vé trùng (Overbooking) bằng Redis Redlock, và xử lý bất đồng bộ qua RabbitMQ.

```mermaid
graph TD
    Client[Web Client - React/Vite] --> Gateway[Nginx API Gateway :80]
    Admin[Web Admin - React/Vite] --> Gateway
    
    Gateway --> Identity[Identity & Notification :3000 Node.js]
    Gateway --> Flight[Flight Catalog :8080 Go Gin]
    Gateway --> Booking[Booking & Seat :8081 Java Spring Boot]
    Gateway --> Payment[Payment :8082 PHP Laravel]
    Gateway --> Loyalty[Loyalty & Voucher :5000 C# .NET]
    Gateway --> Analytics[Analytics Reporting :8000 Python FastAPI]

    Booking -- gRPC :50051 --> Flight
    Booking -- Saga Events/Commands --> RabbitMQ[(RabbitMQ Message Broker)]
    RabbitMQ --> Payment
    RabbitMQ --> Loyalty
    RabbitMQ --> Identity
    RabbitMQ --> Analytics
```

---

### 1.2. Phân công Vai trò & Quyền sở hữu (Ownership Matrix)

| Thành viên | Vai trò Kỹ thuật | Service / Module phụ trách | Tech Stack & CSDL Sở hữu |
| :--- | :--- | :--- | :--- |
| **Thành viên 1 (Leader)** | Architect, DevOps & Frontend Lead | `identity-notification-service`, `gateway`, `frontend` (web-client, web-admin) | Node.js (Express), React (Vite), Nginx, PostgreSQL (`identity_db`), MongoDB (`notification_logs`), Redis |
| **Thành viên 2** | Core Backend & Distributed Systems Lead | `booking-seat-service` (Saga Orchestrator trung tâm) | Java (Spring Boot 3), PostgreSQL (`booking_db`), MongoDB (`saga_instance_states`), Redis Redlock |
| **Thành viên 3** | High-Performance Backend Engineer | `flight-catalog-service` | Go (Gin Framework), gRPC Server, PostgreSQL (`flight_db`), Redis Cache |
| **Thành viên 4** | Financial & Transaction Engineer | `payment-service` | PHP (Laravel 11), PostgreSQL (`payment_db`), Redis Idempotency, VNPay/MoMo Sandboxes |
| **Thành viên 5** | Loyalty & Business Intelligence Engineer | `loyalty-voucher-service` & `analytics-reporting-service` | C# (.NET 8 Core), Python (FastAPI), PostgreSQL (`loyalty_db`), MongoDB (`loyalty_audit`, `reporting_db`) |

---

### 1.3. Hai Trụ Cột Chiến Lược

#### Trụ cột 1: Contract-First (Giao ước trước, Mã nguồn sau)
Trong kiến trúc Microservices đa ngôn ngữ (Polyglot), rủi ro lớn nhất là **phá vỡ tương thích (breaking changes)** giữa các service phát triển độc lập. 
- Mọi định dạng trao đổi dữ liệu (OpenAPI/Swagger YAML cho REST, Protobuf `.proto` cho gRPC, JSON Schema cho RabbitMQ Events) đều được định nghĩa, kiểm duyệt và đóng băng tại thư mục `shared/contracts/` **trước khi viết bất kỳ dòng mã logic nào**.
- Các thành viên code dựa trên Schema cố định; việc mock API có thể tiến hành ngay lập tức, giúp Frontend và các Service tiêu thụ không bị block phụ thuộc lẫn nhau.

#### Trụ cột 2: Infrastructure-First (Hạ tầng sẵn sàng, Tích hợp liên tục)
- Hạ tầng cốt lõi (PostgreSQL instances, MongoDB, Redis, RabbitMQ, Nginx) được chuẩn hóa ngay trong Tuần 1 thông qua `infrastructure/docker-compose.yml`.
- Quy tắc vàng: *"Nếu code không chạy được bên trong Docker container với network biệt lập của hệ thống, code đó coi như chưa hoàn thành."* Loại bỏ triệt để vấn đề "nó chạy tốt trên máy của tôi".

---

### 1.4. Cam kết Khối lượng & Nguyên tắc Làm việc Nhóm

- **Định mức thời gian:** Mỗi thành viên cam kết dành **10 – 12 giờ/tuần** cho dự án. Khối lượng được chia nhỏ thành các task 2-3 giờ, bảo đảm không bị dồn việc vào cuối tuần hoặc ảnh hưởng tới các môn học khác.
- **Quy trình Git & Nhánh (Git Feature-Branch Workflow):**
  - Nhánh bảo vệ: `main` (Production-ready, chỉ merge khi có release tag), `develop` (Tích hợp staging).
  - Nhánh tính năng: `feature/<service-name>/<short-description>` (Ví dụ: `feature/booking/redlock-seat`).
  - Quy ước commit: Bắt buộc tuân thủ `shared/docs/Git_Commit_Convention.md` (chuẩn Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
- **Quy chuẩn Code Review & Pull Request (PR):**
  - Mọi PR vào `develop` bắt buộc phải có ít nhất **1 approval** từ Leader hoặc chủ sở hữu service liên đới trực tiếp.
  - Mỗi PR phải đính kèm minh chứng: Kết quả chạy Unit Test / Postman / cURL log chạy thành công trong local Docker.
- **Nhịp sinh hoạt & Đồng bộ (Agile Cadence):**
  - **Daily Async Standup (10:00 tối mỗi ngày qua Discord/Telegram):** Trả lời 3 câu: (1) Hôm nay đã làm gì? (2) Ngày mai sẽ làm gì? (3) Đang bị block chỗ nào?
  - **Weekly Sprint Sync (Chủ nhật, 20:00 - 21:30):** Demo tính năng tuần, nghiệm thu tiêu chí Definition of Done (DoD), retrospect và unblock rủi ro cho tuần tiếp theo.

---

## 2. KẾ HOẠCH CHI TIẾT TỪ TUẦN 1 ĐẾN TUẦN 9

```mermaid
gantt
    title LỘ TRÌNH DỰ ÁN AERO_SOA (9 TUẦN)
    dateFormat  YYYY-MM-DD
    section Giai đoạn 1: Nền tảng
    Tuần 1 - Contract & Infra              :w1, 2026-09-21, 7d
    Tuần 2 - DB & CRUD Skeleton            :w2, after w1, 7d
    section Giai đoạn 2: Lõi Nghiệp vụ
    Tuần 3 - Internal Logic & Redlock      :w3, after w2, 7d
    Tuần 4 - gRPC & Payment Mock           :w4, after w3, 7d
    section Giai đoạn 3: Phân tán & Tích hợp
    Tuần 5 - Saga Orchestration & RabbitMQ :w5, after w4, 7d
    Tuần 6 - Compensations & Gateway Nginx :w6, after w5, 7d
    section Giai đoạn 4: Hoàn thiện
    Tuần 7 - Analytics CQRS & E2E Test     :w7, after w6, 7d
    Tuần 8 - Docker Compose & Code Freeze  :w8, after w7, 7d
    Tuần 9 - Buffer, Demo Video & Slides   :w9, after w8, 7d
```

---

### TUẦN 1: CONTRACT & INFRASTRUCTURE (NỀN MÓNG & HẠ TẦNG CỐT LÕI)

> **Mục tiêu tuần (Weekly Goal):**  
> Dựng hoàn chỉnh hạ tầng Docker Compose cho các dịch vụ nền (PostgreSQL đa database, MongoDB, Redis, RabbitMQ Management, Nginx Proxy). Đóng băng toàn bộ Contract (OpenAPI REST, gRPC Protobuf, RabbitMQ Event Schemas) và khung thư mục Monorepo cho 6 dịch vụ backend cùng 2 frontend.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Chạy lệnh `docker compose -f infrastructure/docker-compose.yml up -d` khởi động thành công 100% các container hạ tầng (Postgres, Mongo, Redis, RabbitMQ) mà không báo lỗi volume/port.  
> 2. Toàn bộ các file contract trong `shared/contracts/` được validate cú pháp hợp lệ (linting pass, không lỗi schema syntax).  
> 3. Các thành viên clone repo, cài đặt dependencies cục bộ của ngôn ngữ mình phụ trách và chạy được file bootstrap "Hello World" service có kết nối kiểm tra ping tới DB/Broker tương ứng.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Cấu hình `infrastructure/docker-compose.yml` (Port mapping, Network `aero-network`, Volumes).<br>- Viết init script `init-databases.sql` tạo 5 DB vật lý riêng biệt trên cụm PostgreSQL (`identity_db`, `booking_db`, `flight_db`, `payment_db`, `loyalty_db`).<br>- Dựng khung dự án `identity-notification-service` (Node.js/Express, TypeScript/ESM).<br>- Khởi tạo khung 2 ứng dụng React Vite (`frontend/web-client` và `frontend/web-admin`). | - File `infrastructure/docker-compose.yml` hoàn chỉnh.<br>- File `infrastructure/scripts/init-databases.sql`.<br>- 2 project frontend build pass `npm run build`.<br>- Service `identity-notification` phản hồi HTTP GET `/health` trả về status 200 OK. |
| **TV2 (Booking)** | - Rà soát và hoàn thiện đặc tả `shared/contracts/booking_contract.yaml` (REST) và `shared/contracts/events/saga-messages.json`.<br>- Khởi tạo khung dự án Spring Boot 3 (`backend/booking-seat-service`) với Maven/Gradle.<br>- Tích hợp dependencies: Spring Data JPA, Spring Data MongoDB, Spring Data Redis, Spring RabbitMQ. | - Dự án `booking-seat-service` compile sạch sẽ (`mvn clean compile` hoặc `./gradlew build`).<br>- Endpoint `GET /actuator/health` hoạt động.<br>- File schema `saga-messages.json` chuẩn hóa 100% payload cho các bước Saga. |
| **TV3 (Flight)** | - Soạn thảo và đóng băng file `shared/contracts/flight_contract.proto` cho giao tiếp gRPC.<br>- Hoàn thiện đặc tả `shared/contracts/flight_contract.yaml` cho REST APIs.<br>- Khởi tạo khung dự án Go Gin (`backend/flight-catalog-service`), cấu hình `go.mod`.<br>- Cài đặt `protoc-gen-go` & `protoc-gen-go-grpc` và viết script generate code Go từ Protobuf. | - File `shared/contracts/flight_contract.proto` chuẩn syntax Proto3.<br>- Khung thư mục Go chuẩn Layered Architecture (`cmd/`, `internal/handler/`, `internal/service/`, `internal/repository/`).<br>- Lệnh `go run cmd/server/main.go` chạy thành công endpoint `/health`. |
| **TV4 (Payment)** | - Khởi tạo khung dự án Laravel 11 (`backend/payment-service`) chế độ API-only.<br>- Cấu hình `.env.example` chuẩn bị cho kết nối PostgreSQL, Redis và RabbitMQ.<br>- Nghiên cứu tài liệu Sandbox VNPay & MoMo API, phác thảo DTO thanh toán trong `shared/contracts/payment_contract.yaml`. | - Dự án Laravel khởi động thành công qua `php artisan serve` hoặc Docker.<br>- Endpoint `GET /api/v1/health` trả về JSON `{"status": "ok"}`.<br>- Tài liệu phác thảo tham số IPN/Callback cho cổng thanh toán sandbox. |
| **TV5 (Loyalty & Analytics)** | - Khởi tạo dự án ASP.NET Core 8 Web API (`backend/loyalty-voucher-service`).<br>- Khởi tạo dự án Python FastAPI (`backend/analytics-reporting-service`), thiết lập `requirements.txt` / `poetry`.<br>- Hoàn thiện đặc tả `shared/contracts/loyalty_contract.yaml`. | - Project C# build thành công `dotnet build`, Swagger UI hiển thị tại `/swagger`.<br>- FastAPI chạy thành công `uvicorn main:app`, OpenAPI Docs hiển thị tại `/docs`.<br>- File `shared/contracts/loyalty_contract.yaml` hoàn tất. |

---

### TUẦN 2: CƠ SỞ DỮ LIỆU & CRUD SKELETON (POLYGLOT DATA MODELS)

> **Mục tiêu tuần (Weekly Goal):**  
> Hiện thực hóa mô hình dữ liệu vật lý theo đúng Bounded Context tại `shared/docs/Database_Design.md`. Chạy migrations, nạp dữ liệu mẫu (Seed Data) và hoàn thiện các API CRUD cơ bản để các service có dữ liệu độc lập sẵn sàng cho tương tác.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Toàn bộ bảng PostgreSQL, collection MongoDB, và Redis schema được khởi tạo chính xác theo tài liệu thiết kế qua cơ chế Migration tự động của từng framework (Flyway/Liquibase, GORM, Laravel Migration, EF Core, Prisma/TypeORM/Mongoose).  
> 2. Có script seed data cho mỗi DB (tối thiểu: 5 sân bay, 10 chuyến bay, 20 sơ đồ ghế, 3 tài khoản user mẫu với các role: `CUSTOMER`, `ADMIN`, `GATE_AGENT`).  
> 3. Các API CRUD cơ bản test pass thông qua Postman Collection dùng chung của nhóm.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Viết migration cho `identity_db` (Bảng `users`, `user_profiles`, `roles`).<br>- Xây dựng chức năng Register / Login cơ bản, sinh JWT Token chứa claims (`userId`, `role`, `email`).<br>- Khởi tạo collection `notification_logs` trong MongoDB với Mongoose.<br>- Dựng giao diện trang Login, Register, Header/Navigation trên `frontend/web-client`. | - Migration script khởi tạo bảng User và nạp tài khoản admin mẫu.<br>- API `POST /api/v1/auth/register`, `POST /api/v1/auth/login` chạy tốt.<br>- UI Web Client có form đăng nhập/đăng ký có validate form. |
| **TV2 (Booking)** | - Viết JPA Entities & Spring Data Repositories cho `booking_db` (Bảng `bookings`, `tickets`, `passengers`).<br>- Cấu hình Mongo Repository cho collection `saga_instance_states`.<br>- Viết API CRUD cơ bản cho Booking: `GET /api/v1/bookings/{id}`, `GET /api/v1/bookings/my-bookings`.<br>- Viết script nạp dữ liệu vé mẫu vào PostgreSQL. | - Bộ Migration script (Flyway hoặc `schema.sql`) tạo bảng `bookings`, `tickets`, `passengers`.<br>- Model Entity Java có đầy đủ validation annotations.<br>- Unit test cho JPA Repositories đạt độ phủ > 70%. |
| **TV3 (Flight)** | - Viết SQL Migration hoặc GORM AutoMigrate cho `flight_db` (Bảng `airports`, `airplanes`, `flights`, `seats`).<br>- Viết seeder nạp danh mục: Sân bay (SGN, HAN, DAD...), máy bay (A321, B787), sơ đồ 180 ghế/chuyến bay.<br>- Xây dựng REST API: `GET /api/v1/airports`, `GET /api/v1/flights` (tìm chuyến bay theo ngày & chặng bay), `GET /api/v1/flights/{id}/seats`. | - Migration files tạo trọn vẹn 4 bảng trong `flight_db`.<br>- File `seeds/seed.sql` hoặc seeder Go nạp đủ dữ liệu mẫu.<br>- Postman collection test các API tìm kiếm chuyến bay và lấy sơ đồ ghế trả về JSON chuẩn. |
| **TV4 (Payment)** | - Viết Laravel Migrations cho `payment_db` (Bảng `payments`, `payment_transactions`, `refunds`).<br>- Khởi tạo Eloquent Models, Form Requests, và API Resources.<br>- Xây dựng API nội bộ: `GET /api/v1/payments/{id}`, `GET /api/v1/payments/booking/{bookingId}`.<br>- Viết seeder dữ liệu giao dịch mẫu. | - Thư mục `database/migrations/` chứa đầy đủ bảng thanh toán.<br>- Seed data nạp trạng thái giao dịch mẫu (`PENDING`, `COMPLETED`, `FAILED`).<br>- Postman test CRUD thanh toán trả về đúng HTTP Status Codes (200, 201, 404). |
| **TV5 (Loyalty & Analytics)** | - Viết EF Core Migrations cho `loyalty_db` (Bảng `memberships`, `vouchers`, `loyalty_points`).<br>- Cấu hình kết nối Mongo Driver cho C# (Audit log) và Python FastAPI (`reporting_db`).<br>- Xây dựng API: `GET /api/v1/loyalty/profile/{userId}`, `GET /api/v1/vouchers/valid`.<br>- Viết script nạp 5 mã voucher giảm giá mẫu (10%, 20%, cố định 100k). | - Migration EF Core sinh đầy đủ bảng trong `loyalty_db`.<br>- API tra cứu điểm và danh sách voucher khả dụng hoạt động chính xác.<br>- FastAPI khởi tạo kết nối sẵn sàng tới MongoDB `reporting_db`. |

---

### TUẦN 3: INTERNAL LOGIC, DISTRIBUTED LOCK & TOKEN SECURITY

> **Mục tiêu tuần (Weekly Goal):**  
> Cài đặt toàn bộ logic nghiệp vụ nội bộ cốt lõi tại từng service: Thuật toán khóa ghế phân tán (Redis Redlock 5 phút) chống overbooking; Cơ chế bảo mật JWT xác thực và phân quyền; Caching tìm kiếm chuyến bay với Redis; Hashing chữ ký số cổng thanh toán; Thuật toán phân hạng hội viên Loyalty.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Kiểm thử kịch bản tranh chấp ghế (Concurrency Test): 2 request đồng thời đặt cùng 1 ghế trên 1 chuyến bay $\rightarrow$ duy nhất 1 request chiếm được lock (HTTP 200/201), request thứ hai nhận lỗi `409 Conflict` (Seat already locked).  
> 2. JWT Access Token xác thực đúng hạn và Refresh Token hoạt động chuẩn; token bị thu hồi được đưa vào Redis Blacklist.  
> 3. Cache Redis tại Flight Catalog giảm độ trễ truy vấn danh sách chuyến bay xuống dưới 20ms đối với cache hit.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Hoàn thiện cơ chế Authentication & Authorization: JWT Access Token (15m), Refresh Token (7d lưu Redis).<br>- Viết Middleware xác thực JWT cho Node.js, hỗ trợ trích xuất claims `userId`, `roles`.<br>- Viết API `POST /api/v1/auth/refresh-token` và `POST /api/v1/auth/logout` (thu hồi token qua Redis Blacklist).<br>- Thiết kế giao diện UI tìm kiếm chuyến bay (Flight Search Form: Điểm đi, Điểm đến, Ngày đi, Khứ hồi). | - Service `identity-notification` có bảo vệ endpoint bằng Middleware.<br>- Blacklist Redis hoạt động ngăn token cũ tái sử dụng.<br>- Màn hình giao diện tìm kiếm chuyến bay trên `web-client` với input autocompletion sân bay. |
| **TV2 (Booking)** | - Tích hợp thư viện Redisson (Java) cài đặt thuật toán **Distributed Lock (Redlock)** trên Redis.<br>- Cài đặt logic khóa ghế tạm thời với TTL 5 phút (300 giây) theo key `lock:seat:{flightId}:{seatNumber}`.<br>- Xây dựng API: `POST /api/v1/bookings/initiate` thực hiện: Xác thực yêu cầu $\rightarrow$ Cố gắng giành Redlock trên danh sách ghế $\rightarrow$ Lưu trạng thái PENDING vào PostgreSQL nếu thành công.<br>- Xử lý cơ chế giải phóng Lock (unlock) an toàn bằng Lua Script (chỉ người sở hữu token mới có quyền mở khóa). | - Class `SeatLockManager` sử dụng Redisson/Lua scripts.<br>- API `POST /api/v1/bookings/initiate` pass test giữ ghế.<br>- Test script (JMeter hoặc k6 đơn giản) chứng minh khả năng chặn race condition khi 2 luồng tranh ghế. |
| **TV3 (Flight)** | - Tích hợp Redis Client trong Go (`go-redis/v9`).<br>- Cài đặt cơ chế Caching kết quả tìm kiếm chuyến bay (`flight:search:{origin}:{dest}:{date}`) với TTL 60-120 giây.<br>- Cài đặt cơ chế Cache Invalidation khi Admin cập nhật thông tin chuyến bay (`PUT /api/v1/flights/{id}`).<br>- Xây dựng API quản trị: Tạo lịch bay, đổi trạng thái chuyến bay (`SCHEDULED`, `DELAYED`, `CANCELLED`). | - Package cache trong Go có hàm `GetOrSet` tối ưu.<br>- Benchmark log thể hiện tốc độ query giảm từ 150ms (PostgreSQL) xuống <10ms (Redis Cache hit).<br>- Bộ API quản lý chuyến bay cho Admin. |
| **TV4 (Payment)** | - Viết Service xử lý thuật toán tạo chuỗi mã hóa HmacSHA512 để sinh URL thanh toán VNPay Sandbox.<br>- Viết Service tạo chữ ký MoMo Signature.<br>- Cài đặt Redis Idempotency Filter trên Laravel: Chặn trùng lặp request thanh toán trong 24h dựa vào header `Idempotency-Key`.<br>- Xây dựng API `POST /api/v1/payments/create-url` trả về URL redirect sang Sandbox Gateway. | - File service `VNPayGateway.php` và `MoMoGateway.php` chuẩn thuật toán hashing của cổng.<br>- Middleware `EnsureIdempotency.php` hoạt động với Redis.<br>- Test cURL sinh ra URL thanh toán VNPay hợp lệ có thể click mở trang nhập thẻ test. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt thuật toán tính điểm thưởng dặm bay dựa trên khoảng cách địa lý giữa các sân bay và hạng vé (Economy = x1 dặm, Business = x2 dặm).<br>- Cài đặt logic phân hạng thẻ tự động (SILVER $\ge$ 10,000 pts, GOLD $\ge$ 25,000 pts, PLATINUM $\ge$ 50,000 pts).<br>- Cài đặt logic khóa và kiểm tra voucher hợp lệ: Ngày hết hạn, số lượt dùng tối đa, giá trị đơn tối thiểu. | - Service `LoyaltyCalculationService.cs` và `VoucherValidationService.cs`.<br>- Unit test kiểm thử các điều kiện biên của voucher (hết hạn, hết lượt, không đủ min spend).<br>- API `POST /api/v1/vouchers/validate` trả về số tiền được chiết khấu. |

---

### TUẦN 4: gRPC INTER-SERVICE & PAYMENT MOCK/SANDBOX

> **Mục tiêu tuần (Weekly Goal):**  
> Thiết lập kết nối đồng bộ hiệu năng cao gRPC giữa Go (Flight Catalog Service - Server) và Java (Booking & Seat Service - Client). Kết nối hoàn chỉnh luồng Sandbox thanh toán thực tế (VNPay/MoMo) và cơ chế xử lý Webhook/IPN. Dựng module gửi thông báo email/socket.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Java Booking Service gọi gRPC tới Go Flight Catalog Service để xác thực trạng thái chuyến bay và giá vé (`VerifyFlightStatus`) với độ trễ liên dịch vụ < 5ms.  
> 2. Luồng thanh toán Sandbox thực hiện thành công trọn vẹn: Người dùng click thanh toán $\rightarrow$ chuyển hướng tới trang VNPay sandbox $\rightarrow$ nhập thông tin thẻ test $\rightarrow$ VNPay gọi IPN/Webhook về Payment Service $\rightarrow$ cập nhật trạng thái transaction thành `SUCCESS`.  
> 3. `identity-notification-service` có worker lắng nghe và xuất log email/WebSocket thông báo sẵn sàng.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tích hợp thư viện gửi Mail (Nodemailer) trong `identity-notification-service` kết nối Mailpit/Ethereal.<br>- Cấu hình Socket.io cho realtime notification tới client.<br>- Xây dựng giao diện Web Client: Màn hình hiển thị danh sách chuyến bay kèm bộ lọc (Filter giá, Hãng bay, Giờ cất cánh).<br>- Màn hình chọn ghế ngồi trực quan (Seat Map UI) tô màu ghế: Trống (Xanh), Đang chọn (Vàng), Đã bán/Đang khóa (Xám đỏ). | - Template email HTML xác nhận vé (`e-ticket.html`).<br>- Màn hình Seat Map tương tác trên `web-client`, cập nhật trạng thái chọn ghế real-time.<br>- Socket server sẵn sàng nhận tín hiệu push notification. |
| **TV2 (Booking)** | - Sinh code Java từ file `shared/contracts/flight_contract.proto` bằng Maven Protobuf plugin.<br>- Viết `FlightCatalogGrpcClient` trong Spring Boot kết nối tới port gRPC `:50051`.<br>- Tích hợp kiểm tra gRPC vào luồng đặt vé: Trước khi tạo booking, gọi `VerifyFlightStatus` để kiểm tra chuyến bay có tồn tại và đang ở trạng thái `SCHEDULED` hay không.<br>- Bổ sung Circuit Breaker (Resilience4j) cho kết nối gRPC (fallback an toàn khi Go service gặp sự cố). | - Module `FlightCatalogGrpcClient.java` có Resilience4j Circuit Breaker.<br>- Integration test chứng minh Java gọi Go qua gRPC thành công trong môi trường Docker network.<br>- Log đo đạc thời gian phản hồi gRPC call. |
| **TV3 (Flight)** | - Viết gRPC Server implementation trong Go (`internal/grpc/flight_server.go`) hiện thực hóa interface từ file `.proto`.<br>- Cài đặt RPC `VerifyFlightStatus`: Nhận `flight_id`, truy vấn DB/Redis và trả về `status`, `departure_time`, `base_price_economy`, `base_price_business`.<br>- Cấu hình Go chạy đồng thời 2 cổng: HTTP REST (`:8080`) và gRPC Server (`:50051`). | - File `flight_server.go` cài đặt gRPC Server.<br>- File cấu hình khởi chạy song song HTTP Engine và gRPC Listener.<br>- Chạy thử nghiệm test gRPC bằng công cụ `grpcurl` từ terminal thành công. |
| **TV4 (Payment)** | - Viết endpoint tiếp nhận Webhook/IPN: `GET/POST /api/v1/payments/vnpay-ipn` và `/momo-ipn`.<br>- Cài đặt giải thuật xác thực chữ ký (Checksum/Signature verification) để chống gian lận dữ liệu thanh toán trả về.<br>- Cập nhật trạng thái bản ghi `payments` thành `COMPLETED` hoặc `FAILED` trong PostgreSQL.<br>- Viết Mock Gateway endpoint phục vụ cho việc chạy test tự động không cần phụ thuộc Internet. | - Controller xử lý IPN có đầy đủ bước verify checksum signature.<br>- Bảng `payments` chuyển trạng thái đúng sau khi nhận IPN.<br>- Mock Server/Endpoint giả lập thanh toán thành công/thất bại trong 1 giây để test tự động. |
| **TV5 (Loyalty & Analytics)** | - Xây dựng API áp dụng voucher: `POST /api/v1/vouchers/apply` (Đánh dấu voucher là `PENDING_USE` và khóa tạm thời cho user).<br>- Xây dựng API hoàn voucher: `POST /api/v1/vouchers/restore` (Mở lại voucher nếu giao dịch huỷ).<br>- Viết data contract cho các sự kiện xuất phát từ Loyalty gửi qua RabbitMQ. | - API áp dụng và hoàn voucher hoạt động bảo đảm tính nguyên tử (atomic update tránh dùng trùng).<br>- Unit test kiểm thử việc 1 voucher không thể áp dụng cho 2 đơn hàng cùng lúc. |

---

### TUẦN 5: SAGA ORCHESTRATION & RABBITMQ (CHIỀU THUẬN - FORWARD FLOW)

> **Mục tiêu tuần (Weekly Goal):**  
> Thiết lập cấu hình RabbitMQ tập trung (Exchanges, Queues, Routing Keys, DLQ). Cài đặt máy trạng thái **Saga Orchestrator** tại `booking-seat-service`. Hiện thực hóa trọn vẹn luồng giao dịch phân tán chiều thuận: Tạo Booking $\rightarrow$ Khóa ghế $\rightarrow$ Áp dụng Voucher $\rightarrow$ Thanh toán $\rightarrow$ Xuất vé $\rightarrow$ Gửi thông báo.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. RabbitMQ Topology được khởi tạo đầy đủ bằng code hoặc init script (Exchange `aero.saga.commands`, `aero.saga.events`, các queue tương ứng cho từng service).  
> 2. Chạy kịch bản Happy Path: Đặt vé thành công $\rightarrow$ Saga State trong MongoDB chuyển tuần tự qua các trạng thái: `STARTED` $\rightarrow$ `SEATS_LOCKED` $\rightarrow$ `VOUCHER_APPLIED` $\rightarrow$ `PAYMENT_COMPLETED` $\rightarrow$ `TICKET_ISSUED` $\rightarrow$ `CONFIRMED`.  
> 3. Toàn bộ message gửi nhận đều tuân thủ đúng Envelope Schema chuẩn (`eventId`, `sagaId`, `correlationId`, `occurredAt`, `payload`).

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

```text
[Client] -> POST /bookings (HTTP)
  -> [Booking Service (Saga Orchestrator)]
        |-- (Local Tx) Tạo Booking PENDING, Khóa Redlock
        |-- Gửi ApplyVoucherCommand ----> [Loyalty Service]
        |<-- Nhận VoucherApplied Event ---|
        |-- Gửi InitiatePaymentCommand -> [Payment Service]
        |<-- Nhận PaymentCompleted Event -|
        |-- (Local Tx) Xuất vé TICKET_ISSUED, Cập nhật CONFIRMED
        |-- Phát TicketIssued Event ----> [Identity/Notification & Analytics]
```

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Cài đặt RabbitMQ Consumer trong `identity-notification-service` lắng nghe event `TicketIssued`.<br>- Khi nhận event `TicketIssued`, tự động kích hoạt gửi Email vé máy bay điện tử (kèm mã PNR, thông tin chuyến bay, số ghế, QR Code).<br>- Bắn Socket.io event thông báo tới giao diện Web Client của người dùng.<br>- Thiết kế màn hình Thanh toán & Tóm tắt đơn hàng (Order Summary) trên `web-client`. | - Consumer RabbitMQ trong Node.js xử lý message idempotently.<br>- Email vé điện tử gửi thành công vào Mailpit kèm thông tin vé thực tế.<br>- Giao diện thanh toán hiển thị tổng tiền, mã giảm giá và nút chọn phương thức thanh toán. |
| **TV2 (Booking)** | - Thiết kế cỗ máy trạng thái `BookingSagaOrchestrator` trong Spring Boot.<br>- Cài đặt lưu vết lịch sử chuyển đổi trạng thái vào collection MongoDB `saga_instance_states`.<br>- Cấu hình RabbitMQ Template phát Command (`ApplyVoucherCommand`, `InitiatePaymentCommand`) và Consumer nhận Event phản hồi (`VoucherApplied`, `PaymentCompleted`).<br>- Xử lý transaction xuất vé `tickets` và chuyển trạng thái `bookings` thành `CONFIRMED` khi nhận `PaymentCompleted`. | - Class `BookingSagaOrchestrator.java` điều phối các bước Saga.<br>- MongoDB Document lưu chi tiết payload từng bước của Saga Instance.<br>- RabbitMQ Exchange và Queue binding definitions cấu hình bằng Spring Beans. |
| **TV3 (Flight)** | - Viết worker lắng nghe các sự kiện chuyến bay để cập nhật tình trạng ghế.<br>- Xây dựng API đóng chuyến bay khi hết giờ check-in.<br>- Tối ưu hóa truy vấn danh sách ghế đã đặt và ghế còn trống phục vụ cho việc kiểm tra chéo của hệ thống. | - Worker Go tiêu thụ message từ RabbitMQ ổn định.<br>- API cập nhật tình trạng chuyến bay phát sự kiện `FlightStatusChanged`.<br>- Benchmark kiểm tra không bị memory leak trong Go Goroutines khi lắng nghe queue liên tục. |
| **TV4 (Payment)** | - Cài đặt RabbitMQ Consumer trong Laravel lắng nghe `InitiatePaymentCommand`.<br>- Xử lý tạo phiên thanh toán nội bộ kết nối với mã giao dịch cổng thanh toán.<br>- Khi IPN/Webhook báo thành công, Payment Service tự động xuất bản event `PaymentCompleted` lên RabbitMQ exchange `aero.saga.events`.<br>- Đảm bảo tính Idempotent: Nếu nhận 2 command cùng `sagaId` hoặc `paymentId`, không tạo 2 transaction thanh toán trùng. | - Consumer command trong Laravel (dùng `php artisan queue:work` hoặc custom consumer).<br>- Publisher phát event `PaymentCompleted` đúng chuẩn Envelope JSON.<br>- Bảng `payment_transactions` liên kết chính xác `saga_id` và `booking_id`. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt RabbitMQ Consumer trong .NET Core lắng nghe `ApplyVoucherCommand`.<br>- Kiểm tra điều kiện và trừ lượt voucher trong DB, sau đó xuất bản event `VoucherApplied` lên RabbitMQ.<br>- Chuẩn bị hạ tầng consumer trong Python FastAPI cho việc nhận event ở Tuần 7. | - Consumer C# xử lý `ApplyVoucherCommand` và phát `VoucherApplied`.<br>- Ghi nhận biến động voucher vào MongoDB audit log.<br>- Unit test luồng nhận command và trả event trong C#. |

---

### TUẦN 6: COMPENSATING TRANSACTIONS & NGINX API GATEWAY (BỒI HOÀN & CỔNG ĐIỀU HƯỚNG)

> **Mục tiêu tuần (Weekly Goal):**  
> Hiện thực hóa cơ chế Bồi hoàn (Compensating Transactions - Rollback Saga) khi có sự cố phát sinh (thanh toán thất bại, voucher không hợp lệ, người dùng hủy giao dịch). Cấu hình Nginx API Gateway tập trung làm cổng duy nhất tiếp nhận request từ bên ngoài, cấu hình CORS, Rate Limiting, và định tuyến reverse proxy tới từng service.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Kiểm thử kịch bản Unhappy Path (Saga Rollback): Giả lập thanh toán thất bại (`PaymentFailed`) $\rightarrow$ Orchestrator kích hoạt chuỗi bồi hoàn: Gửi `RestoreVoucherCommand` (hoàn voucher) $\rightarrow$ Gửi `ReleaseSeatLocksCommand` (nhả Redlock giữ ghế) $\rightarrow$ Cập nhật booking thành `CANCELLED` hoặc `PAYMENT_FAILED`.  
> 2. Nginx API Gateway đứng tại cổng `:80`, định tuyến chính xác toàn bộ URI `/api/v1/...` tới đúng container nội bộ; client không thể truy cập trực tiếp các port backend nội bộ.  
> 3. Cấu hình hoàn chỉnh CORS và xử lý lỗi đồng bộ chuẩn RFC 7807 (Problem Details).

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Cấu hình file `gateway/nginx.conf`: Routing rules cho 6 backend services, cấu hình CORS headers, gzip compression, rate limit (ví dụ: 100 req/min/IP).<br>- Tích hợp kiểm tra sơ bộ Authorization Header tại Gateway.<br>- Xây dựng màn hình hiển thị trạng thái kết quả đặt vé trên `web-client` (Thành công / Thất bại / Hết thời gian giữ vé).<br>- Xây dựng trang quản trị cơ bản trên `web-admin` (Danh sách tài khoản người dùng). | - File `gateway/nginx.conf` hoàn chỉnh, routing thông suốt 100% endpoints.<br>- Trình duyệt gọi qua cổng Gateway không gặp lỗi Blocked by CORS.<br>- Màn hình thông báo kết quả booking đẹp mắt với countdown timer 5 phút thanh toán. |
| **TV2 (Booking)** | - Cài đặt nhánh rẽ Bồi hoàn trong `BookingSagaOrchestrator`: Khi nhận `PaymentFailed` hoặc `VoucherApplyFailed` $\rightarrow$ chuyển trạng thái sang `COMPENSATING`.<br>- Phát các Compensating Commands: `RestoreVoucherCommand`, `ReleaseSeatLocksCommand`.<br>- Xử lý nhả khóa Redis Redlock và chuyển trạng thái vé trong PostgreSQL sang `CANCELLED`.<br>- Lập lịch Scheduler quét các Saga bị treo quá thời gian quy định (Timeout Handler sau 10 phút). | - Logic Rollback hoàn chỉnh trong `BookingSagaOrchestrator.java`.<br>- Scheduled job tự động dọn dẹp các booking quá hạn chưa thanh toán (Expire Bookings).<br>- Test log chứng minh toàn bộ ghế được giải phóng trở lại trạng thái khả dụng khi giao dịch thất bại. |
| **TV3 (Flight)** | - Xây dựng các API nâng cao cho Gate Agent trên Flight Service: Đổi cửa ra máy bay, cập nhật giờ khởi hành thực tế.<br>- Hoàn thiện API kiểm tra thông tin vé cho nhân viên sân bay tại cửa soát vé (Gate Check-in).<br>- Tối ưu hóa Nginx route cho Flight Service (`/api/v1/flights/**`). | - Bộ API dành cho Gate Agent theo tài liệu `SRS.md`.<br>- API tra cứu tình trạng vé nhanh bằng Barcode/PNR.<br>- Cập nhật Postman Collection cho các kịch bản bay bị delay. |
| **TV4 (Payment)** | - Cài đặt logic bồi hoàn cho Payment: Lắng nghe `CancelPaymentCommand` hoặc `RefundPaymentCommand`.<br>- Gọi API Refund của cổng VNPay/MoMo Sandbox (hoặc mock) để hoàn tiền lại cho khách hàng.<br>- Ghi bản ghi vào bảng `refunds` với trạng thái `REFUNDED` và mã giao dịch đối soát.<br>- Phát event `PaymentRefunded` thông báo cho Orchestrator. | - Service `RefundHandler.php` xử lý hoàn tiền.<br>- Bảng `refunds` ghi nhận đầy đủ `refund_id`, `payment_id`, `amount`, `reason`.<br>- Test case hoàn tiền mô phỏng thành công 100%. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt Consumer lắng nghe `RestoreVoucherCommand` trong C#.<br>- Cập nhật trạng thái voucher từ `PENDING_USE` trở lại `AVAILABLE`, tăng lại số lượt dùng.<br>- Ghi log sự kiện hoàn voucher vào MongoDB audit trail.<br>- Phát event `VoucherRestored` trả về cho Booking Orchestrator. | - Code bồi hoàn voucher trong `loyalty-voucher-service`.<br>- Test case rollback voucher khi thanh toán phía sau gặp sự cố.<br>- MongoDB audit trail ghi lại đầy đủ dòng đời của voucher (Created $\rightarrow$ Locked $\rightarrow$ Restored). |

---

### TUẦN 7: ANALYTICS READ-MODEL (CQRS) & E2E INTEGRATION TESTING

> **Mục tiêu tuần (Weekly Goal):**  
> Triển khai mô hình CQRS tại `analytics-reporting-service` (Python FastAPI): Đọc sự kiện từ RabbitMQ để dựng Read-Model denormalized trên MongoDB. Tiến hành kiểm thử tích hợp đầu-cuối (End-to-End Testing) toàn bộ hệ thống từ UI Web Client/Admin qua API Gateway đến các microservices.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. FastAPI Analytics tiêu thụ các events (`BookingCreated`, `PaymentCompleted`, `FlightCompleted`) và tự động tổng hợp số liệu vào MongoDB Read-Models (Doanh thu theo ngày/chuyến bay, Tỷ lệ lấp đầy ghế, Thống kê hạng thẻ).  
> 2. Dashboard trên Web Admin hiển thị biểu đồ thống kê trực quan dữ liệu lấy từ Analytics Service.  
> 3. Bộ kịch bản kiểm thử Postman E2E (tối thiểu 10 scenarios gồm cả Happy Path và Unhappy Path) chạy tự động qua Newman pass 100%.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

```text
[RabbitMQ Events] 
   |-- BookingCreated / PaymentCompleted / FlightCompleted
   v
[Analytics Service (FastAPI Consumer)]
   |-- Dựng Document Denormalized (Read-Model)
   v
[MongoDB (reporting_db)]
   v
[FastAPI Analytics Query APIs]
   v
[Web Admin Dashboard Charts]
```

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tích hợp biểu đồ thống kê (Chart.js / Recharts) vào `frontend/web-admin`.<br>- Hoàn thiện giao diện Gate Agent: Màn hình quét mã vé máy bay, hiển thị thông tin hành khách và trạng thái Check-in.<br>- Viết Postman E2E Test Suite tự động (Chạy bằng Newman CLI) mô phỏng trọn vẹn luồng từ Đăng ký $\rightarrow$ Tìm chuyến bay $\rightarrow$ Giữ ghế $\rightarrow$ Thanh toán $\rightarrow$ Xem vé $\rightarrow$ Thống kê. | - Màn hình Dashboard Admin hiển thị biểu đồ doanh thu và tải chuyến bay.<br>- Màn hình Gate Agent Check-in hoạt động tốt.<br>- File `AERO_SOA_E2E.postman_collection.json` kèm script chạy Newman pass toàn bộ. |
| **TV2 (Booking)** | - Rà soát toàn bộ các điểm nghẽn concurrency của Booking Service.<br>- Tinh chỉnh thời gian timeout của Redis Redlock và RabbitMQ message acknowledgment.<br>- Viết integration test cho toàn bộ luồng Saga trong Spring Boot (dùng Testcontainers hoặc Docker mock).<br>- Hỗ trợ tích hợp dữ liệu với Admin Dashboard (API danh sách booking theo trạng thái). | - Bộ test tự động Spring Boot Integration Tests pass 100%.<br>- Fix triệt để các trường hợp edge-case khi client disconnect bất ngờ giữa phiên đặt vé.<br>- Endpoint cho Admin lọc và tra cứu booking (`GET /api/v1/admin/bookings`). |
| **TV3 (Flight)** | - Tích hợp dữ liệu với Admin Web: Hoàn thiện chức năng CRUD chuyến bay trên giao diện nội bộ.<br>- Viết cron job giả lập chuyến bay cất cánh và hoàn thành (`FlightDeparted`, `FlightCompleted`) bắn vào RabbitMQ.<br>- Kiểm tra tính toàn vẹn của dữ liệu chuyến bay khi có nhiều lượt tìm kiếm đồng thời. | - UI Admin quản lý chuyến bay kết nối thành công với Flight Service Go.<br>- Job tự động cập nhật trạng thái chuyến bay định kỳ.<br>- Tài liệu hướng dẫn sử dụng API quản trị danh mục bay. |
| **TV4 (Payment)** | - Hoàn thiện module đối soát thanh toán (Reconciliation) giữa Payment DB nội bộ và cổng thanh toán.<br>- Xử lý triệt để các trường hợp Webhook gửi trễ hoặc gửi lặp nhiều lần (Duplicate webhook calls).<br>- Cung cấp API báo cáo dòng tiền cho Analytics Service. | - Logic đối soát thanh toán hoàn tất.<br>- Test script mô phỏng gọi lại Webhook 5 lần liên tiếp mà hệ thống vẫn duy trì tính toàn vẹn (idempotent).<br>- Endpoint `GET /api/v1/admin/payments/summary`. |
| **TV5 (Loyalty & Analytics)** | - Viết background consumer trong Python FastAPI (dùng `aio-pika` hoặc `pika`) lắng nghe tất cả events nghiệp vụ.<br>- Xây dựng Read-Model trong MongoDB `reporting_db`: `daily_revenue`, `flight_occupancy`, `route_popularity`.<br>- Xây dựng các API Query tốc độ cao trên FastAPI: `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/occupancy-rate`.<br>- Xây dựng API cộng điểm tự động khi nhận event `FlightCompleted`. | - Module consumer RabbitMQ chạy ổn định bằng asyncio trong Python.<br>- Dữ liệu denormalized được cập nhật tức thì trong MongoDB ngay khi có event.<br>- Các API báo cáo trả kết quả thống kê dạng JSON tối ưu cho biểu đồ Dashboard. |

---

### TUẦN 8: TỐI ƯU DOCKER COMPOSE UP, PERFORMANCE BENCHMARK & CODE FREEZE

> **Mục tiêu tuần (Weekly Goal):**  
> Đóng gói toàn bộ 6 Microservices, Nginx API Gateway và 2 Frontend vào một file `docker-compose.yml` duy nhất tại thư mục gốc. Tối ưu hóa thời gian khởi động, thiết lập Healthcheck dependencies, đo kiểm hiệu năng (Load/Stress Testing), tiến hành đóng băng mã nguồn (Code Freeze) và sửa lỗi tồn đọng.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Một lệnh duy nhất: `docker compose up -d --build` từ thư mục gốc khởi động trọn vẹn toàn bộ 14 containers (6 app services, 2 frontends, 1 nginx gateway, 1 postgres, 1 mongo, 1 redis, 1 rabbitmq, 1 mailpit) lên trạng thái Healthy mà không cần can thiệp thủ công.  
> 2. Có kịch bản kiểm thử tải bằng k6 hoặc Apache JMeter chứng minh hệ thống xử lý ổn định ở mức tối thiểu 150 requests/second mà tỷ lệ lỗi < 1%.  
> 3. Đóng băng mã nguồn (Code Freeze): Toàn bộ pull requests được merge vào nhánh `develop`, tag release `v1.0.0-rc1`. Không bổ sung tính năng mới, chỉ hotfix lỗi nghiêm trọng.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tối ưu hóa Dockerfile cho toàn bộ các service (Multi-stage build nhằm giảm kích thước image: Node.js alpine, Go scratch/distroless, Java JRE headless, PHP fpm-alpine).<br>- Cấu hình `healthcheck` và `depends_on: { condition: service_healthy }` trong `docker-compose.yml` để bảo đảm thứ tự khởi động (DB $\rightarrow$ Broker $\rightarrow$ Backend $\rightarrow$ Gateway $\rightarrow$ Frontend).<br>- Viết kịch bản k6 Load Test kiểm thử luồng tìm kiếm chuyến bay và đặt vé.<br>- Điều hành phiên rà soát Code Freeze và kiểm tra bảo mật (Secret keys, passwords không bị lộ trong git). | - File `docker-compose.yml` gốc chạy mượt mà, tổng dung lượng RAM toàn hệ thống dưới 4.5 GB.<br>- File kịch bản `load-test.js` (k6) kèm báo cáo hiệu năng dạng HTML/CLI.<br>- Tag release `v1.0.0-rc1` trên Git repository. |
| **TV2 (Booking)** | - Tối ưu hóa cấu hình JVM cho Spring Boot (`-Xms256m -Xmx512m`) để tiết kiệm RAM trong container.<br>- Tối ưu hóa Connection Pool HikariCP kết nối PostgreSQL và connection timeout Redis.<br>- Kiểm tra profile môi trường (`application-docker.yml`), xóa bỏ các biến hardcoded.<br>- Phối hợp chạy Stress Test kịch bản 500 người cùng tranh mua 10 vé cuối cùng. | - File `Dockerfile` tối ưu của Spring Boot (kích thước image < 200MB).<br>- Cấu hình HikariCP tối ưu chống cạn kiệt connection pool.<br>- Báo cáo kết quả stress test xác nhận không xảy ra overbooking. |
| **TV3 (Flight)** | - Tối ưu hóa Dockerfile Go sử dụng `scratch` hoặc `alpine` (kích thước image < 30MB).<br>- Kiểm tra và đóng connection gRPC / HTTP client đúng cách tránh rò rỉ socket descriptor.<br>- Đảm bảo các chỉ mục (Indexes) trong PostgreSQL `flight_db` được tạo đầy đủ trên các cột tìm kiếm (`origin_code`, `destination_code`, `departure_date`). | - Docker image Go siêu nhẹ, khởi động tức thì trong 1 giây.<br>- File migration bổ sung chỉ mục tối ưu hóa tốc độ truy vấn SQL.<br>- Kết quả đo kiểm p95 response time của Flight Catalog < 25ms. |
| **TV4 (Payment)** | - Tối ưu Dockerfile PHP-FPM + Opcache enabled cho Laravel.<br>- Cấu hình worker RabbitMQ chạy ngầm bằng Supervisor hoặc daemon container.<br>- Đảm bảo an toàn bảo mật: Che giấu thông tin nhạy cảm của khách hàng trong log giao dịch.<br>- Xử lý các lỗi edge-cases phát sinh trong quá trình stress test. | - Dockerfile Laravel được cache config và route (`artisan config:cache`).<br>- Container worker xử lý queue tự khởi động lại khi gặp sự cố.<br>- Log hệ thống thanh toán đạt chuẩn bảo mật thông tin tài chính. |
| **TV5 (Loyalty & Analytics)** | - Tối ưu Dockerfile .NET Core (chạy non-root user) và FastAPI (dùng `uvicorn` với gunicorn workers).<br>- Đảm bảo MongoDB indexes được đánh trên các collection analytics để dashboard load dưới 1 giây.<br>- Khắc phục mọi lỗi dữ liệu không đồng bộ giữa Read-Model và Write-Model. | - Dockerfile tối ưu cho cả 2 service C# và Python.<br>- Script tạo MongoDB index cho các trường query thường xuyên.<br>- Báo cáo kiểm tra tính chính xác của số liệu doanh thu và dặm bay. |

---

### TUẦN 9: BUFFER THI CỬ, HOÀN THIỆN SLIDE, VIDEO DEMO & TÀI LIỆU DỰ ÁN

> **Mục tiêu tuần (Weekly Goal):**  
> Dành khoảng đệm (Buffer) an toàn cho các thành viên tập trung ôn thi kết thúc học phần. Quay video demo hoàn chỉnh các kịch bản sử dụng thực tế (Happy/Unhappy path). Hoàn thiện bộ slide thuyết trình kiến trúc chuyên nghiệp và đồng bộ toàn bộ tài liệu kỹ thuật trong thư mục `shared/docs/`.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Video demo chất lượng cao (1080p, thời lượng 7-10 phút) có lồng tiếng/thuyết minh, ghi lại trọn vẹn kịch bản người dùng đặt vé thực tế, luồng bồi hoàn Saga, và màn hình quản trị nội bộ.  
> 2. Bộ Slide thuyết trình (PDF/PowerPoint) cấu trúc chặt chẽ: Nêu rõ bài toán, Kiến trúc tổng thể, Bounded Contexts, Cơ chế Saga & Redlock, Demo kết quả và Bài học kinh nghiệm.  
> 3. Thư mục `shared/docs/` được cập nhật khớp 100% với hiện trạng mã nguồn thực tế; file `README.md` ở thư mục gốc có hướng dẫn chạy hệ thống chi tiết từng bước.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tổng hợp và hoàn thiện `README.md` gốc: Hướng dẫn cài đặt, yêu cầu phần cứng, biến môi trường, các cổng truy cập, tài khoản mẫu.<br>- Biên tập và dựng Video Demo tổng thể dự án (ghép nối các phân cảnh của từng thành viên).<br>- Soạn thảo Slide thuyết trình phần: Tổng quan đề tài, Kiến trúc Microservices, DevOps/Docker CI, Gateway & Bảo mật.<br>- Review toàn diện tài liệu môn học trước khi nộp. | - File `README.md` chuẩn Markdown, có sơ đồ ASCII/Mermaid và GIF demo.<br>- Video Demo hoàn chỉnh (link YouTube unlisted hoặc file MP4 trong `artifacts/`).<br>- Bộ Slide thuyết trình nhóm hoàn chỉnh (30 - 35 slides). |
| **TV2 (Booking)** | - Viết tài liệu kỹ thuật chi tiết mô tả thuật toán Saga & Redlock vào `shared/docs/Saga_Transaction_Flow.md`.<br>- Chuẩn bị kịch bản demo và dữ liệu test cho phần giao dịch phân tán: Show log RabbitMQ message, sự thay đổi trạng thái trong MongoDB, và việc giải phóng lock Redis khi gặp lỗi.<br>- Soạn Slide thuyết trình phần: Cơ chế Saga Orchestration, Quản lý trạng thái và Giải pháp chống overbooking. | - Bản cập nhật chi tiết `shared/docs/Saga_Transaction_Flow.md`.<br>- Đoạn video/screen recording giải thích trực quan log Saga trong MongoDB Compass và RabbitMQ Dashboard.<br>- Phần nội dung slide phụ trách. |
| **TV3 (Flight)** | - Cập nhật tài liệu API Flight Service và hướng dẫn gọi gRPC vào `shared/docs/APIs.md`.<br>- Chuẩn bị kịch bản demo phần tìm kiếm chuyến bay tốc độ cao qua Redis Cache và gọi liên dịch vụ gRPC.<br>- Soạn Slide thuyết trình phần: Hiệu năng cao với Go, Kiến trúc gRPC nội bộ và Chiến lược Caching. | - Bản cập nhật tài liệu gRPC và REST của Flight Catalog.<br>- Phân đoạn demo tìm kiếm và sơ đồ ghế máy bay.<br>- Phần nội dung slide phụ trách. |
| **TV4 (Payment)** | - Cập nhật tài liệu tích hợp cổng thanh toán Sandbox vào `shared/docs/APIs.md`.<br>- Chuẩn bị kịch bản demo thanh toán thực tế với VNPay Sandbox (quét QR / nhập thẻ test) và kịch bản thanh toán thất bại để kích hoạt bồi hoàn.<br>- Soạn Slide thuyết trình phần: Thiết kế Idempotent trong giao dịch tài chính, Tích hợp cổng thanh toán bên thứ ba và An toàn dữ liệu. | - Tài liệu hướng dẫn cấu hình Sandbox VNPay/MoMo.<br>- Phân đoạn demo thanh toán sandbox thực tế có hiển thị callback IPN log.<br>- Phần nội dung slide phụ trách. |
| **TV5 (Loyalty & Analytics)** | - Cập nhật tài liệu CQRS và cơ chế đồng bộ dữ liệu vào `shared/docs/Database_Design.md`.<br>- Chuẩn bị kịch bản demo: Tích điểm hội viên sau chuyến bay, áp dụng voucher giảm giá, và hiển thị biểu đồ phân tích thời gian thực trên Web Admin.<br>- Soạn Slide thuyết trình phần: Kiến trúc CQRS với FastAPI, Báo cáo phân tích dữ liệu lớn và Hệ thống khách hàng thân thiết. | - Bản cập nhật tài liệu CQRS và MongoDB Read-Model.<br>- Phân đoạn demo áp dụng voucher và trực quan hóa dữ liệu Dashboard Admin.<br>- Phần nội dung slide phụ trách. |

---

## 3. BẢNG MA TRẬN PHÂN PHỐI RỦI RO & KẾ HOẠCH DỰ PHÒNG (RISK MATRIX)

```mermaid
quadrantChart
    title MA TRẬN RỦI RO DỰ ÁN AERO_SOA
    x-axis XÁC SUẤT THẤP --> XÁC SUẤT CAO
    y-axis TÁC ĐỘNG THẤP --> TÁC ĐỘNG CAO
    quadrant-1 RỦI RO ĐẶC BIỆT NGUY HIỂM (ƯU TIÊN 1)
    quadrant-2 RỦI RO NGUY CƠ CAO (THEO DÕI SÁT)
    quadrant-3 RỦI RO THẤP (CHẤP NHẬN ĐƯỢC)
    quadrant-4 RỦI RO TRUNG BÌNH (KIỂM SOÁT ĐỊNH KỲ)
    "Tràn RAM máy cá nhân": [0.85, 0.88]
    "Lỗi Redlock & Race Condition": [0.45, 0.90]
    "Trôi Schema Sự kiện RabbitMQ": [0.65, 0.75]
    "Timeout / Lỗi gRPC nội bộ": [0.35, 0.60]
    "Webhook Sandbox chập chờn": [0.70, 0.50]
    "Lệch tiến độ học tập thành viên": [0.60, 0.65]
```

### Bảng phân tích chi tiết & Kế hoạch xử lý sự cố kỹ thuật:

| Mã | Tên rủi ro Kỹ thuật | Xác suất / Tác động | Triệu chứng nhận biết (Detection) | Kế hoạch phòng ngừa (Mitigation Plan) | Kế hoạch xử lý sự cố (Contingency Action) | Người phụ trách |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: |
| **RSK-01** | **Tràn RAM máy cá nhân khi chạy toàn bộ hệ thống** | **Rất Cao / Rất Cao** | - Docker crash do OOM (Out of Memory).<br>- Máy tính đơ giật, swap disk 100%.<br>- Containers bị kill với mã lỗi 137. | - Cấu hình giới hạn tài nguyên cứng trong `docker-compose.yml` (`mem_limit: 384m` cho app, `256m` cho db).<br>- Tách file `docker-compose-infra.yml` (chỉ chạy DBs) cho môi trường dev bình thường. | - Khi dev đơn lẻ: Chỉ chạy container hạ tầng (Postgres, Mongo, Redis, RabbitMQ); chạy service của mình trực tiếp trên host OS.<br>- Khi tích hợp: Dùng chung một máy chủ cloud/VPS miễn phí hoặc máy mạnh nhất nhóm làm host staging. | **Leader (TV1)** |
| **RSK-02** | **Lỗi phân tán Redlock & Tranh chấp ghế (Race Condition)** | **Trung bình / Rất Cao** | - 2 khách hàng đặt thành công cùng 1 ghế.<br>- Khóa Redis bị hết hạn (TTL expire) trong lúc người dùng đang nhập thẻ thanh toán.<br>- Khóa bị giải phóng nhầm bởi tiến trình khác. | - Dùng thuật toán Redlock chuẩn thông qua thư viện đã kiểm chứng (Redisson Java).<br>- Tạo lock token ngẫu nhiên duy nhất (UUID); dùng Lua script để kiểm tra quyền sở hữu trước khi giải phóng lock.<br>- Tách biệt: Redlock giữ ghế nhanh trong 5 phút; nếu thanh toán thành công chuyển sang trạng thái vé `RESERVED` cứng trong PostgreSQL. | - Kích hoạt cơ chế gia hạn lock (Watchdog / Heartbeat) nếu giao dịch thanh toán vẫn đang xử lý hợp lệ.<br>- Nếu phát hiện overbooking do lỗi mạng: Ưu tiên đơn thanh toán trước; đơn thứ hai tự động kích hoạt bồi hoàn hoàn tiền 100% kèm voucher xin lỗi. | **TV2 (Booking)** |
| **RSK-03** | **Trôi Schema sự kiện (Schema Drift) trên RabbitMQ** | **Cao / Cao** | - Consumer ném lỗi Deserialization/JSON Parse error.<br>- Các bước Saga bị kẹt ở trạng thái PENDING vô hạn.<br>- Message bị đẩy liên tục vào Dead Letter Queue (DLQ). | - Tuyệt đối không thay đổi thủ công payload sự kiện.<br>- Toàn bộ cấu trúc event phải được định nghĩa tại `shared/contracts/events/saga-messages.json`.<br>- Quy định phiên bản `schemaVersion: 1` trong Message Envelope. Tuân thủ nguyên tắc backward compatibility (chỉ thêm trường tùy chọn, không xóa trường cũ). | - Cài đặt cơ chế kiểm tra schema tự động trước khi parse.<br>- Khi có breaking change: Tạo routing key mới (ví dụ: `v2.booking.created`) và duy trì consumer phiên bản cũ cho các message còn tồn đọng trong queue. | **TV2 & TV4** |
| **RSK-04** | **Timeout hoặc ngắt kết nối gRPC giữa Go và Java** | **Thấp / Cao** | - Java Booking Service ném `StatusRuntimeException: UNAVAILABLE` hoặc `DEADLINE_EXCEEDED`.<br>- Tiến trình đặt vé bị nghẽn (hanging) hoặc response time tăng đột biến. | - Cấu hình `keepAliveTime` và `keepAliveTimeout` trên cả gRPC Client và Server.<br>- Thiết lập gRPC Deadline tối đa 3 giây cho mỗi request.<br>- Tích hợp Circuit Breaker (Resilience4j) tại Spring Boot. | - Khi Circuit Breaker mở: Tạm thời từ chối request đặt vé một cách êm ái với thông báo: *"Hệ thống kiểm tra lịch bay đang bận, vui lòng thử lại sau 30 giây"*, bảo vệ hệ thống không bị đổ vỡ dây chuyền. | **TV2 & TV3** |
| **RSK-05** | **Webhook/IPN Payment Sandbox không phản hồi hoặc gọi trùng** | **Cao / Trung bình** | - Giao dịch tại cổng báo thành công nhưng trạng thái vé trên hệ thống vẫn là PENDING.<br>- Số dư tài khoản thanh toán bị trừ 2 lần do nhận duplicate webhooks. | - Xây dựng bảng `payment_idempotency_keys` trong Redis/Postgres.<br>- Kiểm tra chữ ký bảo mật (Checksum/HMAC) trước khi thực hiện bất kỳ thao tác nghiệp vụ nào.<br>- Viết Mock Payment Gateway nội bộ để tự chủ động kịch bản test mà không phụ thuộc vào tình trạng mạng bên ngoài. | - Thiết lập Scheduled Worker tự động gọi API tra cứu trạng thái giao dịch (Query Payment Status) tới VNPay đối với các đơn hàng quá 10 phút chưa nhận được IPN.<br>- Đối soát giao dịch định kỳ để tự động kích hoạt bồi hoàn. | **TV4 (Payment)** |
| **RSK-06** | **Chậm tiến độ do lịch thi cử hoặc rào cản công nghệ mới** | **Cao / Cao** | - Thành viên không hoàn thành deliverables tuần trong 2 tuần liên tiếp.<br>- Pull Request bị tồn đọng, thiếu người review.<br>- Các chức năng phụ thuộc bị block dây chuyền. | - Đặt khối lượng công việc thực tế (10-12h/tuần/người); không ôm đồm các tính năng ngoài phạm vi SRS.<br>- Tuần 9 được thiết kế hoàn toàn làm đệm an toàn (Buffer period) cho mùa thi.<br>- Áp dụng triệt để Mocking: Nếu một service bị chậm, các service khác sử dụng Mock Server/Contract để tiếp tục code. | - Kích hoạt cơ chế Pair Programming: Tech Lead hoặc thành viên làm nhanh hơn sẽ hỗ trợ trực tiếp sửa lỗi và hoàn thiện service bị chậm.<br>- Nếu cần thiết: Cắt giảm tính năng nâng cao (ví dụ: Tạm bỏ tính năng nâng hạng vé tại cửa để tập trung 100% vào luồng đặt vé và bồi hoàn Saga cốt lõi). | **Tech Lead & Cả nhóm** |

---

## 4. BẢNG CHECKLIST SẴN SÀNG KHỞI ĐỘNG (KICK-OFF CHECKLIST)

Trước khi bắt đầu Tuần 1, tất cả thành viên phải hoàn thành 100% các mục sau:

- [ ] Đã clone repository và cấu hình `git config user.name` và `git config user.email` chính xác.
- [ ] Đã đọc và hiểu rõ tài liệu `AI_RULES.md` cùng các tài liệu trong `shared/docs/`.
- [ ] Đã cài đặt Docker Desktop và kích hoạt Docker Compose V2 trên máy cá nhân.
- [ ] Đã cài đặt môi trường lập trình tương ứng với phân công (Node.js LTS, JDK 17+, Go 1.22+, PHP 8.2+, .NET 8 SDK, Python 3.11+).
- [ ] Đã tham gia kênh trao đổi kỹ thuật (Discord/Telegram) và đồng ý với lịch họp Daily Standup lúc 22:00.

---
*Tài liệu này là cam kết kỹ thuật chính thức của toàn đội dự án AERO_SOA. Mọi thay đổi về phạm vi hoặc tiến độ bắt buộc phải thông qua Tech Lead và được cập nhật trực tiếp vào file này.*
