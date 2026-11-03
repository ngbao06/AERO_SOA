# KẾ HOẠCH TỔNG THỂ DỰ ÁN AERO_SOA (PROJECT PLAN)
## Hệ Thống Đặt Vé Máy Bay Phân Tán — Kiến Trúc Vi Dịch Vụ Python/FastAPI Chuẩn Hóa

- **Phiên bản:** 2.0.0
- **Ngày ban hành:** 03/11/2026
- **Tác giả:** Senior Software Architect & Tech Lead
- **Áp dụng cho:** Toàn bộ thành viên đội dự án AERO_SOA (5 Thành viên)
- **Tài liệu tham chiếu chuẩn:**
  - `AGENTS.md`
  - `shared/docs/SRS.md`
  - `shared/docs/Database_Design.md`
  - `shared/docs/APIs.md`
  - `shared/docs/Saga_Transaction_Flow.md`
  - `shared/docs/Folder_Structure.md`
  - `shared/docs/Git_Commit_Convention.md`

---

## 1. GIỚI THIỆU TỔNG QUAN & CHIẾN LƯỢC TIẾP CẬN

### 1.1. Bối cảnh & Tuyên bố Sứ mệnh Hệ thống
AERO_SOA là hệ thống đặt vé máy bay trực tuyến chịu tải cao, tuân thủ chặt chẽ kiến trúc **Microservices chuẩn hóa toàn diện trên nền tảng Python/FastAPI**, kết hợp **Domain-Driven Design (DDD)**, **Event-Driven Architecture (EDA)**, **Saga Orchestration** và **CQRS**. Hệ thống bao gồm 6 microservices nghiệp vụ độc lập, 1 cổng API Gateway tập trung (FastAPI), và 2 ứng dụng Frontend (Client & Admin) bằng React/Vite.

Hệ thống được thiết kế và triển khai bởi đội ngũ 5 thành viên trong khuôn khổ đồ án Kiến trúc Hướng Dịch vụ (SOA/Microservices). Điểm cốt lõi là giải quyết trọn vẹn bài toán **Giao dịch Phân tán (Distributed Transactions)** thông qua mô hình **Saga Orchestration** (không dùng 2-Phase Commit), bảo đảm tính nhất quán cuối cùng (Eventual Consistency), chống bán vé trùng (Overbooking) bằng Redis Distributed Lock kết hợp Lua script và PostgreSQL Optimistic Locking, cùng xử lý bất đồng bộ qua RabbitMQ (`aio-pika`).

```mermaid
graph TD
    Client["Web Client (React/Vite :3000)"] --> Gateway["FastAPI API Gateway (:8080)"]
    Admin["Web Admin (React/Vite :3001)"] --> Gateway
    
    Gateway -->|"Reverse Proxy (HTTPX)"| Identity["Identity & Notification (:8085 FastAPI)"]
    Gateway -->|"Reverse Proxy (HTTPX)"| Flight["Flight Catalog (:8081 FastAPI)"]
    Gateway -->|"Reverse Proxy (HTTPX)"| Booking["Booking & Seat (:8082 FastAPI - Orchestrator)"]
    Gateway -->|"Reverse Proxy (HTTPX)"| Payment["Payment (:8083 FastAPI)"]
    Gateway -->|"Reverse Proxy (HTTPX)"| Loyalty["Loyalty & Voucher (:8084 FastAPI)"]
    Gateway -->|"Reverse Proxy (HTTPX)"| Analytics["Analytics & Reporting (:8086 FastAPI)"]

    Booking -->|"REST Internal (HTTPX)"| Flight
    Booking -->|"REST Internal (HTTPX)"| Loyalty
    Booking -->|"REST Internal (HTTPX)"| Payment
    
    Booking -.->|"Commands / Events"| RabbitMQ[("RabbitMQ Broker (:5672)")]
    RabbitMQ -.-> Payment
    RabbitMQ -.-> Loyalty
    RabbitMQ -.-> Identity
    RabbitMQ -.-> Analytics

    subgraph Data Layer ["Tầng Dữ Liệu Docker"]
        Postgres[("PostgreSQL (:5432)")]
        Mongo[("MongoDB (:27017)")]
        Redis[("Redis (:6379)")]
        Mailpit[("Mailpit SMTP (:1025/:8025)")]
    end
```

---

### 1.2. Phân công Vai trò & Quyền sở hữu (Ownership Matrix)

Toàn bộ backend và API Gateway sử dụng **Python 3.14 + FastAPI + Pydantic v2 + SQLAlchemy async / PyMongo async**.

| Thành viên | Vai trò Kỹ thuật | Service / Module phụ trách | CSDL & Công nghệ Sở hữu |
| :--- | :--- | :--- | :--- |
| **Thành viên 1 (Leader)** | Architect, DevOps & Frontend Lead | `api_gateway`, `identity_notification`, `frontend` (web-client, web-admin) | FastAPI (`:8080`, `:8085`), React (Vite), PostgreSQL (`identity_db`), MongoDB (`notification_logs`), Redis (`token blacklist/refresh`), Mailpit |
| **Thành viên 2** | Core Backend & Distributed Systems Lead | `booking_seat` (Saga Orchestrator trung tâm) | FastAPI (`:8082`), SQLAlchemy async, PostgreSQL (`booking_db`), MongoDB (`saga_instance_states`), Redis Distributed Lock (`lock:seat`), `aio-pika` |
| **Thành viên 3** | High-Performance Catalog Engineer | `flight_catalog` | FastAPI (`:8081`), SQLAlchemy async, PostgreSQL (`flight_db`), Redis Cache (`cache:flight_search`), MongoDB (`flight_status_updates`) |
| **Thành viên 4** | Financial & Transaction Engineer | `payment` | FastAPI (`:8083`), SQLAlchemy async, PostgreSQL (`payment_db`), Redis Idempotency (`idempotency:payment`), VNPay/MoMo Sandboxes, `aio-pika` |
| **Thành viên 5** | Loyalty & Business Intelligence Engineer | `loyalty_voucher` & `analytics_reporting` | FastAPI (`:8084`, `:8086`), SQLAlchemy async, PyMongo async, PostgreSQL (`loyalty_db`), MongoDB (`loyalty_audit`, `reporting_db` CQRS Read-Model) |

---

### 1.3. Hai Trụ Cột Chiến Lược

#### Trụ cột 1: Contract-First (Giao ước trước, Mã nguồn sau)
- Mọi định dạng trao đổi dữ liệu REST (OpenAPI/Swagger YAML tại `shared/contracts/`) và sự kiện bất đồng bộ qua RabbitMQ (JSON Schema tại `shared/contracts/events/`) đều được định nghĩa, kiểm duyệt và đóng băng **trước khi viết bất kỳ dòng mã logic nào**.
- Các service giao tiếp đồng bộ nội bộ bằng REST thông qua các endpoint `/internal/...` đã chuẩn hóa trong `flight_contract.yaml`, `booking_contract.yaml`, `payment_contract.yaml`, `loyalty_contract.yaml`.
- Pydantic v2 models trong `schemas/` được sinh hoặc ánh xạ chính xác từ OpenAPI contract, đảm bảo không phá vỡ tương thích.

