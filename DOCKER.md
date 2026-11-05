# AERO_SOA — Hướng Dẫn Docker & Triển Khai Toàn Diện

Tài liệu này hướng dẫn cách sử dụng Docker để phát triển cục bộ và triển khai toàn bộ hệ sinh thái **AERO_SOA** (FastAPI Microservices + Frontends + Hạ tầng CSDL).

---

## 1. Hai Chế Độ Vận Hành (Operating Modes)

Dự án hỗ trợ 2 chế độ vận hành linh hoạt tùy theo mục đích:

| Chế độ | Phạm vi | Mục đích sử dụng | Lệnh khởi chạy |
| :--- | :--- | :--- | :--- |
| **Full-Stack Containerized** *(Khuyến nghị cho máy khác / Demo)* | Tất cả 14 Containers: 5 Hạ tầng + 7 Backend Services + 2 Web Frontend | Máy mới clone repo, không cần cài đặt Node.js hay Python, chỉ cần Docker là chạy ngay toàn bộ hệ thống. | `docker compose up -d --build` |
| **Infrastructure-Only** *(Dành cho Lập trình viên đang code)* | 5 Containers Hạ tầng: PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit | Lập trình viên code trực tiếp trên Windows host với Uvicorn `--reload` để hot-reload code tức thì và tiết kiệm RAM. | `.\scripts\start_infra.ps1` hoặc `docker compose -f infrastructure/docker-compose.yml up -d` |

---

## 2. Chế Độ 1: Full-Stack Containerized (Toàn Bộ Hệ Thống Trong Docker)

Khi clone dự án về máy mới, bạn chỉ cần thực hiện 2 lệnh:

```powershell
# 1. Sao chép file môi trường
Copy-Item .env.example .env

# 2. Xây dựng và khởi chạy tất cả 14 dịch vụ
docker compose up -d --build
```

### Danh mục Containers và Cổng truy cập:

#### A. Giao diện Web (Frontends):
- **Web Client (Cổng hành khách):** [http://localhost:3000](http://localhost:3000) (hoặc `http://localhost:5173`)
- **Web Admin (Cổng quản trị viên):** [http://localhost:3001](http://localhost:3001) (hoặc `http://localhost:5174`)

#### B. API Gateway & Microservices Backend:
- **API Gateway:** [http://localhost:8080](http://localhost:8080) — Swagger Docs: [http://localhost:8080/docs](http://localhost:8080/docs)
- **Flight Catalog Service:** Nội bộ `http://flight-catalog-service:8081`
- **Booking & Seat Service:** Nội bộ `http://booking-seat-service:8082`
- **Payment Service:** Nội bộ `http://payment-service:8083`
- **Loyalty & Voucher Service:** Nội bộ `http://loyalty-voucher-service:8084`
- **Identity & Notification Service:** Nội bộ `http://identity-notification-service:8085`
- **Analytics & Reporting Service:** Nội bộ `http://analytics-reporting-service:8086`

#### C. Hạ tầng Dữ liệu & Broker:
- **PostgreSQL 15:** `127.0.0.1:5432` (Gồm 5 CSDL: `flight_db`, `booking_db`, `payment_db`, `loyalty_db`, `identity_db`)
- **MongoDB 6:** `127.0.0.1:27017` (`reporting_mongo`, `booking_mongo`, `identity_mongo`, `loyalty_mongo`)
- **Redis 7:** `127.0.0.1:6379`
- **RabbitMQ Management Dashboard:** [http://localhost:15672](http://localhost:15672) (User: `aero_admin` / Pass: `rabbit_dev_secret_123`)
- **Mailpit Web UI (Xem Email vé điện tử):** [http://localhost:8025](http://localhost:8025)

### Lệnh dừng hệ thống:
```powershell
docker compose down
```

---

## 3. Chế Độ 2: Infrastructure-Only (Dành Cho Lập Trình Viên)

Khi lập trình viên muốn sửa code Python hoặc React có hot-reload trực tiếp trên Windows:

```powershell
# 1. Khởi động 5 containers hạ tầng cơ sở dữ liệu:
.\scripts\start_infra.ps1

# 2. Nạp dữ liệu mẫu (Seeder) vào CSDL:
.\scripts\seed_data.ps1

# 3. Khởi chạy 7 microservices Python trên Windows host:
.\scripts\run_all.ps1

# 4. Khi kết thúc phiên làm việc:
.\scripts\stop_all.ps1
```

---

## 4. Dữ Liệu Mẫu (Seed Data) & Khởi Tạo CSDL

Khi container PostgreSQL và MongoDB khởi động lần đầu với volume mới, Docker tự động thực thi các script trong thư mục `infrastructure/init-db/`:
1. `00_init_roles.sh`: Phân quyền user cho 5 microservices theo nguyên tắc Database-per-Service.
2. `01_flight_db.sql`: CSDL Flight Catalog (Khóa chính số nguyên tự tăng, mã `FLT-0001`, `AIR-0001`, `APT-0001`).
3. `02_booking_db.sql`: CSDL Booking & Seat (Khóa chính số nguyên, mã `BKG-0001`, `TKT-0001`).
4. `03_loyalty_db.sql`: CSDL Loyalty & Voucher (Mã `VCH-0001`, `TIR-0001`).
5. `04_identity_db.sql`: CSDL Identity & User (Mã `USR-0001`).
6. `05_payment_db.sql`: CSDL Payment & Transactions (Mã `PAY-0001`).
7. `06_init_mongo.js`: Khởi tạo người dùng và collection cho MongoDB.
8. `10_seed_data.sh`: Nạp 6 mẫu dữ liệu thực tế cho mỗi dịch vụ.

Tất cả các câu lệnh nạp dữ liệu đều hỗ trợ mệnh đề `ON CONFLICT DO UPDATE`, đảm bảo có thể chạy lại file seeder nhiều lần mà không gây lỗi trùng khóa.
