# AERO — Hệ thống Đặt vé Máy bay & Khách hàng Thân thiết

**AERO** là hệ thống thương mại điện tử hàng không được xây dựng theo kiến trúc **Microservices / SOA** (Service-Oriented Architecture), cho phép hành khách tìm kiếm chuyến bay, giữ ghế thời gian thực, thanh toán trực tuyến, nhận vé điện tử PNR/QR qua email và tích lũy điểm/đổi voucher hội viên.

---

## 1. Thông tin về dự án

### 1.1. Kiến trúc & Công nghệ cốt lõi

- **6 Backend Microservices** đa ngôn ngữ, tuân thủ nguyên tắc _Database-per-Service_ và giao tiếp đồng bộ qua **REST / gRPC**, bất đồng bộ qua **RabbitMQ** (Saga Pattern & Outbox Pattern).
- **2 Ứng dụng Frontend**: Web Client cho hành khách và Web Admin cho quản trị viên.
- **API Gateway (Nginx)**: Điểm vào HTTP duy nhất, thực hiện Reverse Proxy, xác thực JWT/Cookie, Rate Limiting, CORS và phục vụ Swagger UI.
- **Hạ tầng dữ liệu**: PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit.
- **Giám sát (Monitoring / Observability)**: Prometheus, Alertmanager, Grafana, cAdvisor, Node Exporter, Nginx Exporter.

### 1.2. Cấu trúc thư mục

```text
.
├── docker-compose.yml              # Khai báo toàn bộ services (backend, frontend, gateway)
├── DOCKER.md                       # Tài liệu chi tiết về profile Docker, buildx & tối ưu image
├── .env.example                    # File biến môi trường mẫu (copy thành .env trước khi chạy)
├── shared/
│   ├── contracts/                  # OpenAPI specs, Protobuf (.proto), AsyncAPI / Event schemas
│   └── docs/                       # SRS, APIs, Database Design, Saga Transaction Flow
├── infrastructure/
│   ├── docker-compose.yml          # Hạ tầng dùng chung (DBs, Redis, RabbitMQ, Mailpit, Monitoring, Ngrok)
│   ├── init-db/                    # Script khởi tạo schema & phân quyền PostgreSQL/MongoDB
│   ├── seed-data/                  # Dữ liệu mẫu (sân bay, chuyến bay, tài khoản demo, analytics...)
│   ├── message-broker/             # Cấu hình & topology RabbitMQ (exchanges, queues, DLQ)
│   ├── nginx/                      # Cấu hình bổ trợ cho Nginx
│   ├── prometheus/                 # Cấu hình scrape targets & alert rules
│   ├── alertmanager/               # Cấu hình gửi cảnh báo về Mailpit
│   └── grafana/                    # Datasources & 3 dashboards tự động provision
└── src/
    ├── gateway/
    │   └── api-gateway/            # Nginx API Gateway + Swagger UI (/docs/)
    ├── frontend/
    │   ├── web-client/             # React 18 + Vite + Zustand (Cổng hành khách)
    │   └── web-admin/              # React 18 + Vite + Chart.js (Cổng quản trị)
    └── backend/
        ├── flight-catalog/         # Go (Gin) + gRPC
        ├── booking-seat/           # Java 21 / Spring Boot 3
        ├── payment/                # PHP 8.2 / Laravel 12 (fpm + nginx + worker)
        ├── loyalty-voucher/        # Python / FastAPI
        ├── identity-notification-service/ # Node.js / Express + Socket.IO
        └── analytics-reporting/    # Python / FastAPI
```

### 1.3. Vai trò của từng thành phần

#### Backend Services

