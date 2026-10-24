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

## 2. KẾ HOẠCH CHI TIẾT THEO SPRINT (CẬP NHẬT 03/10/2026)

> **Ghi chú quan trọng về phương pháp quản lý dữ liệu:**  
> Dự án sử dụng phương pháp **Init-DB Scripts** (thay vì ORM Migration) để khởi tạo schema cơ sở dữ liệu. Toàn bộ SQL/NoSQL scripts nằm trong `infrastructure/init-db/` và được chạy tự động khi `docker compose up`. Các thành viên tự viết seeder riêng tại service của mình.

```mermaid
gantt
    title LỘ TRÌNH DỰ ÁN AERO_SOA (CẬP NHẬT 03/10/2026)
    dateFormat  YYYY-MM-DD
    section Đã hoàn thành
    Sprint 0 - Tài liệu và Thiết kế         :done, s0, 2026-09-14, 7d
    Sprint 1 - Contract và Infrastructure    :done, s1, 2026-09-21, 7d
    Sprint 2 - Seeder và API Skeleton        :done, s2, 2026-09-28, 7d
    section Đang thực hiện
    Sprint 3 - CRUD Logic và Home FE         :active, s3, 2026-10-05, 9d
    section Sắp tới
    Sprint 4 - gRPC và Payment Sandbox       :s4, after s3, 8d
    Sprint 5 - Saga và RabbitMQ Forward      :s5, after s4, 10d
    Sprint 6 - Compensation và Nginx Gateway :s6, after s5, 8d
    Sprint 7 - CQRS Docker và FE Flows      :s7, after s6, 10d
    Sprint 8 - Polish Test và README         :s8, after s7, 6d
    Sprint 9 - Buffer Demo và Tài liệu nộp  :s9, after s8, 7d
```

---

### SPRINT 0: TÀI LIỆU & THIẾT KẾ ✅ HOÀN THÀNH

> **Trạng thái:** Hoàn thành  
> **Thời gian:** 12/09/2026

**Sản phẩm đã bàn giao:**
- ✅ `shared/docs/SRS.md` — Đặc tả yêu cầu nghiệp vụ hệ thống đặt vé máy bay
- ✅ `shared/docs/Database_Design.md` — Thiết kế CSDL Polyglot (PostgreSQL + MongoDB + Redis)
- ✅ `shared/docs/APIs.md` — Đặc tả toàn bộ REST API endpoints cho 6 services
- ✅ `shared/docs/Saga_Transaction_Flow.md` — Luồng Saga Orchestration & cơ chế bồi hoàn
- ✅ `shared/docs/Folder_Structure.md` — Cấu trúc thư mục monorepo
- ✅ `shared/docs/Git_Commit_Convention.md` — Quy ước commit & branching
- ✅ `shared/docs/PROJECT_PLAN.md` — Kế hoạch tổng thể dự án
- ✅ `AI_RULES.md` — Quy tắc code với AI

---

### SPRINT 1: CONTRACT & INFRASTRUCTURE ✅ HOÀN THÀNH

> **Trạng thái:** Hoàn thành  
> **Thời gian:** 16/09/2026

**Sản phẩm đã bàn giao:**

