# AERO_SOA — Flight Booking & Loyalty Microservices System

Hệ thống Đặt vé Máy bay và Khách hàng Thân thiết trực tuyến chịu tải cao, được xây dựng theo kiến trúc **Microservices chuẩn hóa toàn diện trên nền tảng Python/FastAPI**, kết hợp **Domain-Driven Design (DDD)**, **Saga Orchestration**, **CQRS** và **Polyglot Persistence**.

---

## 1. Bảng Phân Bổ Cổng Mạng & Điểm Truy Cập (Port Map)

Toàn bộ các tiến trình backend và gateway chạy trực tiếp trên máy chủ cục bộ (Windows host), kết nối với hạ tầng lưu trữ và message broker chạy trong Docker.

| Phân hệ / Dịch vụ                     | Loại tiến trình |           Host & Port           |           Swagger UI (`/docs`)           | Ghi chú                                                                                              |
| :---------------------------------------- | :----------------- | :-----------------------------: | :-----------------------------------------: | :---------------------------------------------------------------------------------------------------- |
| **API Gateway**                     | Python / FastAPI   |    `http://127.0.0.1:8080`    |  [Gateway Docs](http://127.0.0.1:8080/docs)  | Cổng tiếp nhận duy nhất từ Client, xác thực JWT RS256, rate limit                              |
| **Flight Catalog Service**          | Python / FastAPI   |    `http://127.0.0.1:8081`    |  [Flight Docs](http://127.0.0.1:8081/docs)  | Quản lý sân bay, hãng bay, máy bay, lịch bay & Redis cache                                      |
| **Booking & Seat Service**          | Python / FastAPI   |    `http://127.0.0.1:8082`    |  [Booking Docs](http://127.0.0.1:8082/docs)  | Saga Orchestrator, Redis seat lock (Lua), xuất vé, gate upgrade                                     |
| **Payment Service**                 | Python / FastAPI   |    `http://127.0.0.1:8083`    |  [Payment Docs](http://127.0.0.1:8083/docs)  | Cổng thanh toán Sandbox (VNPay/MoMo), Redis Idempotency                                             |
| **Loyalty & Voucher Service**       | Python / FastAPI   |    `http://127.0.0.1:8084`    |  [Loyalty Docs](http://127.0.0.1:8084/docs)  | Quản lý điểm dặm bay, phân hạng hội viên, phát hành & áp dụng voucher                    |
| **Identity & Notification Service** | Python / FastAPI   |    `http://127.0.0.1:8085`    | [Identity Docs](http://127.0.0.1:8085/docs) | Xác thực user, cấp phát JWT, gửi email HTML vé điện tử qua Mailpit                           |
| **Analytics & Reporting Service**   | Python / FastAPI   |    `http://127.0.0.1:8086`    | [Analytics Docs](http://127.0.0.1:8086/docs) | CQRS Read-Model, tổng hợp báo cáo Admin qua MongoDB                                               |
| **Web Client (Hành khách)**       | React / Vite       |    `http://127.0.0.1:3000`    |                     —                     | Giao diện đặt vé, tìm chuyến bay, chọn ghế, thanh toán                                       |
| **Web Admin (Quản trị)**          | React / Vite       |    `http://127.0.0.1:3001`    |                     —                     | Dashboard báo cáo, quản trị catalog, voucher, soát vé tại quầy                                |
| **PostgreSQL**                      | Docker Container   |       `127.0.0.1:5432`       |                     —                     | 5 physical databases (`flight_db`, `booking_db`, `payment_db`, `loyalty_db`, `identity_db`) |
| **MongoDB**                         | Docker Container   |       `127.0.0.1:27017`       |                     —                     | Audit logs, `saga_instance_states`, notification logs, `reporting_db`                             |
| **Redis**                           | Docker Container   |       `127.0.0.1:6379`       |                     —                     | Distributed seat lock, search cache, idempotency, token blacklist                                     |
| **RabbitMQ AMQP / Mgmt**            | Docker Container   | `127.0.0.1:5672` / `:15672` |    [RabbitMQ UI](http://127.0.0.1:15672)    | Topic exchanges (`aero.saga.commands`, `aero.saga.events`), DLQ                                   |
| **Mailpit SMTP / Web UI**           | Docker Container   | `127.0.0.1:1025` / `:8025` |     [Mailpit UI](http://127.0.0.1:8025)     | Giả lập SMTP server, xem trước email kích hoạt & vé điện tử                                 |

### Sơ đồ Kiến trúc Tổng thể (Architecture Diagram)

```mermaid
graph TD
    subgraph Clients ["Giao Diện Người Dùng (React / Vite)"]
        Client["Web Client (:3000)"]
        Admin["Web Admin (:3001)"]
    end

    subgraph Gateway ["Cổng Biên Tập Trung (Python / FastAPI)"]
        API_GW["FastAPI API Gateway (:8080)\n- RS256 JWT Verification\n- Redis Rate Limiter\n- Reverse Proxy (HTTPX Async)"]
    end

    subgraph Services ["Tầng Dịch Vụ Nghiệp Vụ (Python 3.14 / FastAPI)"]
        S_Identity["Identity & Notification (:8085)\nFastAPI · Argon2 · Mailpit"]
        S_Flight["Flight Catalog (:8081)\nFastAPI · Redis Search Cache"]
        S_Booking["Booking & Seat (:8082)\nFastAPI · Saga Orchestrator · Lua Lock"]
        S_Payment["Payment Service (:8083)\nFastAPI · Sandbox · Idempotency"]
        S_Loyalty["Loyalty & Voucher (:8084)\nFastAPI · Points Ledger · Vouchers"]
        S_Analytics["Analytics & Reporting (:8086)\nFastAPI · CQRS Read-Model"]
    end

    subgraph Broker ["Message Broker (Docker)"]
        RMQ[("RabbitMQ (:5672/:15672)\naero.saga.commands · aero.saga.events")]
    end

    subgraph Databases ["Hạ Tầng Dữ Liệu Cô Lập (Docker)"]
        DB_PG[("PostgreSQL 15 (:5432)\n5 Physical DBs (ACID)")]
        DB_Mongo[("MongoDB 6 (:27017)\nSaga States · Logs · CQRS")]
        DB_Redis[("Redis 7 (:6379)\nDistributed Locks · Cache")]
    end

    Client -->|REST :8080| API_GW
    Admin -->|REST :8080| API_GW

    API_GW -->|"Proxy /api/v1/auth, /users"| S_Identity
    API_GW -->|"Proxy /api/v1/flights, /airports"| S_Flight
    API_GW -->|"Proxy /api/v1/bookings, /seats"| S_Booking
    API_GW -->|"Proxy /api/v1/payments"| S_Payment
    API_GW -->|"Proxy /api/v1/loyalty, /vouchers"| S_Loyalty
    API_GW -->|"Proxy /api/v1/reports"| S_Analytics

    S_Booking -->|"REST Internal (HTTPX)"| S_Flight
    S_Booking -->|"REST Internal (HTTPX)"| S_Loyalty
    S_Booking -->|"REST Internal (HTTPX)"| S_Payment

    S_Booking -.->|"Commands / Events"| RMQ
    S_Payment -.->|"PaymentCompleted"| RMQ
    S_Loyalty -.->|"VoucherApplied/Restored"| RMQ
    RMQ -.->|"TicketIssued"| S_Identity
    RMQ -.->|"Events"| S_Analytics

    S_Identity --- DB_PG
    S_Flight --- DB_PG
    S_Booking --- DB_PG
    S_Payment --- DB_PG
    S_Loyalty --- DB_PG

    S_Booking --- DB_Mongo
    S_Identity --- DB_Mongo
    S_Flight --- DB_Mongo
    S_Loyalty --- DB_Mongo
    S_Analytics --- DB_Mongo

    API_GW --- DB_Redis
    S_Flight --- DB_Redis
    S_Booking --- DB_Redis
    S_Payment --- DB_Redis
    S_Identity --- DB_Redis
```

---

## 2. Yêu Cầu Môi Trường (Prerequisites)

- **Hệ điều hành:** Windows 10/11 (hỗ trợ PowerShell 7 hoặc Windows PowerShell).
- **Python:** Phiên bản **3.14** (hoặc Python 3.12+ tương thích).
- **Node.js:** Phiên bản **20 LTS** trở lên và npm.
- **Docker Desktop:** Cài đặt và bật WSL 2 backend để chạy hạ tầng CSDL và broker.
- **Git:** Đã cấu hình xác thực repository.

---

## 3. Hướng Dẫn Cài Đặt & Khởi Chạy Từng Bước trên Windows

### Bước 1: Chuẩn bị file cấu hình môi trường (.env)

Tại thư mục gốc dự án `AERO_SOA/`, sao chép file mẫu `.env.example`:

```powershell
Copy-Item .env.example .env
```

> **Lưu ý bảo mật:** File `.env.example` chứa các cấu hình mặc định an toàn cho môi trường phát triển cục bộ. Tuyệt đối không thêm secret, private key thật hoặc commit file `.env` lên Git repository.

---

### Bước 2: Tạo Virtual Environment Python tập trung

Dự án sử dụng duy nhất **một virtual environment** tại thư mục gốc để quản lý toàn bộ dependencies cho API Gateway và 6 microservices:

```powershell
# Tạo virtual environment với Python 3.14
python -m venv .venv

# Kích hoạt virtual environment trên PowerShell
.\.venv\Scripts\Activate.ps1

# Cập nhật pip
python -m pip install --upgrade pip

# Cài đặt dependencies (hoặc cài đặt gói dùng chung và dependencies phát triển)
pip install fastapi uvicorn[standard] pydantic pydantic-settings sqlalchemy[asyncio] asyncpg pymongo motor redis httpx aio-pika passlib[argon2] pyjwt cryptography pytest pytest-asyncio ruff
```

---

### Bước 3: Khởi chạy Hạ tầng Docker (Database & Message Broker)

Khởi động các container CSDL (PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit) bằng Docker Compose:

```powershell
docker compose -f infrastructure/docker-compose.yml up -d
```

Kiểm tra trạng thái các container (tất cả phải ở trạng thái `healthy` hoặc `running`):

```powershell
docker compose -f infrastructure/docker-compose.yml ps
```

> **Khởi tạo dữ liệu tự động:** PostgreSQL sẽ tự động nạp các schema DDL trong `infrastructure/init-db/` (`00_init_roles.sh`, `01_flight_db.sql` đến `05_payment_db.sql`, `99_grant_permissions.sh`). MongoDB tự động khởi tạo database qua `06_init_mongo.js`.

---

### Bước 4: Khởi chạy các Dịch vụ Backend & API Gateway

> [!TIP]
> **Khởi chạy nhanh toàn bộ hệ thống:** Bạn có thể sử dụng các script PowerShell tiện ích tại thư mục `scripts/`:
>
> - `.\scripts\setup_venv.ps1`: Thiết lập virtual environment & cài đặt thư viện
> - `.\scripts\generate_keys.ps1`: Tạo cặp khóa RS256 cho JWT
> - `.\scripts\start_infra.ps1`: Khởi chạy Docker containers
> - `.\scripts\run_all.ps1`: Chạy đồng thời 7 tiến trình FastAPI
> - `.\scripts\stop_all.ps1`: Dừng toàn bộ các tiến trình đang chạy

Nếu muốn chạy thủ công từng dịch vụ bằng **Uvicorn** với chế độ reload tự động (`--reload`), bạn có thể mở các tab PowerShell riêng biệt (đã kích hoạt `.\.venv\Scripts\Activate.ps1`):

```powershell
# 1. API Gateway (Port 8080)
uvicorn src.gateway.api_gateway.app.main:app --host 127.0.0.1 --port 8080 --reload

# 2. Flight Catalog Service (Port 8081)
uvicorn src.backend.flight_catalog.app.main:app --host 127.0.0.1 --port 8081 --reload

# 3. Booking & Seat Service (Port 8082 - Saga Orchestrator)
uvicorn src.backend.booking_seat.app.main:app --host 127.0.0.1 --port 8082 --reload

# 4. Payment Service (Port 8083)
uvicorn src.backend.payment.app.main:app --host 127.0.0.1 --port 8083 --reload

# 5. Loyalty & Voucher Service (Port 8084)
uvicorn src.backend.loyalty_voucher.app.main:app --host 127.0.0.1 --port 8084 --reload

# 6. Identity & Notification Service (Port 8085)
uvicorn src.backend.identity_notification.app.main:app --host 127.0.0.1 --port 8085 --reload

# 7. Analytics & Reporting Service (Port 8086)
uvicorn src.backend.analytics_reporting.app.main:app --host 127.0.0.1 --port 8086 --reload
```

---

### Bước 5: Khởi chạy Giao diện Frontend (React / Vite)

Mở 2 terminal riêng biệt để khởi chạy Web Client và Web Admin:

```powershell
# Web Client (Hành khách - Port 3000)
cd src/frontend/web-client
npm install
npm run dev -- --port 3000

# Web Admin (Quản trị & Gate Agent - Port 3001)
cd src/frontend/web-admin
npm install
npm run dev -- --port 3001
```

---

## 4. Kiểm Thử Hệ Thống & Kiểm Tra Sức Khỏe (Health Check)

1. **Kiểm tra API Gateway:**
   - Trạng thái sức khỏe: `GET http://127.0.0.1:8080/health` (Trả về `{"success": true, "data": {"status": "UP"}}`).
   - Mức độ sẵn sàng kết nối upstream: `GET http://127.0.0.1:8080/ready`.
2. **Kiểm tra Swagger UI tự động:**
   - Truy cập `http://127.0.0.1:8080/docs` để xem tài liệu tương tác và kiểm thử trực tiếp các API công khai.
3. **Kiểm tra RabbitMQ Management:**
   - Truy cập `http://127.0.0.1:15672` (Tài khoản: `aero_admin` / Mật khẩu: `rabbit_dev_secret_123`).
4. **Kiểm tra Email vé điện tử (Mailpit Web UI):**
   - Truy cập `http://127.0.0.1:8025` để xem toàn bộ email xác thực và vé điện tử được gửi trong môi trường kiểm thử.
5. **Chạy Unit Test & Integration Test:**
   ```powershell
   pytest
   ```

---

## 5. Tài Liệu Kỹ Thuật Tham Chiếu (Source of Truth)

Toàn bộ quy tắc nghiệp vụ, hợp đồng và kiến trúc hệ thống được quy định chi tiết tại thư mục `shared/docs/`:

- [SRS.md](file:///d:/Study/KTHDV/shared/docs/SRS.md) — Đặc tả yêu cầu phần mềm IEEE 830 (nghiệp vụ, Bounded Contexts, quy tắc chống overbooking).
- [APIs.md](file:///d:/Study/KTHDV/shared/docs/APIs.md) — Hợp đồng chi tiết các API Gateway và REST nội bộ.
- [Database_Design.md](file:///d:/Study/KTHDV/shared/docs/Database_Design.md) — Thiết kế CSDL Polyglot, DDL PostgreSQL, Pydantic Document Models MongoDB, Redis Contract.
- [Saga_Transaction_Flow.md](file:///d:/Study/KTHDV/shared/docs/Saga_Transaction_Flow.md) — Luồng điều phối giao dịch phân tán Saga & ma trận bồi hoàn.
- [Folder_Structure.md](file:///d:/Study/KTHDV/shared/docs/Folder_Structure.md) — Quy ước kiến trúc và cấu trúc thư mục monorepo.
- [PROJECT_PLAN.md](file:///d:/Study/KTHDV/shared/docs/PROJECT_PLAN.md) — Kế hoạch chi tiết theo từng Sprint và ma trận rủi ro kỹ thuật.
- [Git_Commit_Convention.md](file:///d:/Study/KTHDV/shared/docs/Git_Commit_Convention.md) — Quy chuẩn commit và phân nhánh Git.
