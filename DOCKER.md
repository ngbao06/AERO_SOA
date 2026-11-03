# AERO_SOA — Hướng Dẫn Docker & Hạ Tầng Dùng Chung

Tài liệu này hướng dẫn cách sử dụng Docker để phục vụ việc phát triển và triển khai hệ thống **AERO_SOA**.

---

## 1. Kiến Trúc Môi Trường Phát Triển Cục Bộ (Chuẩn Hóa)

Theo quyết định kiến trúc chuẩn hóa:
- **Hạ tầng cơ sở dữ liệu & Message Broker:** Chạy bên trong Docker container để cô lập môi trường và cấu hình mạng.
- **API Gateway & 6 Microservices Backend:** Chạy **trực tiếp trên Windows host** (thông qua Python 3.14 và virtual environment `.venv` tại thư mục gốc).
- **Frontend (Web Client & Web Admin):** Chạy trực tiếp trên Windows host qua Node.js/Vite.

Cơ chế này giúp:
- Tiết kiệm RAM đáng kể (dưới 1.5 GB RAM cho toàn bộ Docker containers).
- Hot-reload tức thì khi sửa code qua Uvicorn (`--reload`).
- Debug trực tiếp qua Visual Studio Code / PyCharm / Windows Terminal mà không bị cản trở bởi container networking.

---

## 2. Khởi Chạy Hạ Tầng Dùng Chung (Infrastructure Only)

Hạ tầng dùng chung được định nghĩa tại `infrastructure/docker-compose.yml`, bao gồm:
1. `postgres-db`: PostgreSQL 15 (Chứa 5 database vật lý: `flight_db`, `booking_db`, `payment_db`, `loyalty_db`, `identity_db`).
2. `mongo-db`: MongoDB 6 (Chứa các collection audit, `saga_instance_states`, notification logs, `reporting_db`).
3. `redis`: Redis 7 (Quản lý Distributed Seat Lock, Search Cache, Idempotency, Token Blacklist).
4. `message-broker`: RabbitMQ 3.12 Management (Điều phối Saga và truyền thông sự kiện).
5. `mailpit`: Mailpit SMTP Server & Web UI (Giả lập gửi/nhận email e-ticket).

### Lệnh khởi chạy:

Từ thư mục gốc dự án:

```powershell
# Sao chép file môi trường nếu chưa có
Copy-Item .env.example .env

# Khởi chạy toàn bộ hạ tầng ngầm
docker compose -f infrastructure/docker-compose.yml up -d

# Kiểm tra trạng thái sức khỏe các containers
docker compose -f infrastructure/docker-compose.yml ps
```

Các cổng kết nối được bind về `127.0.0.1` trên Windows host:
- PostgreSQL: `127.0.0.1:5432`
- MongoDB: `127.0.0.1:27017`
- Redis: `127.0.0.1:6379`
- RabbitMQ AMQP: `127.0.0.1:5672`
- RabbitMQ Management Dashboard: `http://127.0.0.1:15672`
- Mailpit Web UI: `http://127.0.0.1:8025`

### Dừng hạ tầng:

```powershell
# Dừng containers và giữ nguyên volume dữ liệu
docker compose -f infrastructure/docker-compose.yml down

# Dừng và xóa toàn bộ dữ liệu database để khởi tạo lại từ đầu (Cold-start)
docker compose -f infrastructure/docker-compose.yml down -v
```

---

## 3. Khởi Tạo Cơ Sở Dữ Liệu Tự Động (Init-DB Scripts)

Khi container PostgreSQL và MongoDB khởi động lần đầu (khi volume trống), Docker sẽ tự động thực thi các script trong `infrastructure/init-db/`:
- `00_init_roles.sh`: Tạo các user/role riêng cho từng service.
- `01_flight_db.sql`: Schema `flight_db` (airports, airlines, planes, flights, enums, indexes).
- `02_booking_db.sql`: Schema `booking_db` (seats, bookings, tickets, enums, indexes).
- `03_loyalty_db.sql`: Schema `loyalty_db` (loyalty_members, vouchers, tier_rules, enums, indexes).
- `04_identity_db.sql`: Schema `identity_db` (users, enums, indexes).
- `05_payment_db.sql`: Schema `payment_db` (payments, payment_transactions, refunds, enums, indexes).
- `06_init_mongo.js`: Khởi tạo database, user và thiết lập quyền truy cập MongoDB.
- `99_grant_permissions.sh`: Cấp quyền sở hữu bảng cho user tương ứng theo nguyên tắc Database-per-Service.

---

## 4. Quản Lý Hạ Tầng Bằng Scripts Tiện Ích (Khuyến Nghị)

Để chuẩn hóa quy trình và hạn chế nhầm lẫn đường dẫn, toàn bộ thao tác khởi chạy và nạp dữ liệu hạ tầng được tự động hóa qua PowerShell scripts tại `scripts/`:

```powershell
# 1. Khởi động các container hạ tầng Docker:
.\scripts\start_infra.ps1

# 2. Nạp dữ liệu mẫu (Seeder) vào PostgreSQL và MongoDB:
.\scripts\seed_data.ps1

# 3. Chạy toàn bộ 7 tiến trình FastAPI Uvicorn trên Windows:
.\scripts\run_all.ps1

# 4. Dừng toàn bộ tiến trình FastAPI khi kết thúc phiên làm việc:
.\scripts\stop_all.ps1
```

> [!IMPORTANT]
> **Quy định phạm vi Docker:**
> - Docker **CHỈ ĐƯỢC PHÉP** chạy 5 containers hạ tầng cơ sở dữ liệu và message broker (`postgres`, `mongo`, `redis`, `rabbitmq`, `mailpit`) từ file duy nhất `infrastructure/docker-compose.yml`.
> - Tuyệt đối không tạo `docker-compose.yml` tại root để build container cho backend services. Toàn bộ 6 services và API Gateway bắt buộc chạy trực tiếp trên Windows host trong môi trường Python 3.14 (`.venv`).