| Service                             | Công nghệ                     | Port nội bộ                                                   | Vai trò chính                                                                                                                            |
| ----------------------------------- | ----------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **API Gateway**                     | Nginx + Swagger UI            | `80` (public), `8081` (`stub_status`)                         | Reverse proxy, xác thực JWT/Cookie (`auth_request`), rate limiting, CORS, phục vụ Swagger `/docs/`.                                      |
| **Flight Catalog Service**          | Go (Gin) + gRPC               | `8081` (HTTP), `50051` (gRPC)                                 | Quản lý sân bay, hãng bay, tàu bay, lịch chuyến bay; cache Redis; phát sự kiện `FlightCreated`, `FlightCompleted`.                       |
| **Booking & Seat Service**          | Java 21 / Spring Boot 3       | `8082`                                                        | **Saga Orchestrator** điều phối quy trình đặt vé; giữ ghế bằng Redis Lua script (TTL `300s`); optimistic locking; phát hành vé PNR/QR.   |
| **Payment Service**                 | PHP 8.2 / Laravel 12          | `8083` (`payment-service` + `payment-fpm` + `payment-worker`) | Thanh toán **MoMo v2** & **Stripe Checkout**; idempotency qua Redis (`24h`); xác thực IPN/Webhook HMAC; xử lý hoàn tiền.                 |
| **Loyalty & Voucher Service**       | Python / FastAPI              | `8084`                                                        | Tích điểm & dặm bay khi hoàn tất chuyến bay (`FlightCompleted`), thăng hạng (`SILVER`/`GOLD`/`DIAMOND`), quản lý & đổi voucher.          |
| **Identity & Notification Service** | Node.js / Express + Socket.IO | `8085`                                                        | Đăng ký/đăng nhập JWT `RS256`, Google OAuth 2.0 PKCE, gửi email xác thực & vé điện tử PDF qua SMTP, đẩy thông báo real-time (Socket.IO). |
| **Analytics & Reporting Service**   | Python / FastAPI              | `8086`                                                        | Read-model **CQRS** trên `reporting_mongo`, tổng hợp doanh thu, lượng đặt vé và tỷ lệ lấp đầy ghế cho trang quản trị.                    |

#### Frontend Applications

| Ứng dụng       | Công nghệ                  | Đường dẫn                                | Vai trò chính                                                                                                                            |
| -------------- | -------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Web Client** | React 18 + Vite + Zustand  | `http://localhost/`                      | Tìm kiếm chuyến bay, chọn ghế trực quan, áp dụng voucher, thanh toán MoMo/Stripe, xem lịch sử đặt vé & vé điện tử QR.                    |
| **Web Admin**  | React 18 + Vite + Chart.js | `http://localhost/admin/` (hoặc `:3001`) | Dashboard doanh thu CQRS, quản lý chuyến bay/sân bay/đội bay, Gate Check-in / Nâng hạng ghế, quản lý voucher & chiến dịch gửi thông báo. |

#### Monitoring & Hạ tầng

| Thành phần                           | Port host mặc định          | Vai trò chính                                                                                                                              |
| ------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Prometheus**                       | `9090`                      | Thu thập `/metrics` từ API Gateway, 6 backend services, RabbitMQ, Node Exporter và cAdvisor; đánh giá alert rules.                         |
| **Grafana**                          | `3000`                      | Trực quan hóa hệ thống với 3 dashboard tự động provision (Microservices Overview, RabbitMQ & Saga Messaging, Infrastructure & Containers). |
| **Alertmanager**                     | `9093`                      | Tiếp nhận cảnh báo từ Prometheus và gửi email thông báo tới Mailpit.                                                                       |
| **cAdvisor / Node / Nginx Exporter** | `8088` / `9100` / `9113`    | Xuất metrics tài nguyên container, máy host và lưu lượng Nginx cho Prometheus.                                                             |
| **Mailpit**                          | `8025` (UI), `1025` (SMTP)  | Hộp thư SMTP test cục bộ nhận email xác thực tài khoản, vé PDF/QR và cảnh báo hệ thống.                                                    |
| **RabbitMQ**                         | `5672` (AMQP), `15672` (UI) | Message broker điều phối các sự kiện Saga và hàng đợi thông báo/retry/DLQ.                                                                 |

---

## 2. Hướng dẫn cài đặt & chạy trên máy cá nhân

### Yêu cầu tiên quyết

- **Docker Engine** hoặc **Docker Desktop** (có **Docker Compose v2.20.3+** và bật BuildKit — mặc định bật trên Docker Desktop).
- **Git**.
- RAM khuyến nghị: tối thiểu **8 GB** (khuyến nghị **12–16 GB** nếu chạy full stack cùng lúc).

### Bước 1: Clone dự án và tạo file `.env`

```powershell
git clone https://github.com/ngbao06/AERO_SOA.git
cd AERO_SOA
Copy-Item .env.example .env
```

> Lưu ý: Tuyệt đối **không commit** file `.env` lên Git.

### Bước 2: Điền và kiểm tra các biến môi trường trong `.env`

File `.env.example` đã cấu hình sẵn các thông số database, Redis, RabbitMQ cho môi trường phát triển cục bộ. Khi chạy ở máy cá nhân, cần chú ý các nhóm biến sau:

1. **Profile khởi chạy mặc định**:

   ```env
   COMPOSE_PROFILES=full
   ```

   _(Nếu muốn dùng Mailpit để test email local, đổi thành `COMPOSE_PROFILES=full,mailpit`)_