| Hạng mục | Chi tiết |
| :--- | :--- |
| **Contracts (đóng băng)** | `shared/contracts/` — 6 file OpenAPI YAML (`booking_contract.yaml`, `flight_contract.yaml`, `identity_contract.yaml`, `loyalty_contract.yaml`, `payment_contract.yaml`) + 1 file gRPC Protobuf (`flight_contract.proto`) + thư mục `events/` chứa RabbitMQ event schemas. |
| **Init-DB Scripts** | `infrastructure/init-db/` — 8 files: `00_init_roles.sh`, `01_flight_db.sql`, `02_booking_db.sql`, `03_loyalty_db.sql`, `04_identity_db.sql`, `05_payment_db.sql`, `06_init_mongo.js`, `99_grant_permissions.sh`. Tạo toàn bộ schema SQL + NoSQL tự động khi `docker compose up`. |
| **Docker Compose hạ tầng** | `infrastructure/docker-compose.yml` — PostgreSQL (5 DB vật lý riêng biệt), MongoDB, Redis, RabbitMQ Management. |
| **Khung project Backend** | 6 services khởi tạo: `flight-catalog-service` (Go/Gin), `booking-seat-service` (Java/Spring Boot), `payment-service` (PHP/Laravel), `loyalty-voucher-service` (C#/.NET 8), `identity-notification-service` (Node.js/Express), `analytics-reporting-service` (Python/FastAPI). Mỗi service có endpoint `/health` hoạt động. |
| **Khung project Frontend** | `frontend/web-client` và `frontend/web-admin` (React/Vite). Build pass `npm run build` thành công. |

---

### SPRINT 2: DATABASE SEEDER & API SKELETON ✅ HOÀN THÀNH

> **Trạng thái:** Hoàn thành  
> **Thời gian:**  20/09/2026

**Sản phẩm đã bàn giao:**

| Hạng mục | Chi tiết |
| :--- | :--- |
| **Seeder Data** | Mỗi thành viên tạo file seeder riêng cho database của service mình. Dữ liệu mẫu bao gồm: sân bay (SGN, HAN, DAD...), chuyến bay, sơ đồ ghế, tài khoản user mẫu (roles: `CUSTOMER`, `ADMIN`, `GATE_AGENT`), giao dịch thanh toán mẫu, voucher giảm giá mẫu. |
| **API Skeleton** | Hoàn thiện khung toàn bộ REST API endpoints theo `shared/docs/APIs.md`. Các API trả về đúng cấu trúc Response Envelope chuẩn nhưng chưa có logic nghiệp vụ (stub/placeholder). Test pass cơ bản qua Postman Collection nhóm. |

---

### SPRINT 3: CRUD LOGIC & HOME FRONTEND

> **Thời gian dự kiến:** 22/09/2026 – 07/10/2026 (16 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Cài đặt đầy đủ logic nghiệp vụ cho các API CRUD tại từng service theo `shared/docs/SRS.md`. Hoàn thiện trang Home cho web-client bao gồm: xác thực người dùng (đăng ký, đăng nhập), widget tìm kiếm chuyến bay, best sellers, vouchers, và bố cục hoàn chỉnh (navbar, main content, footer).

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Toàn bộ API CRUD có logic nghiệp vụ hoạt động đúng theo SRS, test pass qua Postman.  
> 2. Redis Redlock chặn được race condition khi 2 request đồng thời đặt cùng 1 ghế → 1 thành công (HTTP 200/201), 1 nhận lỗi `409 Conflict` (Seat already locked).  
> 3. Trang Home web-client responsive, đầy đủ các widget, có thể đăng ký/đăng nhập thành công.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Hoàn thiện cơ chế Authentication & Authorization: JWT Access Token (15 phút), Refresh Token (7 ngày lưu Redis).<br>- Viết Middleware xác thực JWT cho Node.js, hỗ trợ trích xuất claims `userId`, `roles`.<br>- Viết API `POST /api/v1/auth/refresh-token` và `POST /api/v1/auth/logout` (thu hồi token qua Redis Blacklist).<br>- FE web-client: Trang Home hoàn chỉnh (đăng ký, đăng nhập, widget tìm kiếm chuyến bay, mock kết quả tìm kiếm, best sellers, mock vouchers, navbar + main content + footer responsive). | - Auth APIs hoạt động đầy đủ (register, login, refresh, logout).<br>- Middleware JWT bảo vệ endpoints, Blacklist Redis ngăn token cũ tái sử dụng.<br>- Trang Home web-client đẹp, responsive, đầy đủ widget theo thiết kế. |
| **TV2 (Booking)** | - Cài đặt logic nghiệp vụ CRUD Booking: tạo booking PENDING, xem chi tiết booking, hủy booking.<br>- Tích hợp thư viện Redisson (Java) cài đặt thuật toán Redis Distributed Lock (Redlock) với TTL 5 phút (300 giây).<br>- Key pattern: `lock:seat:{flightId}:{seatNumber}`.<br>- Xử lý giải phóng Lock (unlock) an toàn bằng Lua Script (chỉ người sở hữu token mới có quyền mở khóa). | - API `POST /api/v1/bookings/initiate` có logic giữ ghế Redlock.<br>- Class `SeatLockManager` sử dụng Redisson/Lua scripts.<br>- Test script chứng minh chặn race condition khi 2 luồng tranh 1 ghế. |
| **TV3 (Flight)** | - Cài đặt logic CRUD đầy đủ cho chuyến bay, sân bay, máy bay, ghế ngồi.<br>- Tích hợp Redis Cache kết quả tìm kiếm chuyến bay (key `flight:search:{origin}:{dest}:{date}`, TTL 60-120 giây).<br>- Cài đặt Cache Invalidation khi Admin cập nhật thông tin chuyến bay.<br>- API quản trị: tạo lịch bay, đổi trạng thái chuyến bay (`SCHEDULED`, `DELAYED`, `CANCELLED`). | - API flight search có Redis cache, giảm response time từ ~150ms xuống <10ms (cache hit).<br>- Package cache Go có hàm `GetOrSet` tối ưu.<br>- Bộ API quản lý danh mục chuyến bay cho Admin. |
| **TV4 (Payment)** | - Viết Service tạo URL thanh toán VNPay Sandbox (thuật toán HmacSHA512) và MoMo Signature.<br>- Cài đặt Redis Idempotency Filter: chặn trùng request thanh toán 24h dựa vào header `Idempotency-Key`.<br>- API `POST /api/v1/payments/create-url` trả về URL redirect sang Sandbox Gateway.<br>- Viết Mock Gateway endpoint phục vụ test tự động không phụ thuộc Internet. | - File service `VNPayGateway.php` và `MoMoGateway.php` chuẩn thuật toán hashing.<br>- Middleware `EnsureIdempotency.php` hoạt động với Redis.<br>- Test cURL sinh URL thanh toán VNPay hợp lệ. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt thuật toán tính điểm dặm bay dựa trên khoảng cách và hạng vé (Economy = x1 dặm, Business = x2 dặm).<br>- Cài đặt logic phân hạng thẻ tự động (SILVER ≥ 10,000 pts, GOLD ≥ 25,000 pts, PLATINUM ≥ 50,000 pts).<br>- Logic kiểm tra voucher hợp lệ: ngày hết hạn, số lượt dùng tối đa, giá trị đơn tối thiểu.<br>- FastAPI kết nối MongoDB `reporting_db` sẵn sàng. | - Service `LoyaltyCalculationService.cs` và `VoucherValidationService.cs`.<br>- API `POST /api/v1/vouchers/validate` trả về số tiền được chiết khấu.<br>- Unit test kiểm thử điều kiện biên voucher (hết hạn, hết lượt, không đủ min spend). |

---

### SPRINT 4: gRPC INTER-SERVICE & PAYMENT SANDBOX

> **Thời gian dự kiến:** 8/10/2026 – 15/10/2026 (~8 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Thiết lập kết nối đồng bộ hiệu năng cao gRPC giữa Go (Flight Catalog Service - Server) và Java (Booking & Seat Service - Client). Kết nối hoàn chỉnh luồng Sandbox thanh toán thực tế (VNPay/MoMo) và cơ chế xử lý Webhook/IPN. Dựng module gửi thông báo email/socket.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Java Booking Service gọi gRPC tới Go Flight Catalog Service để xác thực trạng thái chuyến bay và giá vé (`VerifyFlightStatus`) với độ trễ liên dịch vụ < 5ms.  
> 2. Luồng thanh toán Sandbox thực hiện thành công: click thanh toán → chuyển hướng VNPay sandbox → nhập thẻ test → VNPay gọi IPN/Webhook về Payment Service → cập nhật trạng thái `SUCCESS`.  
> 3. `identity-notification-service` có worker lắng nghe và xuất log email/WebSocket thông báo sẵn sàng.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tích hợp thư viện gửi Mail (Nodemailer) trong `identity-notification-service` kết nối Mailpit/Ethereal.<br>- Cấu hình Socket.io cho realtime notification tới client.<br>- FE web-client: Màn hình hiển thị danh sách chuyến bay kèm bộ lọc (Filter giá, Hãng bay, Giờ cất cánh).<br>- FE web-client: Seat Map UI tương tác — ghế trống (Xanh), đang chọn (Vàng), đã bán/đang khóa (Xám đỏ). | - Template email HTML vé điện tử (`e-ticket.html`).<br>- Seat Map tương tác trên web-client cập nhật trạng thái real-time.<br>- Socket server sẵn sàng nhận push notification. |
| **TV2 (Booking)** | - Sinh code Java từ `shared/contracts/flight_contract.proto` bằng Maven Protobuf plugin.<br>- Viết `FlightCatalogGrpcClient` trong Spring Boot kết nối tới port gRPC `:50051`.<br>- Tích hợp kiểm tra gRPC vào luồng đặt vé: gọi `VerifyFlightStatus` trước khi tạo booking để kiểm tra chuyến bay `SCHEDULED`.<br>- Bổ sung Circuit Breaker (Resilience4j) cho kết nối gRPC (fallback an toàn khi Go service gặp sự cố). | - Module `FlightCatalogGrpcClient.java` có Resilience4j Circuit Breaker.<br>- Integration test Java gọi Go qua gRPC thành công trong Docker network.<br>- Log đo đạc thời gian phản hồi gRPC call. |
| **TV3 (Flight)** | - Viết gRPC Server implementation trong Go (`internal/grpc/flight_server.go`) hiện thực hóa interface từ file `.proto`.<br>- Cài đặt RPC `VerifyFlightStatus`: nhận `flight_id`, truy vấn DB/Redis và trả về `status`, `departure_time`, `base_price_economy`, `base_price_business`.<br>- Cấu hình Go chạy đồng thời 2 cổng: HTTP REST (`:8080`) và gRPC Server (`:50051`). | - File `flight_server.go` cài đặt gRPC Server.<br>- Cấu hình khởi chạy song song HTTP Engine và gRPC Listener.<br>- Test gRPC bằng công cụ `grpcurl` thành công. |
| **TV4 (Payment)** | - Viết endpoint tiếp nhận Webhook/IPN: `GET/POST /api/v1/payments/vnpay-ipn` và `/momo-ipn`.<br>- Cài đặt xác thực chữ ký (Checksum/Signature verification) chống gian lận dữ liệu thanh toán.<br>- Cập nhật trạng thái `payments` thành `COMPLETED` hoặc `FAILED` trong PostgreSQL.<br>- Viết Mock Gateway endpoint cho test tự động không phụ thuộc Internet. | - Controller IPN có đầy đủ bước verify checksum signature.<br>- Bảng `payments` chuyển trạng thái đúng sau IPN.<br>- Mock endpoint giả lập thanh toán thành công/thất bại. |
| **TV5 (Loyalty & Analytics)** | - Xây dựng API áp dụng voucher: `POST /api/v1/vouchers/apply` (đánh dấu `PENDING_USE`, khóa tạm cho user).<br>- Xây dựng API hoàn voucher: `POST /api/v1/vouchers/restore` (mở lại voucher nếu giao dịch hủy).<br>- Viết data contract cho sự kiện từ Loyalty gửi qua RabbitMQ. | - Apply/restore voucher bảo đảm tính nguyên tử (atomic, tránh dùng trùng).<br>- Unit test: 1 voucher không áp dụng cho 2 đơn hàng cùng lúc. |

---

### SPRINT 5: SAGA ORCHESTRATION & RABBITMQ (CHIỀU THUẬN — FORWARD FLOW)

> **Thời gian dự kiến:** 16/10/2026 – 27/10/2026 (~12 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Thiết lập cấu hình RabbitMQ tập trung (Exchanges, Queues, Routing Keys, DLQ). Cài đặt máy trạng thái **Saga Orchestrator** tại `booking-seat-service`. Hiện thực hóa trọn vẹn luồng giao dịch phân tán chiều thuận: Tạo Booking → Khóa ghế → Áp dụng Voucher → Thanh toán → Xuất vé → Gửi thông báo.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. RabbitMQ Topology được khởi tạo đầy đủ (Exchange `aero.saga.commands`, `aero.saga.events`, các queue tương ứng cho từng service).  
> 2. Chạy kịch bản Happy Path: Đặt vé thành công → Saga history ghi đầy đủ, đúng thứ tự: `STARTED` → `SEATS_LOCKED` → `VOUCHER_APPLIED` → `PAYMENT_COMPLETED` → `TICKET_ISSUED` → `CONFIRMED`. Nhánh không dùng voucher bỏ qua `VOUCHER_APPLIED`. Không yêu cầu persist riêng từng state trung gian; state cuối là `CONFIRMED`.
> 3. Toàn bộ message gửi nhận tuân thủ đúng Envelope Schema chuẩn (`eventId`, `sagaId`, `correlationId`, `occurredAt`, `payload`).

#### Luồng Saga Forward (tham chiếu):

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

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Cài đặt RabbitMQ Consumer trong `identity-notification-service` lắng nghe event `TicketIssued`.<br>- Khi nhận event `TicketIssued`, tự động kích hoạt gửi Email vé máy bay điện tử (kèm mã PNR, thông tin chuyến bay, số ghế, QR Code).<br>- Bắn Socket.io event thông báo tới giao diện Web Client của người dùng.<br>- FE web-client: Thiết kế màn hình Thanh toán & Tóm tắt đơn hàng (Order Summary) — tổng tiền, mã giảm giá, nút chọn phương thức thanh toán. | - Consumer RabbitMQ trong Node.js xử lý message idempotently.<br>- Email vé điện tử gửi thành công vào Mailpit kèm thông tin vé thực tế.<br>- Giao diện thanh toán hiển thị đầy đủ thông tin đơn hàng. |
| **TV2 (Booking)** | - Thiết kế cỗ máy trạng thái `BookingSagaOrchestrator` trong Spring Boot.<br>- Cài đặt lưu vết lịch sử chuyển đổi trạng thái vào collection MongoDB `saga_instance_states`.<br>- Cấu hình RabbitMQ Template phát Command (`ApplyVoucherCommand`, `InitiatePaymentCommand`) và Consumer nhận Event phản hồi (`VoucherApplied`, `PaymentCompleted`).<br>- Xử lý transaction xuất vé `tickets` và chuyển trạng thái `bookings` thành `CONFIRMED` khi nhận `PaymentCompleted`. | - Class `BookingSagaOrchestrator.java` điều phối các bước Saga.<br>- MongoDB Document lưu chi tiết payload từng bước của Saga Instance.<br>- RabbitMQ Exchange và Queue binding definitions cấu hình bằng Spring Beans. |
| **TV3 (Flight)** | - Viết worker lắng nghe các sự kiện chuyến bay để cập nhật tình trạng ghế.<br>- Xây dựng API đóng chuyến bay khi hết giờ check-in.<br>- Tối ưu hóa truy vấn danh sách ghế đã đặt và ghế còn trống. | - Worker Go tiêu thụ message từ RabbitMQ ổn định.<br>- API cập nhật tình trạng chuyến bay phát sự kiện `FlightStatusChanged`.<br>- Benchmark kiểm tra không memory leak trong Go Goroutines. |
| **TV4 (Payment)** | - Cài đặt RabbitMQ Consumer trong Laravel lắng nghe `InitiatePaymentCommand`.<br>- Xử lý tạo phiên thanh toán nội bộ kết nối mã giao dịch cổng thanh toán.<br>- Khi IPN/Webhook báo thành công, publish event `PaymentCompleted` lên RabbitMQ exchange `aero.saga.events`.<br>- Đảm bảo Idempotent: không tạo 2 transaction thanh toán trùng cùng `sagaId`/`paymentId`. | - Consumer command trong Laravel (dùng `php artisan queue:work` hoặc custom consumer).<br>- Publisher phát event `PaymentCompleted` đúng chuẩn Envelope JSON.<br>- Bảng `payment_transactions` liên kết chính xác `saga_id` và `booking_id`. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt RabbitMQ Consumer trong .NET Core lắng nghe `ApplyVoucherCommand`.<br>- Kiểm tra điều kiện và trừ lượt voucher trong DB, sau đó xuất bản event `VoucherApplied` lên RabbitMQ.<br>- Chuẩn bị hạ tầng consumer trong Python FastAPI cho việc nhận event ở Sprint 7. | - Consumer C# xử lý `ApplyVoucherCommand` và phát `VoucherApplied`.<br>- Ghi nhận biến động voucher vào MongoDB audit log.<br>- Unit test luồng nhận command và trả event trong C#. |

---

### SPRINT 6: COMPENSATING TRANSACTIONS & NGINX API GATEWAY (BỒI HOÀN & CỔNG ĐIỀU HƯỚNG)

> **Thời gian dự kiến:** 28/10/2026 – 08/11/2026 (~12 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Hiện thực hóa cơ chế Bồi hoàn (Compensating Transactions — Rollback Saga) khi có sự cố phát sinh (thanh toán thất bại, voucher không hợp lệ, người dùng hủy giao dịch). Cấu hình Nginx API Gateway tập trung làm cổng duy nhất tiếp nhận request từ bên ngoài, cấu hình CORS, Rate Limiting, và định tuyến reverse proxy tới từng service.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Kiểm thử kịch bản Unhappy Path (Saga Rollback): Giả lập `PaymentFailed` → Orchestrator kích hoạt bồi hoàn: `RestoreVoucherCommand` (hoàn voucher) → `ReleaseSeatLocksCommand` (nhả Redlock giữ ghế) → booking `CANCELLED` / `PAYMENT_FAILED`.  
> 2. Nginx API Gateway tại cổng `:80` định tuyến chính xác toàn bộ URI `/api/v1/...` tới đúng container nội bộ; client không thể truy cập trực tiếp các port backend.  
> 3. Cấu hình hoàn chỉnh CORS và xử lý lỗi đồng bộ chuẩn RFC 7807 (Problem Details).

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Cấu hình file `gateway/nginx.conf`: Routing rules cho 6 backend services, cấu hình CORS headers, gzip compression, rate limit (100 req/min/IP).<br>- Tích hợp kiểm tra sơ bộ Authorization Header tại Gateway.<br>- FE web-client: Xây dựng màn hình kết quả đặt vé (Thành công / Thất bại / Hết thời gian giữ vé) kèm countdown timer 5 phút thanh toán.<br>- FE web-admin: Xây dựng trang quản trị danh sách tài khoản người dùng. | - File `gateway/nginx.conf` hoàn chỉnh, routing thông suốt 100% endpoints.<br>- Trình duyệt gọi qua Gateway không gặp lỗi Blocked by CORS.<br>- Màn hình thông báo kết quả booking có countdown timer. |
| **TV2 (Booking)** | - Cài đặt nhánh rẽ Bồi hoàn trong `BookingSagaOrchestrator`: Khi nhận `PaymentFailed` hoặc `VoucherApplyFailed` → chuyển trạng thái sang `COMPENSATING`.<br>- Phát các Compensating Commands: `RestoreVoucherCommand`, `ReleaseSeatLocksCommand`.<br>- Xử lý nhả khóa Redis Redlock và chuyển trạng thái vé trong PostgreSQL sang `CANCELLED`.<br>- Lập lịch Scheduler quét các Saga bị treo quá thời gian (Timeout Handler 10 phút). | - Logic Rollback hoàn chỉnh trong `BookingSagaOrchestrator.java`.<br>- Scheduled job tự động dọn dẹp booking quá hạn chưa thanh toán (Expire Bookings).<br>- Test log chứng minh ghế được giải phóng trở lại khi giao dịch thất bại. |
| **TV3 (Flight)** | - Xây dựng API nâng cao cho Gate Agent: đổi cửa ra máy bay, cập nhật giờ khởi hành thực tế.<br>- Hoàn thiện API tra cứu thông tin vé cho nhân viên sân bay tại cửa soát vé (Gate Check-in) bằng Barcode/PNR.<br>- Tối ưu hóa Nginx route cho Flight Service (`/api/v1/flights/**`). | - Bộ API dành cho Gate Agent theo tài liệu `SRS.md`.<br>- API tra cứu tình trạng vé nhanh bằng PNR.<br>- Cập nhật Postman Collection cho kịch bản bay bị delay. |
| **TV4 (Payment)** | - Cài đặt logic bồi hoàn: lắng nghe `CancelPaymentCommand` hoặc `RefundPaymentCommand`.<br>- Gọi API Refund của cổng VNPay/MoMo Sandbox (hoặc mock) để hoàn tiền.<br>- Ghi bản ghi vào bảng `refunds` với trạng thái `REFUNDED` và mã giao dịch đối soát.<br>- Phát event `PaymentRefunded` thông báo cho Orchestrator. | - Service `RefundHandler.php` xử lý hoàn tiền.<br>- Bảng `refunds` ghi nhận đầy đủ `refund_id`, `payment_id`, `amount`, `reason`.<br>- Test case hoàn tiền mô phỏng pass 100%. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt Consumer lắng nghe `RestoreVoucherCommand` trong C#.<br>- Cập nhật trạng thái voucher từ `PENDING_USE` trở lại `AVAILABLE`, tăng lại số lượt dùng.<br>- Ghi log sự kiện hoàn voucher vào MongoDB audit trail.<br>- Phát event `VoucherRestored` trả về cho Booking Orchestrator. | - Code bồi hoàn voucher trong `loyalty-voucher-service`.<br>- Test case rollback voucher khi thanh toán thất bại.<br>- MongoDB audit trail ghi lại dòng đời voucher (Created → Locked → Restored). |

---

### SPRINT 7: CQRS, DOCKER IMAGES & FRONTEND FLOWS

> **Thời gian dự kiến:** 09/11/2026 – 18/11/2026 (~10 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Triển khai mô hình CQRS tại `analytics-reporting-service` (Python FastAPI): Đọc sự kiện từ RabbitMQ để dựng Read-Model denormalized trên MongoDB. Viết Dockerfile cho từng service (multi-stage build) và `docker-compose.yml` tổng thể tại thư mục gốc. Hoàn thiện FE web-client: luồng đặt vé → thanh toán E2E + trang quản lý voucher, xem chính sách, quảng cáo. FE web-admin: Dashboard biểu đồ + quản lý chuyến bay.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. FastAPI Analytics tiêu thụ các events (`BookingCreated`, `PaymentCompleted`, `FlightCompleted`) và tự động tổng hợp số liệu vào MongoDB Read-Models (Doanh thu theo ngày/chuyến bay, Tỷ lệ lấp đầy ghế, Thống kê hạng thẻ).  
> 2. Một lệnh `docker compose up -d --build` từ thư mục gốc khởi động trọn vẹn toàn bộ containers (6 app services, 2 frontends, 1 nginx gateway, postgres, mongo, redis, rabbitmq) lên trạng thái Healthy.  
> 3. FE web-client: luồng đặt vé E2E hoạt động hoàn chỉnh (tìm chuyến → chọn ghế → thanh toán → xem vé).  
> 4. FE web-admin: Dashboard hiển thị biểu đồ thống kê trực quan dữ liệu từ Analytics Service.

#### Luồng CQRS (tham chiếu):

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

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tối ưu hóa Dockerfile cho toàn bộ services (Multi-stage build: Node.js alpine, Go scratch/distroless, Java JRE headless, PHP fpm-alpine, .NET non-root, FastAPI uvicorn).<br>- Cấu hình `docker-compose.yml` gốc: `healthcheck`, `depends_on: { condition: service_healthy }`, networks `aero-network`, thứ tự khởi động (DB → Broker → Backend → Gateway → Frontend).<br>- FE web-client: Luồng đặt vé E2E (tìm chuyến → chọn ghế → thanh toán → xem vé), trang quản lý voucher cá nhân, trang xem chính sách, trang quảng cáo.<br>- FE web-admin: Tích hợp biểu đồ thống kê (Chart.js/Recharts), quản lý CRUD chuyến bay. | - File `docker-compose.yml` gốc chạy mượt mà, tổng dung lượng RAM dưới 4.5 GB.<br>- FE client luồng đặt vé hoàn chỉnh + trang voucher/chính sách/quảng cáo.<br>- Admin dashboard biểu đồ doanh thu và tải chuyến bay. |
| **TV2 (Booking)** | - Tối ưu hóa cấu hình JVM cho Spring Boot (`-Xms256m -Xmx512m`) tiết kiệm RAM trong container.<br>- Tối ưu Connection Pool HikariCP kết nối PostgreSQL và connection timeout Redis.<br>- Kiểm tra profile môi trường (`application-docker.yml`), xóa bỏ các biến hardcoded.<br>- Hỗ trợ tích hợp dữ liệu Admin Dashboard: API danh sách booking theo trạng thái. | - File `Dockerfile` tối ưu Spring Boot (image < 200MB).<br>- Cấu hình HikariCP tối ưu chống cạn kiệt connection pool.<br>- Endpoint `GET /api/v1/admin/bookings` cho Admin. |
| **TV3 (Flight)** | - Tối ưu Dockerfile Go sử dụng `scratch` hoặc `alpine` (image < 30MB).<br>- Kiểm tra đóng connection gRPC/HTTP client đúng cách tránh rò rỉ socket descriptor.<br>- Đảm bảo indexes PostgreSQL `flight_db` trên các cột tìm kiếm (`origin_code`, `destination_code`, `departure_date`).<br>- Viết cron job giả lập chuyến bay cất cánh/hoàn thành (`FlightDeparted`, `FlightCompleted`) bắn vào RabbitMQ. | - Docker image Go siêu nhẹ, khởi động tức thì 1 giây.<br>- SQL bổ sung chỉ mục tối ưu tốc độ truy vấn.<br>- Job tự động cập nhật trạng thái chuyến bay định kỳ. |
| **TV4 (Payment)** | - Tối ưu Dockerfile PHP-FPM + Opcache enabled cho Laravel.<br>- Cấu hình worker RabbitMQ chạy ngầm bằng Supervisor hoặc daemon container.<br>- Đảm bảo an toàn bảo mật: che giấu thông tin nhạy cảm của khách hàng trong log giao dịch.<br>- Xử lý các lỗi edge-cases phát sinh trong quá trình tích hợp hệ thống. | - Dockerfile Laravel cache config/route (`artisan config:cache`).<br>- Container worker tự khởi động lại khi gặp sự cố.<br>- Log hệ thống thanh toán đạt chuẩn bảo mật thông tin tài chính. |
| **TV5 (Loyalty & Analytics)** | - Viết background consumer trong Python FastAPI (dùng `aio-pika` hoặc `pika`) lắng nghe tất cả events nghiệp vụ.<br>- Xây dựng Read-Model trong MongoDB `reporting_db`: `daily_revenue`, `flight_occupancy`, `route_popularity`.<br>- Xây dựng API Query tốc độ cao: `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/occupancy-rate`.<br>- Xây dựng API cộng điểm tự động khi nhận event `FlightCompleted`.<br>- Tối ưu Dockerfile .NET Core (non-root user) và FastAPI (uvicorn + gunicorn workers). | - Module consumer RabbitMQ chạy ổn định bằng asyncio trong Python.<br>- Dữ liệu denormalized cập nhật tức thì khi có event.<br>- API analytics trả JSON tối ưu cho biểu đồ Dashboard.<br>- Dockerfile tối ưu cho cả 2 service C# và Python. |

---

### SPRINT 8: POLISH, TEST, README & CODE FREEZE
 
> **Thời gian dự kiến:** 19/11/2026 – 22/11/2026 (~4 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Kiểm thử tích hợp đầu-cuối (E2E) toàn bộ hệ thống qua Postman/Newman CLI. Đo kiểm hiệu năng (Load/Stress Testing) bằng k6. Viết `README.md` hướng dẫn chạy hệ thống chi tiết. Đóng băng mã nguồn (Code Freeze). CI/CD & GitHub Actions (nếu kịp thời gian).

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Bộ kịch bản Postman E2E (tối thiểu 10 scenarios gồm cả Happy Path và Unhappy Path) chạy tự động qua Newman pass 100%.  
> 2. Kịch bản k6 Load Test chứng minh hệ thống xử lý ổn định ở mức tối thiểu 150 requests/second với tỷ lệ lỗi < 1%.  
> 3. File `README.md` hoàn chỉnh tại thư mục gốc có hướng dẫn chạy hệ thống chi tiết từng bước.  
> 4. Đóng băng mã nguồn: Toàn bộ PR merge vào `develop`, tag release `v1.0.0-rc1`. Không bổ sung tính năng mới, chỉ hotfix lỗi nghiêm trọng.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tổng hợp và hoàn thiện `README.md` gốc: hướng dẫn cài đặt, yêu cầu phần cứng, biến môi trường, các cổng truy cập, tài khoản mẫu.<br>- Viết Postman E2E Test Suite (Newman CLI): mô phỏng luồng Đăng ký → Tìm chuyến bay → Giữ ghế → Thanh toán → Xem vé → Thống kê.<br>- Viết kịch bản k6 Load Test kiểm thử luồng tìm kiếm chuyến bay và đặt vé.<br>- CI/CD GitHub Actions (nếu kịp): lint + build + test.<br>- Điều hành phiên rà soát Code Freeze, kiểm tra bảo mật (secret keys, passwords không bị lộ trong git).<br>- Tag release `v1.0.0-rc1` trên Git repository. | - File `README.md` chuẩn Markdown có sơ đồ Mermaid và hướng dẫn chi tiết.<br>- File `AERO_SOA_E2E.postman_collection.json` pass toàn bộ kịch bản.<br>- File `load-test.js` (k6) kèm báo cáo hiệu năng.<br>- Tag release `v1.0.0-rc1`. |
| **TV2 (Booking)** | - Rà soát toàn bộ các điểm nghẽn concurrency của Booking Service.<br>- Tinh chỉnh thời gian timeout Redlock và RabbitMQ message acknowledgment.<br>- Viết integration test cho toàn bộ luồng Saga (Testcontainers hoặc Docker mock).<br>- Stress test kịch bản 500 người cùng tranh mua 10 vé cuối cùng → xác nhận không overbooking. | - Bộ Spring Boot Integration Tests pass 100%.<br>- Fix triệt để edge-case client disconnect giữa phiên đặt vé.<br>- Báo cáo stress test xác nhận không overbooking. |
| **TV3 (Flight)** | - Benchmark đo kiểm p95 response time của Flight Catalog < 25ms.<br>- Kiểm tra và đóng connection gRPC/HTTP client đúng cách tránh rò rỉ socket.<br>- Cập nhật tài liệu API quản trị danh mục bay. | - Kết quả benchmark p95 response time.<br>- Fix rò rỉ connection (nếu phát hiện).<br>- Tài liệu API Flight Service cập nhật. |
| **TV4 (Payment)** | - Hoàn thiện module đối soát thanh toán (Reconciliation) giữa Payment DB và cổng thanh toán.<br>- Xử lý triệt để trường hợp Webhook gửi trễ hoặc lặp nhiều lần (test duplicate 5 lần → idempotent).<br>- Cung cấp API báo cáo dòng tiền: `GET /api/v1/admin/payments/summary`. | - Logic đối soát thanh toán hoàn tất.<br>- Test script idempotent pass 100%.<br>- Endpoint admin payment summary. |
| **TV5 (Loyalty & Analytics)** | - Kiểm tra tính chính xác dữ liệu Read-Model so với Write-Model.<br>- Đánh MongoDB indexes cho các collection analytics để dashboard load dưới 1 giây.<br>- Khắc phục mọi lỗi dữ liệu không đồng bộ giữa Read-Model và Write-Model. | - Báo cáo kiểm tra tính chính xác số liệu doanh thu và dặm bay.<br>- Script tạo MongoDB index cho các trường query thường xuyên.<br>- Dashboard load dưới 1 giây. |

---

### SPRINT 9: BUFFER, DEMO VIDEO & TÀI LIỆU NỘP GIẢNG VIÊN

> **Thời gian dự kiến:** 23/11/2026 – 01/12/2026 (~9 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Dành khoảng đệm (Buffer) an toàn cho các thành viên tập trung ôn thi kết thúc học phần. Quay video demo hoàn chỉnh các kịch bản sử dụng thực tế (Happy/Unhappy path). Hoàn thiện bộ slide thuyết trình kiến trúc chuyên nghiệp và đồng bộ toàn bộ tài liệu kỹ thuật trong thư mục `shared/docs/`.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Video demo chất lượng cao (1080p, 7-10 phút) có lồng tiếng/thuyết minh, ghi lại trọn vẹn kịch bản đặt vé, luồng bồi hoàn Saga, và màn hình quản trị nội bộ.  
> 2. Bộ Slide thuyết trình (PDF/PowerPoint) cấu trúc chặt chẽ: Nêu rõ bài toán, Kiến trúc tổng thể, Bounded Contexts, Cơ chế Saga & Redlock, Demo kết quả và Bài học kinh nghiệm (30-35 slides).  
> 3. Thư mục `shared/docs/` được cập nhật khớp 100% với hiện trạng mã nguồn thực tế; file `README.md` ở thư mục gốc có hướng dẫn chạy hệ thống chi tiết từng bước.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tổng hợp và hoàn thiện `README.md` gốc: Hướng dẫn cài đặt, yêu cầu phần cứng, biến môi trường, các cổng truy cập, tài khoản mẫu.<br>- Biên tập và dựng Video Demo tổng thể dự án (ghép nối các phân cảnh của từng thành viên).<br>- Soạn thảo Slide thuyết trình phần: Tổng quan đề tài, Kiến trúc Microservices, DevOps/Docker CI, Gateway & Bảo mật.<br>- Review toàn diện tài liệu môn học trước khi nộp. | - File `README.md` chuẩn Markdown, có sơ đồ Mermaid và GIF demo.<br>- Video Demo hoàn chỉnh (link YouTube unlisted hoặc file MP4).<br>- Bộ Slide thuyết trình nhóm hoàn chỉnh (30-35 slides). |
| **TV2 (Booking)** | - Viết tài liệu kỹ thuật chi tiết mô tả thuật toán Saga & Redlock vào `shared/docs/Saga_Transaction_Flow.md`.<br>- Chuẩn bị kịch bản demo: Show log RabbitMQ, sự thay đổi trạng thái MongoDB, việc giải phóng Redis lock khi lỗi.<br>- Soạn Slide phần: Saga Orchestration, Quản lý trạng thái, Giải pháp chống overbooking. | - Bản cập nhật chi tiết `shared/docs/Saga_Transaction_Flow.md`.<br>- Screen recording demo saga trong MongoDB Compass và RabbitMQ Dashboard.<br>- Phần nội dung slide phụ trách. |
| **TV3 (Flight)** | - Cập nhật tài liệu API Flight Service và hướng dẫn gọi gRPC vào `shared/docs/APIs.md`.<br>- Chuẩn bị kịch bản demo tìm kiếm chuyến bay qua Redis Cache và gRPC liên dịch vụ.<br>- Soạn Slide phần: Hiệu năng cao với Go, Kiến trúc gRPC nội bộ, Chiến lược Caching. | - Bản cập nhật tài liệu gRPC và REST của Flight Catalog.<br>- Phân đoạn demo tìm kiếm và sơ đồ ghế máy bay.<br>- Phần nội dung slide phụ trách. |
| **TV4 (Payment)** | - Cập nhật tài liệu tích hợp cổng thanh toán Sandbox vào `shared/docs/APIs.md`.<br>- Chuẩn bị kịch bản demo VNPay Sandbox (quét QR/nhập thẻ test) và thanh toán thất bại kích hoạt bồi hoàn.<br>- Soạn Slide phần: Idempotent payment, Tích hợp cổng thanh toán bên thứ ba, An toàn dữ liệu. | - Tài liệu hướng dẫn cấu hình Sandbox VNPay/MoMo.<br>- Phân đoạn demo thanh toán sandbox có IPN callback log.<br>- Phần nội dung slide phụ trách. |
| **TV5 (Loyalty & Analytics)** | - Cập nhật tài liệu CQRS và cơ chế đồng bộ dữ liệu vào `shared/docs/Database_Design.md`.<br>- Chuẩn bị kịch bản demo: Tích điểm hội viên, áp dụng voucher, biểu đồ phân tích Dashboard.<br>- Soạn Slide phần: CQRS FastAPI, Báo cáo phân tích dữ liệu, Hệ thống khách hàng thân thiết. | - Bản cập nhật tài liệu CQRS và MongoDB Read-Model.<br>- Phân đoạn demo voucher và Dashboard analytics.<br>- Phần nội dung slide phụ trách. |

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
*Tài liệu này là cam kết kỹ thuật chính thức của toàn đội dự án AERO_SOA. Mọi thay đổi về phạm vi hoặc tiến độ bắt buộc phải thông qua Tech Lead và được cập nhật trực tiếp vào file này.*