#### Trụ cột 2: Infrastructure-First & Local Host Execution
- Hạ tầng lưu trữ và message broker (PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit) chạy cô lập trong container qua `infrastructure/docker-compose.yml`.
- Các service backend và gateway chạy trực tiếp trên Windows bằng một virtual environment (`.venv`) tập trung tại thư mục gốc, giúp tối ưu RAM, nạp lại mã nguồn tức thì (Hot-Reload qua Uvicorn), debug thuận tiện và loại bỏ hoàn toàn nguy cơ tràn RAM (OOM) khi phát triển cục bộ.

---

### 1.4. Cam kết Khối lượng & Nguyên tắc Làm việc Nhóm

- **Định mức thời gian:** Mỗi thành viên cam kết dành **10 – 12 giờ/tuần** cho dự án. Khối lượng được chia nhỏ thành các task 2-3 giờ, bảo đảm tiến độ đều đặn.
- **Quy trình Git & Nhánh (Git Feature-Branch Workflow):**
  - Nhánh bảo vệ: `main` (Production-ready, chỉ merge khi có release tag), `develop` (Tích hợp staging).
  - Nhánh tính năng: `feature/<service-name>/<short-description>` (Ví dụ: `feature/booking/seat-lock-lua`).
  - Quy ước commit: Bắt buộc tuân thủ `shared/docs/Git_Commit_Convention.md` (chuẩn Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
- **Quy chuẩn Code Review & Pull Request (PR):**
  - Mọi PR vào `develop` bắt buộc phải có ít nhất **1 approval** từ Leader hoặc chủ sở hữu service liên đới trực tiếp.
  - Mỗi PR phải đính kèm minh chứng: Kết quả chạy Unit Test / pytest log / Postman collection thành công.
- **Nhịp sinh hoạt & Đồng bộ (Agile Cadence):**
  - **Daily Async Standup (22:00 mỗi ngày qua Discord/Telegram):** Trả lời 3 câu: (1) Hôm nay đã làm gì? (2) Ngày mai sẽ làm gì? (3) Đang bị block chỗ nào?
  - **Weekly Sprint Sync (Chủ nhật, 20:00 - 21:30):** Demo tính năng tuần, nghiệm thu tiêu chí Definition of Done (DoD), retrospect và unblock rủi ro cho tuần tiếp theo.

---

## 2. KẾ HOẠCH CHI TIẾT THEO SPRINT (CHUẨN HÓA PYTHON/FASTAPI)

```mermaid
gantt
    title LỘ TRÌNH DỰ ÁN AERO_SOA (CHUẨN HÓA PYTHON/FASTAPI)
    dateFormat  YYYY-MM-DD
    section Đã hoàn thành
    Sprint 0 - Tài liệu và Thiết kế         :done, s0, 2026-09-14, 7d
    section Đang thực hiện & Nghiệm thu
    Sprint 1 - Contract và Infrastructure    :active, s1, 2026-09-21, 7d
    Sprint 2 - Seeder và API Skeleton        :active, s2, 2026-09-28, 7d
    section Sắp tới
    Sprint 3 - CRUD Logic và Home FE         :s3, after s2, 9d
    Sprint 4 - REST Nội bộ & Payment Sandbox :s4, after s3, 8d
    Sprint 5 - Saga & RabbitMQ Forward Flow  :s5, after s4, 10d
    Sprint 6 - Compensation & FastAPI Gateway:s6, after s5, 8d
    Sprint 7 - CQRS Analytics & FE Flows     :s7, after s6, 10d
    Sprint 8 - E2E Testing, k6 & README      :s8, after s7, 6d
    Sprint 9 - Buffer, Video Demo & Finalize :s9, after s8, 7d
```

---

### SPRINT 0: TÀI LIỆU & THIẾT KẾ KIẾN TRÚC ✅ HOÀN THÀNH

> **Trạng thái:** Hoàn thành  
> **Thời gian:** 12/09/2026 – 16/09/2026

**Sản phẩm đã bàn giao:**
- ✅ `shared/docs/SRS.md` — Đặc tả yêu cầu phần mềm IEEE 830 (nghiệp vụ hàng không, Bounded Contexts, Saga).
- ✅ `shared/docs/Database_Design.md` — Thiết kế CSDL Polyglot (PostgreSQL, MongoDB, Redis).
- ✅ `shared/docs/APIs.md` — Đặc tả API Gateway và hợp đồng REST nội bộ.
- ✅ `shared/docs/Saga_Transaction_Flow.md` — Thiết kế Saga Orchestration & ma trận bồi hoàn.
- ✅ `shared/docs/Folder_Structure.md` — Cấu trúc thư mục Monorepo chuẩn hóa Python/FastAPI.
- ✅ `shared/docs/Git_Commit_Convention.md` — Quy ước commit & branching.
- ✅ `shared/docs/PROJECT_PLAN.md` — Kế hoạch tổng thể dự án.

---

### SPRINT 1: CONTRACT, HẠ TẦNG DOCKER & KHUNG DỰ ÁN FASTAPI 🔄 ĐANG NGHIỆM THU

> **Trạng thái:** Đang căn chỉnh và nghiệm thu chuẩn tài liệu & hạ tầng  
> **Thời gian:** 16/09/2026 – 21/09/2026

**Sản phẩm đang bàn giao & nghiệm thu:**

| Hạng mục | Chi tiết |
| :--- | :--- |
| **Contracts (Đóng băng)** | `shared/contracts/` — **7 file OpenAPI YAML** (`gateway_contract.yaml`, `flight_contract.yaml`, `booking_contract.yaml`, `payment_contract.yaml`, `loyalty_contract.yaml`, `identity_contract.yaml`, `analytics_contract.yaml`) + thư mục `events/` chứa JSON Schema các sự kiện Saga. Đã chuẩn hóa toàn bộ mô tả sang Python/FastAPI và REST nội bộ. `flight_contract.proto` đánh dấu [FUTURE / NOT ACTIVE]. |
| **Init-DB Scripts** | `infrastructure/init-db/` — 8 files: `00_init_roles.sh`, `01_flight_db.sql` đến `05_payment_db.sql`, `06_init_mongo.js`, `99_grant_permissions.sh`. Tạo tự động toàn bộ schema SQL và NoSQL khi khởi chạy Docker hạ tầng. |
| **Docker Compose Hạ tầng** | `infrastructure/docker-compose.yml` — Chỉ chạy PostgreSQL (5 DB riêng biệt), MongoDB, Redis, RabbitMQ Management, và Mailpit. Toàn bộ backend chạy trực tiếp trên Windows host. |
| **Khung dự án Backend** | Chuẩn hóa toàn bộ 6 services và API Gateway trên nền tảng **Python/FastAPI**: `src/gateway/api_gateway` (8080), `src/backend/flight_catalog` (8081), `src/backend/booking_seat` (8082), `src/backend/payment` (8083), `src/backend/loyalty_voucher` (8084), `src/backend/identity_notification` (8085), `src/backend/analytics_reporting` (8086). Mỗi service có endpoint `/health`, `/ready` hoạt động và tài liệu tự động `/docs`. |
| **Khung dự án Frontend** | `src/frontend/web-client` và `src/frontend/web-admin` (React/Vite). Build pass `npm run build` thành công, proxy trỏ về `http://127.0.0.1:8080`. |

---

### SPRINT 2: DATABASE SEEDER & API SKELETON 🔄 ĐANG NGHIỆM THU

> **Trạng thái:** Đang nghiệm thu (Skeleton và Seeder đã cài đặt, đang chuẩn hóa contracts và diagrams đồng bộ)  
> **Thời gian:** 22/09/2026 – 28/09/2026

**Sản phẩm đang bàn giao & nghiệm thu:**

| Hạng mục | Chi tiết |
| :--- | :--- |
| **Seeder Data** | File seeder SQL/JSON cho từng database: Sân bay (SGN, HAN, DAD...), hãng bay, sơ đồ máy bay, chuyến bay mẫu, tài khoản mẫu (`PASSENGER`, `ADMIN`, `GATE_AGENT`), voucher chào mừng và phân cấp thẻ thành viên. Kèm script PowerShell `scripts/seed_data.ps1`. |
| **API Skeleton** | Hoàn thiện khung toàn bộ REST API endpoints theo `shared/docs/APIs.md` bằng FastAPI `APIRouter` tại 6 services và Gateway. Định nghĩa đầy đủ Pydantic v2 schemas cho input/output. Các API trả về đúng cấu trúc Response Envelope chuẩn (`success`, `data`, `error`, `meta`). Đã pass 19/19 pytest test cases. |

---

### SPRINT 3: CRUD LOGIC & HOME FRONTEND

> **Thời gian dự kiến:** 29/09/2026 – 07/10/2026 (9 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Cài đặt đầy đủ logic nghiệp vụ CRUD tại từng service bằng Python/FastAPI theo `shared/docs/SRS.md`. Hoàn thiện trang Home cho Web Client (React/Vite) bao gồm: Xác thực người dùng (đăng ký, đăng nhập), widget tìm kiếm chuyến bay, danh sách vé khuyến mãi, vouchers và bố cục hoàn chỉnh.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Toàn bộ API CRUD có logic nghiệp vụ hoạt động đúng theo SRS, test pass qua Postman và pytest.  
> 2. Redis Distributed Lock kết hợp Lua script và PostgreSQL Optimistic Locking chặn được race condition khi 2 request đồng thời đặt cùng 1 ghế → 1 thành công (HTTP 200/201), 1 nhận lỗi `409 Conflict` (`SEAT_ALREADY_LOCKED`).  
> 3. Trang Home web-client responsive, đầy đủ widget, đăng ký/đăng nhập thành công với JWT token.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Hoàn thiện Authentication & User Profile trong `identity_notification`: Băm mật khẩu Argon2, cấp phát Access Token (15 phút) và Refresh Token (7 ngày lưu Redis).<br>- Viết FastAPI dependencies: `get_current_user`, `require_role(...)`.<br>- Viết API `POST /api/v1/auth/refresh-token` và `POST /api/v1/auth/logout` (thu hồi token qua Redis Blacklist `jti`).<br>- FE web-client: Hoàn thiện trang Home (đăng ký, đăng nhập, widget tìm kiếm chuyến bay, mock kết quả, best sellers, vouchers). | - Module Auth FastAPI hoạt động đầy đủ.<br>- Dependencies phân quyền JWT RS256.<br>- Trang Home web-client đẹp, responsive, kết nối API auth thành công. |
| **TV2 (Booking)** | - Cài đặt logic nghiệp vụ CRUD Booking bằng SQLAlchemy async: tạo booking PENDING, xem chi tiết, hủy booking.<br>- Tích hợp `redis-py` (asyncio) cài đặt thuật toán Redis Distributed Lock cho ghế với TTL 300 giây (5 phút).<br>- Key pattern: `lock:seat:{flightId}:{seatNumber}` mang giá trị `ownership_token` (UUID).<br>- Cài đặt giải phóng Lock an toàn bằng Lua Script: chỉ xóa khi token khớp. Cập nhật optimistic lock trên PostgreSQL `seats` (`status = 'LOCKED'`, `version = version + 1`, `locked_until`). | - API `POST /api/v1/seats/lock` và `POST /api/v1/bookings`.<br>- Module `SeatLockManager` dùng `redis.asyncio` và Lua script.<br>- Pytest test script chứng minh chặn race condition khi tranh chấp ghế. |
| **TV3 (Flight)** | - Cài đặt logic CRUD cho sân bay, hãng bay, máy bay, lịch chuyến bay bằng SQLAlchemy async.<br>- Tích hợp Redis Cache kết quả tìm kiếm chuyến bay (`cache:flight_search:{query_hash}`, TTL 60-120 giây).<br>- Cài đặt cơ chế xóa cache (Invalidation) khi Admin cập nhật thông tin chuyến bay.<br>- API quản trị: đổi trạng thái chuyến bay (`SCHEDULED`, `DELAYED`, `BOARDING`, `DEPARTED`, `CANCELLED`). | - API flight search có Redis cache (response time < 15ms khi cache hit).<br>- CRUD hoàn chỉnh cho Catalog hàng không.<br>- Pytest test suite cho Flight Catalog. |
| **TV4 (Payment)** | - Viết module thanh toán: sinh URL Sandbox VNPay (HMAC-SHA512) và MoMo signature.<br>- Cài đặt Redis Idempotency: chặn trùng request thanh toán 24h dựa vào header `Idempotency-Key`.<br>- API `POST /api/v1/payments/create-url` trả về URL redirect sang Sandbox Gateway.<br>- Viết Mock Gateway endpoint phục vụ test tự động không phụ thuộc Internet. | - Service `VNPayGateway` và `MoMoGateway` bằng Python.<br>- FastAPI Dependency `check_idempotency` lưu kết quả vào Redis.<br>- Test cURL sinh URL thanh toán VNPay hợp lệ. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt thuật toán tính điểm dặm bay theo khoảng cách và hạng vé (Economy x1, Business x2).<br>- Cài đặt logic phân hạng thẻ tự động (`SILVER`, `GOLD`, `DIAMOND`) theo quy tắc cấu hình.<br>- Logic kiểm tra voucher hợp lệ: hạn dùng, số lượt tối đa, giá trị đơn tối thiểu.<br>- Kết nối MongoDB `reporting_db` bằng PyMongo async sẵn sàng. | - Service `LoyaltyService` và `VoucherService` trong `loyalty_voucher`.<br>- API `POST /api/v1/vouchers/validate` tính toán số tiền giảm giá chính xác.<br>- Unit test kiểm thử điều kiện biên voucher. |

---

### SPRINT 4: REST NỘI BỘ LIÊN DỊCH VỤ & PAYMENT SANDBOX

> **Thời gian dự kiến:** 08/10/2026 – 15/10/2026 (~8 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Thiết lập kết nối đồng bộ hiệu năng cao qua REST nội bộ giữa Booking & Seat Service và Flight Catalog Service bằng `httpx.AsyncClient` (`/internal/flights/{id}/verify`). Kết nối hoàn chỉnh luồng Sandbox thanh toán thực tế (VNPay/MoMo) và xử lý Webhook/IPN. Dựng module gửi thông báo email qua Mailpit.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Booking Service gọi REST nội bộ tới Flight Catalog Service để xác thực chuyến bay và snapshot giá vé (`GET /internal/flights/{id}/verify`) qua HTTPX với độ trễ < 10ms.  
> 2. Luồng thanh toán Sandbox hoàn tất: Khách nhận `paymentUrl` → thanh toán test → Cổng gọi IPN webhook về Payment Service → kiểm tra chữ ký checksum thành công → cập nhật trạng thái `COMPLETED`.  
> 3. `identity_notification` có background worker gửi email HTML vé điện tử thành công vào Mailpit.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tích hợp module gửi email bất đồng bộ (dùng `aiosmtplib` hoặc `FastAPI-Mail`) kết nối Mailpit (`:1025`).<br>- Thiết kế template HTML vé điện tử (`e-ticket.html`) kèm mã PNR, chi tiết chuyến bay và QR code base64.<br>- FE web-client: Màn hình danh sách chuyến bay kèm bộ lọc (Giá, Hãng, Giờ bay).<br>- FE web-client: Seat Map UI tương tác — ghế trống (Xanh), đang chọn (Vàng), đã khóa/đã bán (Đỏ/Xám). | - Email vé điện tử gửi thành công vào Mailpit.<br>- Giao diện Seat Map tương tác mượt mà trên web-client.<br>- Endpoint gửi notification nội bộ hoạt động. |
| **TV2 (Booking)** | - Viết `FlightCatalogClient` trong Booking Service dùng `httpx.AsyncClient` kết nối tới `http://127.0.0.1:8081`.<br>- Tích hợp gọi `/internal/flights/{flightId}/verify` trước khi tạo booking để snapshot giá vé gốc và kiểm tra trạng thái `SCHEDULED`/`DELAYED`.<br>- Bổ sung timeout 3 giây và fallback xử lý khi Flight Catalog bận. | - Module `FlightCatalogClient` hoàn chỉnh có error handling.<br>- Integration test xác minh Booking gọi Flight qua HTTPX thành công.<br>- Log đo đạc độ trễ cuộc gọi liên dịch vụ. |
| **TV3 (Flight)** | - Hoàn thiện REST endpoint nội bộ: `GET /internal/flights/{flightId}/verify` trả về status, thời gian khởi hành, giá vé economy/business.<br>- Hoàn thiện REST endpoint `GET /internal/flights/{flightId}/seats-source` cung cấp cấu hình sơ đồ ghế từ máy bay.<br>- Đảm bảo endpoint nội bộ kiểm tra secret header `X-Internal-Service`. | - Endpoint `/internal/flights/...` hoạt động ổn định.<br>- API documentation cập nhật đầy đủ tại `/docs`.<br>- Pytest test suite cho các API nội bộ. |
| **TV4 (Payment)** | - Viết endpoint tiếp nhận Webhook/IPN: `POST /api/v1/payments/vnpay-ipn` và `/momo-ipn`.<br>- Cài đặt kiểm tra chữ ký bảo mật (Checksum/HMAC verification) chống giả mạo giao dịch.<br>- Cập nhật trạng thái `payments` thành `COMPLETED` trong PostgreSQL `payment_db`.<br>- Viết Mock Gateway endpoint cho test tự động không phụ thuộc Internet. | - Controller IPN có xác thực checksum chặt chẽ.<br>- Bảng `payments` chuyển trạng thái đúng sau IPN.<br>- Mock endpoint giả lập thanh toán thành công/thất bại. |
| **TV5 (Loyalty & Analytics)** | - Xây dựng API nội bộ áp dụng voucher: `POST /internal/vouchers/apply` (kiểm tra hạn, khóa tạm voucher).<br>- Xây dựng API nội bộ hoàn voucher: `POST /internal/vouchers/restore` (mở lại voucher khi giao dịch hủy).<br>- Viết Pydantic schemas cho các command/event của Loyalty. | - Apply/restore voucher bảo đảm tính nguyên tử.<br>- Unit test: 1 voucher không áp dụng cho 2 đơn cùng lúc. |

---

### SPRINT 5: SAGA ORCHESTRATION & RABBITMQ (CHIỀU THUẬN — FORWARD FLOW)

> **Thời gian dự kiến:** 16/10/2026 – 27/10/2026 (~12 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Thiết lập cấu hình RabbitMQ tập trung (Topic Exchanges, Queues, Routing Keys, DLQ). Cài đặt máy trạng thái **Saga Orchestrator** bằng Python (`aio-pika`) tại `booking_seat`. Hiện thực hóa trọn vẹn luồng giao dịch phân tán chiều thuận: Tạo Booking → Khóa ghế → Áp dụng Voucher → Thanh toán → Xuất vé → Gửi thông báo vé điện tử.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. RabbitMQ Topology được khởi tạo đầy đủ qua `definitions.json` (Exchanges `aero.saga.commands`, `aero.saga.events`, các queue tương ứng cho từng service).  
> 2. Chạy kịch bản Happy Path: Đặt vé thành công → Lịch sử Saga lưu đầy đủ trong MongoDB `saga_instance_states`: `STARTED` → `SEATS_LOCKED` → `VOUCHER_APPLIED` → `PAYMENT_COMPLETED` → `TICKET_ISSUED` → `CONFIRMED`. Nhánh không voucher bỏ qua `VOUCHER_APPLIED`.  
> 3. Toàn bộ message gửi nhận tuân thủ đúng Envelope Schema chuẩn (`eventId`, `sagaId`, `correlationId`, `occurredAt`, `payload`).

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Cài đặt RabbitMQ Consumer trong `identity_notification` bằng `aio-pika` lắng nghe event `TicketIssued`.<br>- Khi nhận event `TicketIssued`, tự động kích hoạt gửi Email vé máy bay điện tử (kèm mã PNR, thông tin chuyến bay, số ghế, QR Code).<br>- FE web-client: Thiết kế màn hình Thanh toán & Tóm tắt đơn hàng (Order Summary) — tổng tiền, mã giảm giá, nút chọn phương thức thanh toán. | - Consumer `aio-pika` xử lý message idempotent.<br>- Email vé điện tử gửi thành công vào Mailpit kèm thông tin thực tế.<br>- Giao diện thanh toán hiển thị đầy đủ thông tin đơn hàng. |
| **TV2 (Booking)** | - Thiết kế cỗ máy trạng thái `BookingSagaOrchestrator` bằng Python asyncio.<br>- Cài đặt lưu vết lịch sử chuyển đổi trạng thái vào collection MongoDB `saga_instance_states` qua PyMongo async.<br>- Cấu hình publisher phát Command (`ApplyVoucherCommand`, `InitiatePaymentCommand`) và Consumer nhận Event phản hồi (`VoucherApplied`, `PaymentCompleted`).<br>- Xử lý transaction xuất vé `tickets` và chuyển trạng thái `bookings` thành `CONFIRMED` khi nhận `PaymentCompleted`. | - Class `BookingSagaOrchestrator` điều phối các bước Saga.<br>- MongoDB Document lưu chi tiết payload từng bước của Saga Instance.<br>- RabbitMQ Exchange và Queue binding definitions cấu hình bằng `aio-pika`. |
| **TV3 (Flight)** | - Viết worker lắng nghe các sự kiện chuyến bay để cập nhật tình trạng ghế.<br>- Xây dựng API đóng chuyến bay khi hết giờ check-in.<br>- Tối ưu hóa truy vấn danh sách ghế đã đặt và ghế còn trống. | - Worker Python tiêu thụ message từ RabbitMQ ổn định.<br>- API cập nhật tình trạng chuyến bay phát sự kiện `FlightStatusChanged`.<br>- Benchmark kiểm tra không memory leak trong Python async tasks. |
| **TV4 (Payment)** | - Cài đặt RabbitMQ Consumer trong Payment Service lắng nghe `InitiatePaymentCommand`.<br>- Xử lý tạo phiên thanh toán nội bộ kết nối mã giao dịch cổng thanh toán.<br>- Khi IPN/Webhook báo thành công, publish event `PaymentCompleted` lên RabbitMQ exchange `aero.saga.events`.<br>- Đảm bảo Idempotent: không tạo 2 transaction thanh toán trùng cùng `sagaId`/`paymentId`. | - Consumer command trong Payment Service.<br>- Publisher phát event `PaymentCompleted` đúng chuẩn Envelope JSON.<br>- Bảng `payment_transactions` liên kết chính xác `saga_id` và `booking_id`. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt RabbitMQ Consumer trong `loyalty_voucher` lắng nghe `ApplyVoucherCommand`.<br>- Kiểm tra điều kiện và trừ lượt voucher trong PostgreSQL, sau đó xuất bản event `VoucherApplied` lên RabbitMQ.<br>- Chuẩn bị hạ tầng consumer trong `analytics_reporting` cho việc nhận event ở Sprint 7. | - Consumer Python xử lý `ApplyVoucherCommand` và phát `VoucherApplied`.<br>- Ghi nhận biến động voucher vào MongoDB audit log.<br>- Unit test luồng nhận command và trả event. |

---

### SPRINT 6: COMPENSATING TRANSACTIONS & FASTAPI API GATEWAY (BỒI HOÀN & CỔNG ĐIỀU HƯỚNG)

> **Thời gian dự kiến:** 28/10/2026 – 08/11/2026 (~12 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Hiện thực hóa cơ chế Bồi hoàn (Compensating Transactions — Rollback Saga) khi có sự cố phát sinh (thanh toán thất bại, voucher không hợp lệ, người dùng hủy giao dịch). Hoàn thiện FastAPI API Gateway tập trung tại cổng `:8080` làm cổng duy nhất tiếp nhận request từ bên ngoài, cấu hình CORS, Rate Limiting, xác thực JWT RS256 và định tuyến reverse proxy tới 6 service.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Kiểm thử kịch bản Unhappy Path (Saga Rollback): Giả lập `PaymentFailed` → Orchestrator kích hoạt bồi hoàn: `RestoreVoucherCommand` (hoàn voucher) → `ReleaseSeatLocksCommand` (nhả Redis lock giữ ghế) → booking chuyển trạng thái `PAYMENT_FAILED` / `CANCELLED`.  
> 2. FastAPI API Gateway tại cổng `:8080` định tuyến chính xác toàn bộ URI `/api/v1/...` tới đúng backend service; client không cần gọi trực tiếp các port backend.  
> 3. Cấu hình hoàn chỉnh CORS cho Frontend và xử lý lỗi đồng bộ chuẩn Response Envelope.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Hoàn thiện `src/gateway/api_gateway/app/`: Định tuyến reverse proxy bằng `httpx.AsyncClient` tới 6 backend services, cấu hình CORS headers, rate limit qua Redis (100 req/min/IP).<br>- Tích hợp kiểm tra JWT RS256 và inject headers `X-User-Id`, `X-User-Roles` tại Gateway.<br>- FE web-client: Xây dựng màn hình kết quả đặt vé (Thành công / Thất bại / Hết thời gian giữ vé) kèm countdown timer 5 phút thanh toán.<br>- FE web-admin: Xây dựng trang quản trị danh sách tài khoản người dùng. | - FastAPI Gateway `:8080` routing thông suốt 100% endpoints.<br>- Trình duyệt gọi qua Gateway không gặp lỗi CORS.<br>- Màn hình thông báo kết quả booking có countdown timer. |
| **TV2 (Booking)** | - Cài đặt nhánh rẽ Bồi hoàn trong `BookingSagaOrchestrator`: Khi nhận `PaymentFailed` hoặc `VoucherApplyFailed` → chuyển trạng thái sang `COMPENSATING`.<br>- Phát các Compensating Commands: `RestoreVoucherCommand`, `ReleaseSeatLocksCommand`.<br>- Xử lý nhả khóa Redis lock bằng Lua script và chuyển trạng thái vé trong PostgreSQL sang `VOIDED` hoặc `CANCELLED`.<br>- Lập lịch Scheduler quét các Saga bị treo quá thời gian (Active Reconciliation sau 5 phút). | - Logic Rollback hoàn chỉnh trong `BookingSagaOrchestrator`.<br>- Scheduled job tự động dọn dẹp booking quá hạn chưa thanh toán (Expire Bookings).<br>- Test log chứng minh ghế được giải phóng trở lại khi giao dịch thất bại. |
| **TV3 (Flight)** | - Xây dựng API nâng cao cho Gate Agent: đổi cửa ra máy bay, cập nhật giờ khởi hành thực tế.<br>- Hoàn thiện API tra cứu thông tin vé cho nhân viên sân bay tại cửa soát vé (Gate Check-in) bằng Barcode/PNR.<br>- Tối ưu hóa route cho Flight Service (`/api/v1/flights/**`). | - Bộ API dành cho Gate Agent theo tài liệu `SRS.md`.<br>- API tra cứu tình trạng vé nhanh bằng PNR.<br>- Cập nhật Postman Collection cho kịch bản bay bị delay. |
| **TV4 (Payment)** | - Cài đặt logic bồi hoàn: lắng nghe `CancelPaymentCommand` hoặc `RefundPaymentCommand`.<br>- Gọi API Refund của cổng VNPay/MoMo Sandbox (hoặc mock) để hoàn tiền.<br>- Ghi bản ghi vào bảng `refunds` với trạng thái `REFUNDED` và mã giao dịch đối soát.<br>- Phát event `PaymentRefunded` thông báo cho Orchestrator. | - Service xử lý hoàn tiền trong Payment Service.<br>- Bảng `refunds` ghi nhận đầy đủ `refund_id`, `payment_id`, `amount`, `reason`.<br>- Test case hoàn tiền mô phỏng pass 100%. |
| **TV5 (Loyalty & Analytics)** | - Cài đặt Consumer lắng nghe `RestoreVoucherCommand` trong Python.<br>- Cập nhật trạng thái voucher từ `USED` trở lại `AVAILABLE`, tăng lại số lượt dùng.<br>- Ghi log sự kiện hoàn voucher vào MongoDB audit trail.<br>- Phát event `VoucherRestored` trả về cho Booking Orchestrator. | - Code bồi hoàn voucher trong `loyalty_voucher`.<br>- Test case rollback voucher khi thanh toán thất bại.<br>- MongoDB audit trail ghi lại dòng đời voucher (Created → Locked → Restored). |

---

### SPRINT 7: CQRS, ANALYTICS READ-MODELS & FRONTEND FLOWS

> **Thời gian dự kiến:** 09/11/2026 – 18/11/2026 (~10 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Triển khai mô hình CQRS tại `analytics_reporting` (Python FastAPI): Đọc sự kiện từ RabbitMQ để dựng Read-Model denormalized trên MongoDB (`reporting_db`). Hoàn thiện FE web-client: luồng đặt vé → thanh toán E2E + trang quản lý voucher, xem chính sách. FE web-admin: Dashboard biểu đồ + quản lý chuyến bay.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. FastAPI Analytics tiêu thụ các events (`BookingCreated`, `PaymentCompleted`, `FlightCompleted`) và tự động tổng hợp số liệu vào MongoDB Read-Models (Doanh thu theo ngày/chuyến bay, Tỷ lệ lấp đầy ghế, Thống kê hạng thẻ).  
> 2. FE web-client: luồng đặt vé E2E hoạt động hoàn chỉnh (tìm chuyến → chọn ghế → thanh toán → xem vé điện tử).  
> 3. FE web-admin: Dashboard hiển thị biểu đồ thống kê trực quan dữ liệu từ Analytics Service.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Hoàn thiện tích hợp Gateway với FE Web Client và Web Admin.<br>- FE web-client: Luồng đặt vé E2E (tìm chuyến → chọn ghế → thanh toán → xem vé), trang quản lý voucher cá nhân, trang xem chính sách.<br>- FE web-admin: Tích hợp biểu đồ thống kê (Chart.js/Recharts), quản lý CRUD chuyến bay. | - FE client luồng đặt vé hoàn chỉnh + trang voucher/chính sách.<br>- Admin dashboard biểu đồ doanh thu và tải chuyến bay.<br>- Gateway proxy mượt mà không lỗi kết nối. |
| **TV2 (Booking)** | - Tối ưu hóa connection pool SQLAlchemy async và timeout Redis trong Booking Service.<br>- Kiểm tra môi trường cấu hình, xóa bỏ các biến hardcoded.<br>- Cung cấp API danh sách booking theo trạng thái phục vụ Admin: `GET /api/v1/bookings/admin/list`. | - Connection pool tối ưu chống cạn kiệt tài nguyên.<br>- Endpoint quản trị booking cho Admin.<br>- Test suite chạy mượt mà. |
| **TV3 (Flight)** | - Tối ưu hóa truy vấn catalog, bổ sung chỉ mục partial trên PostgreSQL `flight_db`.<br>- Viết background task giả lập chuyến bay cất cánh/hoàn thành (`FlightDeparted`, `FlightCompleted`) phát vào RabbitMQ để kích hoạt tích điểm Loyalty. | - API Flight Catalog tốc độ cao, cache hit ổn định.<br>- SQL chỉ mục tối ưu.<br>- Job tự động phát event chuyến bay hoàn thành. |
| **TV4 (Payment)** | - Tối ưu hóa lưu trữ giao dịch thanh toán.<br>- Đảm bảo an toàn bảo mật: che giấu thông tin nhạy cảm của khách hàng trong log giao dịch.<br>- Xử lý các lỗi edge-cases phát sinh trong quá trình tích hợp hệ thống. | - Hệ thống thanh toán bảo mật, che giấu số thẻ.<br>- Xử lý hoàn tất các trường hợp Webhook retry trễ. |
| **TV5 (Loyalty & Analytics)** | - Viết background consumer trong `analytics_reporting` (dùng `aio-pika` + `pymongo` async) lắng nghe tất cả events nghiệp vụ.<br>- Xây dựng Read-Model trong MongoDB `reporting_db`: `daily_revenue`, `flight_occupancy`, `route_popularity`.<br>- Xây dựng API Query tốc độ cao: `GET /api/v1/reports/overview`, `GET /api/v1/reports/occupancy`.<br>- Viết consumer trong `loyalty_voucher` tự động cộng điểm khi nhận event `FlightCompleted`. | - Module consumer RabbitMQ chạy ổn định bằng asyncio trong Python.<br>- Dữ liệu denormalized cập nhật tức thì khi có event.<br>- API analytics trả JSON tối ưu cho biểu đồ Dashboard.<br>- Luồng cộng điểm Loyalty sau chuyến bay hoàn tất. |

---

### SPRINT 8: POLISH, TEST, README & CODE FREEZE

> **Thời gian dự kiến:** 19/11/2026 – 22/11/2026 (~4 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Kiểm thử tích hợp đầu-cuối (E2E) toàn bộ hệ thống qua pytest-asyncio và Postman/Newman CLI. Đo kiểm hiệu năng (Load/Stress Testing) bằng k6. Viết `README.md` hướng dẫn chạy hệ thống chi tiết trên Windows. Đóng băng mã nguồn (Code Freeze).

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Bộ kịch bản Postman E2E (tối thiểu 10 scenarios gồm cả Happy Path và Unhappy Path) chạy tự động qua Newman pass 100%.  
> 2. Kịch bản k6 Load Test chứng minh hệ thống xử lý ổn định ở mức tối thiểu 150 requests/second với tỷ lệ lỗi < 1%.  
> 3. File `README.md` hoàn chỉnh tại thư mục gốc có hướng dẫn chạy hệ thống chi tiết từng bước trên Windows.  
> 4. Đóng băng mã nguồn: Toàn bộ PR merge vào `develop`, tag release `v1.0.0-rc1`.

#### Bảng phân công chi tiết & Sản phẩm bàn giao (Deliverables):

| Thành viên | Nhiệm vụ kỹ thuật chi tiết | Sản phẩm / Kết quả cụ thể cần nộp |
| :--- | :--- | :--- |
| **Leader (TV1)** | - Tổng hợp và hoàn thiện `README.md` gốc: hướng dẫn cài đặt Python 3.14, virtual environment, khởi chạy Docker infra, chạy 7 tiến trình FastAPI, cổng truy cập, tài khoản mẫu.<br>- Viết Postman E2E Test Suite (Newman CLI): mô phỏng luồng Đăng ký → Tìm chuyến bay → Giữ ghế → Thanh toán → Xem vé → Thống kê.<br>- Viết kịch bản k6 Load Test kiểm thử luồng tìm kiếm chuyến bay và đặt vé.<br>- Điều hành phiên rà soát Code Freeze, kiểm tra bảo mật (secret keys, passwords không bị lộ trong git).<br>- Tag release `v1.0.0-rc1` trên Git repository. | - File `README.md` chuẩn Markdown có bảng cổng và hướng dẫn chi tiết.<br>- File `AERO_SOA_E2E.postman_collection.json` pass toàn bộ kịch bản.<br>- File `load-test.js` (k6) kèm báo cáo hiệu năng.<br>- Tag release `v1.0.0-rc1`. |
| **TV2 (Booking)** | - Rà soát toàn bộ các điểm nghẽn concurrency của Booking Service.<br>- Tinh chỉnh thời gian timeout Redis seat lock và RabbitMQ message acknowledgment.<br>- Viết integration test cho toàn bộ luồng Saga (pytest-asyncio).<br>- Stress test kịch bản 500 người cùng tranh mua 10 ghế cuối cùng → xác nhận không overbooking. | - Bộ pytest integration tests pass 100%.<br>- Fix triệt để edge-case client disconnect giữa phiên đặt vé.<br>- Báo cáo stress test xác nhận không overbooking. |
| **TV3 (Flight)** | - Benchmark đo kiểm p95 response time của Flight Catalog < 25ms.<br>- Kiểm tra và đóng connection HTTP client/Redis đúng cách tránh rò rỉ socket descriptor.<br>- Cập nhật tài liệu API quản trị danh mục bay. | - Kết quả benchmark p95 response time.<br>- Fix rò rỉ connection (nếu phát hiện).<br>- Tài liệu API Flight Service cập nhật đầy đủ. |
| **TV4 (Payment)** | - Hoàn thiện module đối soát thanh toán (Reconciliation) giữa Payment DB và cổng thanh toán.<br>- Xử lý triệt để trường hợp Webhook gửi trễ hoặc lặp nhiều lần (test duplicate 5 lần → idempotent).<br>- Cung cấp API báo cáo dòng tiền: `GET /api/v1/payments/admin/summary`. | - Logic đối soát thanh toán hoàn tất.<br>- Test script idempotent pass 100%.<br>- Endpoint admin payment summary. |
| **TV5 (Loyalty & Analytics)** | - Kiểm tra tính chính xác dữ liệu Read-Model so với Write-Model.<br>- Đánh MongoDB indexes cho các collection analytics để dashboard load dưới 1 giây.<br>- Khắc phục mọi lỗi dữ liệu không đồng bộ giữa Read-Model và Write-Model. | - Báo cáo kiểm tra tính chính xác số liệu doanh thu và dặm bay.<br>- Script tạo MongoDB index cho các trường query thường xuyên.<br>- Dashboard load dưới 1 giây. |

---

### SPRINT 9: BUFFER, DEMO VIDEO & TÀI LIỆU NỘP GIẢNG VIÊN

> **Thời gian dự kiến:** 23/11/2026 – 01/12/2026 (~9 ngày)

> **Mục tiêu sprint (Sprint Goal):**  
> Dành khoảng đệm (Buffer) an toàn cho các thành viên tập trung ôn thi kết thúc học phần. Quay video demo hoàn chỉnh các kịch bản sử dụng thực tế (Happy/Unhappy path). Hoàn thiện bộ slide thuyết trình kiến trúc chuyên nghiệp và đồng bộ toàn bộ tài liệu kỹ thuật trong thư mục `shared/docs/`.

> **Tiêu chí nghiệm thu chung (Definition of Done - DoD):**  
> 1. Video demo chất lượng cao (1080p, 7-10 phút) có lồng tiếng/thuyết minh, ghi lại trọn vẹn kịch bản đặt vé, luồng bồi hoàn Saga, và màn hình quản trị nội bộ.  
> 2. Bộ Slide thuyết trình (PDF/PowerPoint) cấu trúc chặt chẽ: Nêu rõ bài toán, Kiến trúc Microservices Python/FastAPI, Bounded Contexts, Cơ chế Saga & Redis Lock, Demo kết quả và Bài học kinh nghiệm (30-35 slides).  
> 3. Thư mục `shared/docs/` được cập nhật khớp 100% với hiện trạng mã nguồn thực tế; file `README.md` ở thư mục gốc có hướng dẫn chạy hệ thống chi tiết từng bước.

---

## 3. BẢNG MA TRẬN PHÂN PHỐI RỦI RO & KẾ HOẠCH DỰ PHÒNG (RISK MATRIX)

```mermaid
quadrantChart
    title MA TRẬN RỦI RO DỰ ÁN AERO_SOA (PYTHON/FASTAPI)
    x-axis XÁC SUẤT THẤP --> XÁC SUẤT CAO
    y-axis TÁC ĐỘNG THẤP --> TÁC ĐỘNG CAO
    quadrant-1 RỦI RO ĐẶC BIỆT NGUY HIỂM (ƯU TIÊN 1)
    quadrant-2 RỦI RO NGUY CƠ CAO (THEO DÕI SÁT)
    quadrant-3 RỦI RO THẤP (CHẤP NHẬN ĐƯỢC)
    quadrant-4 RỦI RO TRUNG BÌNH (KIỂM SOÁT ĐỊNH KỲ)
    "Tranh chấp ghế & Race Condition": [0.40, 0.90]
    "Trôi Schema Sự kiện RabbitMQ": [0.55, 0.75]
    "Timeout REST nội bộ HTTPX": [0.35, 0.60]
    "Webhook Sandbox chập chờn": [0.65, 0.50]
    "Xung đột môi trường Python": [0.30, 0.70]
    "Lệch tiến độ học tập thành viên": [0.55, 0.65]
```

### Bảng phân tích chi tiết & Kế hoạch xử lý sự cố kỹ thuật:

| Mã | Tên rủi ro Kỹ thuật | Xác suất / Tác động | Triệu chứng nhận biết (Detection) | Kế hoạch phòng ngừa (Mitigation Plan) | Kế hoạch xử lý sự cố (Contingency Action) | Người phụ trách |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: |
| **RSK-01** | **Xung đột môi trường Python trên máy cá nhân** | **Thấp / Cao** | - Lỗi `ModuleNotFoundError` hoặc xung đột phiên bản thư viện giữa các service. | - Dùng duy nhất **một virtual environment (`.venv`)** tại thư mục gốc với Python 3.14.<br>- Khai báo version dependencies cố định trong `pyproject.toml` hoặc `requirements.txt`. | - Chạy lệnh `pip install -r requirements.txt` trong virtual environment đang kích hoạt.<br>- Tạo script khởi chạy PowerShell tự động kích hoạt `.venv`. | **Leader (TV1)** |
| **RSK-02** | **Lỗi phân tán & Tranh chấp ghế (Race Condition)** | **Trung bình / Rất Cao** | - 2 khách hàng đặt thành công cùng 1 ghế.<br>- Khóa Redis bị hết hạn (TTL expire) trong lúc người dùng đang thanh toán.<br>- Khóa bị giải phóng nhầm bởi tiến trình khác. | - Dùng Redis Distributed Lock với TTL 300s, sinh `ownership_token` ngẫu nhiên duy nhất (UUID).<br>- Dùng Lua script để kiểm tra quyền sở hữu trước khi giải phóng lock.<br>- Tầng PostgreSQL dùng Optimistic Locking với cột `version` và `locked_until > clock_timestamp()`. | - Kích hoạt cơ chế gia hạn lock nếu giao dịch đang xử lý hợp lệ.<br>- Nếu phát hiện overbooking: Đơn thanh toán trước được giữ vé; đơn thứ hai tự động kích hoạt bồi hoàn hoàn tiền 100% kèm voucher xin lỗi. | **TV2 (Booking)** |
| **RSK-03** | **Trôi Schema sự kiện (Schema Drift) trên RabbitMQ** | **Trung bình / Cao** | - Consumer ném lỗi `ValidationError` khi parse JSON envelope.<br>- Các bước Saga bị kẹt ở trạng thái PENDING.<br>- Message bị đẩy liên tục vào Dead Letter Queue (DLQ). | - Định nghĩa Pydantic models dùng chung cho event envelope từ `shared/contracts/events/saga-messages.json`.<br>- Tuân thủ nguyên tắc backward compatibility (chỉ thêm trường tùy chọn, không xóa trường cũ). | - Cài đặt cơ chế kiểm tra schema tự động trước khi parse.<br>- Khi có breaking change: Tạo routing key mới (ví dụ: `v2.booking.created`) và duy trì consumer phiên bản cũ. | **TV2 & TV4** |
| **RSK-04** | **Timeout hoặc ngắt kết nối REST nội bộ HTTPX** | **Thấp / Cao** | - Booking Service ném `httpx.TimeoutException` hoặc `httpx.ConnectError` khi gọi Flight Catalog.<br>- Tiến trình đặt vé bị nghẽn (hanging). | - Thiết lập timeout kết nối tối đa 3 giây cho mỗi request HTTPX.<br>- Sử dụng HTTP connection pool tái sử dụng kết nối.<br>- Bổ sung retry logic với exponential backoff cho các lỗi tạm thời (transient errors). | - Graceful degradation: Thông báo *"Hệ thống kiểm tra lịch bay đang bận, vui lòng thử lại sau giây lát"*, không làm sập tiến trình Booking. | **TV2 & TV3** |
| **RSK-05** | **Webhook/IPN Payment Sandbox không phản hồi hoặc gọi trùng** | **Cao / Trung bình** | - Giao dịch tại cổng báo thành công nhưng trạng thái vé trên hệ thống vẫn là PENDING.<br>- Số dư tài khoản thanh toán bị trừ 2 lần do nhận duplicate webhooks. | - Xây dựng bảng `payment_idempotency_keys` trong Redis và PostgreSQL.<br>- Kiểm tra chữ ký bảo mật (HMAC-SHA512) trước khi thực hiện bất kỳ thao tác nghiệp vụ nào.<br>- Viết Mock Payment Gateway nội bộ để tự chủ động kịch bản test. | - Thiết lập Scheduled Worker tự động gọi API tra cứu trạng thái giao dịch (Query Payment Status) tới VNPay đối với các đơn hàng quá 10 phút chưa nhận được IPN.<br>- Đối soát giao dịch định kỳ để tự động kích hoạt bồi hoàn. | **TV4 (Payment)** |
| **RSK-06** | **Chậm tiến độ do lịch thi cử hoặc rào cản công nghệ** | **Trung bình / Cao** | - Thành viên không hoàn thành deliverables tuần trong 2 tuần liên tiếp.<br>- Pull Request bị tồn đọng, thiếu người review.<br>- Các chức năng phụ thuộc bị block dây chuyền. | - Đặt khối lượng công việc thực tế (10-12h/tuần/người); không ôm đồm các tính năng ngoài phạm vi SRS.<br>- Tuần 9 được thiết kế hoàn toàn làm đệm an toàn (Buffer period) cho mùa thi.<br>- Áp dụng triệt để Mocking: Nếu một service bị chậm, các service khác sử dụng Mock Server/Contract để tiếp tục code. | - Kích hoạt cơ chế Pair Programming: Tech Lead hoặc thành viên làm nhanh hơn sẽ hỗ trợ trực tiếp sửa lỗi và hoàn thiện service bị chậm.<br>- Nếu cần thiết: Cắt giảm tính năng nâng cao (ví dụ: Tạm hoãn tính năng nâng hạng vé tại cửa để tập trung 100% vào luồng đặt vé và bồi hoàn Saga cốt lõi). | **Tech Lead & Cả nhóm** |

---
*Tài liệu này là cam kết kỹ thuật chính thức của toàn đội dự án AERO_SOA. Mọi thay đổi về phạm vi hoặc tiến độ bắt buộc phải thông qua Tech Lead và được cập nhật trực tiếp vào file này.*