2. **Ports trên máy host** (xem mục [Xử lý trùng cổng](#4-xử-lý-khi-bị-trùng-cổng-port-conflict-với-service-local) nếu bị đụng port).

3. **URL & CORS**:
   - Chạy local cơ bản: giữ `GATEWAY_URL=http://localhost`, `CLIENT_URL=http://localhost`, `ADMIN_URL=http://localhost/admin`.
   - Khi dùng Ngrok (HTTPS): cập nhật các biến này sang domain ngrok (xem mục 3.2).

4. **Các tích hợp bên ngoài** (Stripe, Ngrok, Google OAuth, SMTP): xem hướng dẫn chi tiết ở mục 3 bên dưới. Nếu chưa cần test thanh toán thật/Google Login, bạn có thể để trống các key này và vẫn chạy được toàn bộ hệ thống.

---

## 3. Cấu hình tích hợp bên ngoài (Stripe / Ngrok / Google OAuth / SMTP)

### 3.1. Cấu hình Stripe (Sandbox)

1. Đăng nhập [Stripe Dashboard](https://dashboard.stripe.com/), bật chế độ **Test mode**.
2. Vào **Developers → API keys**, lấy `Publishable key` (`pk_test_...`) và `Secret key` (`sk_test_...`).
3. Vào **Developers → Webhooks** (hoặc dùng Stripe CLI) để lấy `Signing secret` (`whsec_...`).
4. Điền vào `.env`:
   ```env
   STRIPE_SECRET_KEY=sk_test_<your_secret_key>
   STRIPE_PUBLISHABLE_KEY=pk_test_<your_publishable_key>
   STRIPE_WEBHOOK_SECRET=whsec_<your_webhook_secret>
   STRIPE_CURRENCY=vnd
   STRIPE_API_BASE=https://api.stripe.com
   STRIPE_SUCCESS_URL=http://localhost/booking/result?status=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}
   STRIPE_CANCEL_URL=http://localhost/booking/result?status=failed&provider=stripe
   ```
5. **Thẻ Visa test mẫu** (trên trang Checkout của Stripe, các trường ngày hết hạn/CVC điền tùy ý hợp lệ):
   - Thanh toán thành công: `4242 4242 4242 4242`
   - Thanh toán thất bại: `4000 0000 0000 0002`
   - Thẻ không đủ số dư: `4000 0000 0000 9995`

### 3.2. Cấu hình Ngrok (Truy cập HTTPS công khai)

Cần thiết khi demo trên mạng ngoài, test **MoMo IPN**, hoặc test **Google OAuth** qua HTTPS:

1. Lấy Authtoken từ [Ngrok Dashboard](https://dashboard.ngrok.com/) và thêm vào `.env`:
   ```env
   NGROK_AUTHTOKEN=<your_ngrok_authtoken>
   ```
2. Khởi chạy container `ngrok`:
   ```powershell
   docker compose --profile full --profile tunnel up -d ngrok
   ```
3. Lấy Public HTTPS URL được cấp:
   ```powershell
   (Invoke-RestMethod http://127.0.0.1:4040/api/tunnels).tunnels[0].public_url
   ```
4. Cập nhật `.env` với domain vừa nhận (ví dụ `https://xxxx.ngrok-free.dev`):
   ```env
   AERO_PUBLIC_ORIGIN=https://<your-ngrok-domain>
   CLIENT_URL=https://<your-ngrok-domain>
   ADMIN_URL=https://<your-ngrok-domain>/admin
   CORS_ORIGINS=http://localhost,http://localhost:3000,http://localhost:3001,https://<your-ngrok-domain>
   GOOGLE_REDIRECT_URI=https://<your-ngrok-domain>/api/v1/auth/google/callback
   EMAIL_VERIFICATION_URL=https://<your-ngrok-domain>/verify-email
   COOKIE_SECURE=true
   MOMO_IPN_URL=https://<your-ngrok-domain>/api/v1/payments/momo-ipn
   STRIPE_SUCCESS_URL=https://<your-ngrok-domain>/booking/result?status=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}
   STRIPE_CANCEL_URL=https://<your-ngrok-domain>/booking/result?status=failed&provider=stripe
   ```
5. Recreate lại các container liên quan để nhận biến môi trường mới:
   ```powershell
   docker compose up -d api-gateway identity-notification-service loyalty-voucher-service analytics-reporting-service payment-fpm payment-service payment-worker
   ```

> **Lưu ý**: Tài khoản ngrok miễn phí có giới hạn băng thông (1 GB/tháng) và URL có thể thay đổi mỗi lần khởi động lại container ngrok.

### 3.3. Cấu hình Google OAuth 2.0

1. Truy cập [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials → Create Credentials → OAuth client ID** (chọn **Web application**).
2. Thêm vào **Authorized redirect URIs**:
   - Nếu test local: `http://localhost/api/v1/auth/google/callback`
   - Nếu test qua ngrok: `https://<your-ngrok-domain>/api/v1/auth/google/callback`
3. Copy **Client ID** và **Client Secret** điền vào `.env`:
   ```env
   GOOGLE_CLIENT_ID=<your-google-client-id>.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=<your-google-client-secret>
   GOOGLE_REDIRECT_URI=http://localhost/api/v1/auth/google/callback
   ```

### 3.4. Cấu hình SMTP (Gửi Email)

- **Cách 1: Dùng Mailpit test cục bộ (khuyên dùng khi dev)**
  Giữ nguyên cấu hình trong `.env`:

  ```env
  SMTP_HOST=mailpit
  SMTP_PORT=1025
  SMTP_SECURE=false
  SMTP_USER=
  SMTP_PASS=
  MAIL_FROM=noreply@aerosoa.local
  ```

  Đảm bảo profile `mailpit` được bật khi chạy Docker (`COMPOSE_PROFILES=full,mailpit` hoặc thêm `--profile mailpit`). Toàn bộ email xác thực, vé điện tử PDF và cảnh báo sẽ xem tại `http://127.0.0.1:8025`.

- **Cách 2: Gửi email thật qua Gmail SMTP**
  Bật xác thực 2 bước trên tài khoản Google, tạo **App Password**, sau đó cập nhật `.env`:
  ```env
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_SECURE=false
  SMTP_USER=<your-email@gmail.com>
  SMTP_PASS=<your-16-char-app-password>
  MAIL_FROM=<your-email@gmail.com>
  ```

---

## 4. Xử lý khi bị trùng cổng (Port Conflict) với service local

Khi chạy `docker compose up`, nếu gặp lỗi dạng `Bind for 127.0.0.1:5432 failed: port is already allocated` (do máy cá nhân đang cài sẵn PostgreSQL, MongoDB, Redis, IIS/Nginx cổng 80...), lúc này **không cần tắt service local**, chỉ cần đổi **Published Port** trong `.env`.

> **Quan trọng**: Các service bên trong Docker giao tiếp với nhau qua mạng nội bộ `aero-network` bằng port cố định (`5432`, `27017`, `6379`...). Việc đổi biến `*_PUBLISHED_PORT` chỉ thay đổi port map ra máy host nên **không làm hỏng kết nối giữa các container**.

### Bước 1: Kiểm tra tiến trình đang chiếm cổng (Windows PowerShell)

```powershell
netstat -ano | findstr :5432
```

### Bước 2: Đổi port trong `.env`

| Service                                 | Biến trong `.env`                                                                            | Port mặc định            | Gợi ý đổi khi trùng                                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------- |
| **API Gateway**                         | `GATEWAY_PUBLISHED_PORT`                                                                     | `80`                     | `8080` _(nhớ cập nhật `CLIENT_URL`/`CORS_ORIGINS` theo `:8080`)_ |
| **Web Admin**                           | `WEB_ADMIN_PORT`                                                                             | `3001`                   | `3002`                                                           |
| **PostgreSQL**                          | `POSTGRES_PUBLISHED_PORT`                                                                    | `5432`                   | `5433`                                                           |
| **MongoDB**                             | `MONGO_PUBLISHED_PORT`                                                                       | `27017`                  | `27018`                                                          |
| **Redis**                               | `REDIS_PUBLISHED_PORT`                                                                       | `6379`                   | `6380`                                                           |
| **RabbitMQ (AMQP / UI)**                | `RABBITMQ_PUBLISHED_PORT` / `RABBITMQ_MANAGEMENT_PUBLISHED_PORT`                             | `5672` / `15672`         | `5673` / `15673`                                                 |
| **Mailpit (SMTP / UI)**                 | `MAILPIT_SMTP_PUBLISHED_PORT` / `MAILPIT_UI_PUBLISHED_PORT`                                  | `1025` / `8025`          | `1026` / `8026`                                                  |
| **Grafana / Prometheus / Alertmanager** | `GRAFANA_PUBLISHED_PORT` / `PROMETHEUS_PUBLISHED_PORT` / `ALERTMANAGER_PUBLISHED_PORT`       | `3000` / `9090` / `9093` | `3300` / `9091` / `9094`                                         |
| **Exporters / cAdvisor**                | `NODE_EXPORTER_PUBLISHED_PORT` / `CADVISOR_PUBLISHED_PORT` / `NGINX_EXPORTER_PUBLISHED_PORT` | `9100` / `8088` / `9113` | `9101` / `8089` / `9114`                                         |

Sau khi sửa `.env`, chạy lại `docker compose up -d` để áp dụng port mới.

---

## 5. Khởi động dự án bằng Docker

Sau khi đã hoàn tất cấu hình `.env`:

### Khởi động toàn bộ hệ thống (bao gồm Mailpit)

```powershell
docker compose --profile full --profile mailpit up -d --build --wait
```

_(Nếu trong `.env` đã đặt `COMPOSE_PROFILES=full,mailpit`, chỉ cần chạy `docker compose up -d --build --wait`.)_

### Kiểm tra trạng thái & Health Check

```powershell
# Xem trạng thái tất cả container (kỳ vọng các service ở trạng thái Up / healthy)
docker compose ps

# Xem log của một service cụ thể
docker compose logs -f identity-notification-service
```

Kiểm tra nhanh qua trình duyệt hoặc PowerShell:

- `http://localhost/health` → `{"status":"UP"}`
- `http://localhost/ready` → `{"status":"READY","checks":{"routing":"UP","upstreams":"UP"}}`

### Dừng & Reset dữ liệu

```powershell
# Dừng các container (giữ nguyên dữ liệu DB)
docker compose down

# Dừng và XÓA toàn bộ volume dữ liệu (dùng khi cần nạp lại init-db & seed-data từ đầu)
docker compose down --volumes
```

---

## 6. Danh sách URL truy cập & Tài khoản Demo

### 6.1. URL truy cập

| Dịch vụ / Giao diện       | URL                                                     | Ghi chú                                                    |
| ------------------------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| **Web Client**            | `http://localhost/`                                     | Trang đặt vé cho hành khách                                |
| **Web Admin**             | `http://localhost/admin/` hoặc `http://localhost:3001/` | Yêu cầu đăng nhập bằng tài khoản `ADMIN`                   |
| **Swagger UI (API Docs)** | `http://localhost/docs/`                                | Tài liệu OpenAPI của các service                           |
| **Mailpit UI**            | `http://127.0.0.1:8025`                                 | Hộp thư test nhận email xác thực, vé PDF/QR & alert        |
| **Grafana**               | `http://127.0.0.1:3000` (hoặc `/grafana/`)              | Tài khoản mặc định: `admin` / `admin`                      |
| **Prometheus**            | `http://127.0.0.1:9090` (hoặc `/prometheus/`)           | Targets & Alert rules                                      |
| **Alertmanager**          | `http://127.0.0.1:9093`                                 | Quản lý cảnh báo                                           |
| **RabbitMQ Management**   | `http://127.0.0.1:15672`                                | Tài khoản mặc định: `aero_admin` / `rabbit_dev_secret_123` |

### 6.2. Tài khoản Demo (đã seed sẵn trong database)

Dữ liệu mẫu được tự động nạp từ `infrastructure/seed-data/seed_01_identity.sql` khi khởi tạo PostgreSQL lần đầu:

| Vai trò                   | Email                  | Mật khẩu          | Trạng thái             | Ghi chú                                 |
| ------------------------- | ---------------------- | ----------------- | ---------------------- | --------------------------------------- |
| **Admin**                 | `admin@aero.test`      | `AdminSecret!123` | `ACTIVE`               | Toàn quyền quản trị trên Web Admin      |
| **Admin (Ban điều hành)** | `ops.director@aero.vn` | `AdminSecret!123` | `ACTIVE`               | Tài khoản quản trị viên                 |
| **Khách hàng 1**          | `passenger1@aero.test` | `AdminSecret!123` | `ACTIVE`               | Tài khoản hành khách thông thường       |
| **Khách hàng 2 (VIP)**    | `passenger2@aero.test` | `AdminSecret!123` | `ACTIVE`               | Tài khoản hành khách VIP                |
| **Chưa xác thực**         | `pending@aero.test`    | `AdminSecret!123` | `PENDING_VERIFICATION` | Dùng để test luồng chưa kích hoạt email |

> Chi tiết thêm về các profile chạy riêng từng service (`flight`, `booking`, `payment`, `loyalty`, `identity`, `analytics`), build đa kiến trúc và nhật ký kỹ thuật có thể xem thêm trong [DOCKER.md](DOCKER.md).
