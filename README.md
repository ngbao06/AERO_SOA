# AERO_SOA — Hệ thống Đặt vé Máy bay & Khách hàng Thân thiết

Hệ thống thương mại điện tử hàng không được thiết kế theo kiến trúc **Microservices / SOA** gồm **6 backend services đa ngôn ngữ**, **2 ứng dụng Frontend (Web Client & Web Admin)**, **API Gateway (Nginx)**, **RabbitMQ**, **PostgreSQL**, **MongoDB**, **Redis**, **Mailpit** và hệ thống giám sát **Prometheus + Alertmanager + Grafana**.

---

## 1. Kiến trúc tổng quan

| Thành phần | Công nghệ | Port nội bộ | Vai trò chính |
| --- | --- | --- | --- |
| **API Gateway** | Nginx + Swagger UI | `80` (public), `8081` (stub_status) | Reverse proxy, JWT/Cookie auth verification, rate limiting, CORS, Swagger `/docs/` |
| **Web Client** | React 18 + Vite + Zustand | `80` (qua Gateway `/`) | Giao diện tìm chuyến bay, chọn ghế, thanh toán MoMo/Stripe, vé điện tử QR |
| **Web Admin** | React 18 + Vite + Chart.js | `80` (qua `/admin/`, host `:3001`) | Quản trị chuyến bay, sân bay, đội bay, Gate Check-in/Upgrade, voucher, campaign, báo cáo CQRS |
| **Flight Catalog Service** | Go (Gin) + gRPC | `8081` (HTTP), `50051` (gRPC) | Danh mục sân bay/hãng/tàu bay/chuyến bay, cache Redis, outbox `FlightCreated`/`FlightCompleted` |
| **Booking & Seat Service** | Java 21 / Spring Boot 3 | `8082` | Saga Orchestrator, Redis Lua seat lock (`300s`), optimistic locking, phát hành vé PNR/QR |
| **Payment Service** | PHP 8.2 / Laravel 12 | `8083` (`fpm` + `worker` + `scheduler`) | Thanh toán MoMo v2 & Stripe Checkout, idempotency Redis (`24h`), IPN/Webhook HMAC, outbox |
| **Loyalty & Voucher Service** | Python / FastAPI | `8084` | Tích điểm & dặm bay (`FlightCompleted`), thăng hạng `SILVER`/`GOLD`/`DIAMOND`, đổi/quản lý voucher |
| **Identity & Notification Service** | Node.js / Express + Socket.IO | `8085` | Auth JWT `RS256` (`HttpOnly` cookies + CSRF), Google OAuth 2.0 PKCE, PDF E-ticket, Mailpit SMTP |
| **Analytics & Reporting Service** | Python / FastAPI | `8086` | Read-model CQRS trên `reporting_mongo`, doanh thu & tỷ lệ lấp đầy ghế |
| **Observability** | Prometheus, Grafana, Alertmanager, cAdvisor, Node/Nginx Exporter | `9090`, `3000`, `9093` | Thu thập `/metrics`, 3 Grafana dashboard tự động provision, cảnh báo gửi về Mailpit |

---

## 2. Khởi chạy nhanh (Quickstart)

1. Tạo file `.env` từ mẫu:

```powershell
Copy-Item .env.example .env
```

2. Khởi chạy toàn bộ hệ thống (bao gồm 6 backend, 2 frontend, gateway, databases, broker và observability):

```powershell
docker compose up -d --build --wait
```

> Chi tiết các profile (`full`, `backend`, `frontend`, `gateway`, `tunnel`), xử lý trùng port host (`POSTGRES_PUBLISHED_PORT=5433`, `MONGO_PUBLISHED_PORT=27018`) và hướng dẫn build đa kiến trúc xem tại [DOCKER.md](DOCKER.md).

---

## 3. Danh sách URL truy cập

| Dịch vụ / Giao diện | URL | Ghi chú |
| --- | --- | --- |
| **Web Client** | `http://localhost/` | Trang đặt vé cho hành khách |
| **Web Admin** | `http://localhost/admin/` hoặc `http://localhost:3001/` | Yêu cầu tài khoản `ADMIN` |
| **Swagger UI (API Docs)** | `http://localhost/docs/` | Tài liệu OpenAPI của các service |
| **Gateway Health / Ready** | `http://localhost/health`, `http://localhost/ready` | Kiểm tra trạng thái Gateway & upstreams |
| **Grafana** | `http://localhost/grafana/` hoặc `http://127.0.0.1:3000` | Tự động provision 3 dashboard trong thư mục `AERO_SOA` |
| **Prometheus** | `http://localhost/prometheus/` hoặc `http://127.0.0.1:9090` | Targets & Alert rules |
| **Alertmanager** | `http://127.0.0.1:9093` | Cảnh báo gửi tới Mailpit |
| **Mailpit UI** | `http://127.0.0.1:8025` | Hộp thư test nhận E-ticket PDF/QR & alert |
| **RabbitMQ Management** | `http://127.0.0.1:15672` | Quản lý exchanges, queues, DLQ |

---

## 4. Tài khoản Demo (Seed Data)

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| **Admin** | `admin@aero.vn` | `Admin@123456` |
| **Passenger** | `passenger@aero.vn` | `Passenger@123456` |

*(Hoặc xem thêm trong `infrastructure/seed-data/` nếu có cấu hình seed tùy chỉnh.)*

---

## 5. Kiểm thử (Testing)

- **Kiểm tra Postman Contract & Matrix (`test-new/`):**

```powershell
node test-new/scripts/validate-postman.js
```

- **Frontend Unit Tests (Vitest + React Testing Library):**

```powershell
cd src/frontend/web-client ; npm test -- --run
cd src/frontend/web-admin ; npm test -- --run
```

- **Backend Tests:** Chạy theo từng service (`go test ./...`, `mvnw test`, `phpunit`, `pytest`, `npm test`).

---

## 6. Truy cập công khai qua HTTPS (`ngrok` Tunnel)

1. Thêm `NGROK_AUTHTOKEN` vào `.env` (không commit `.env`).
2. Khởi chạy profile `tunnel`:

```powershell
docker compose --profile full --profile tunnel up -d ngrok
```

3. Lấy public HTTPS URL:

```powershell
(Invoke-RestMethod http://127.0.0.1:4040/api/tunnels).tunnels[0].public_url
```

4. Cập nhật `AERO_PUBLIC_ORIGIN`, `CLIENT_URL`, `ADMIN_URL`, `CORS_ORIGINS`, `GOOGLE_REDIRECT_URI`, `MOMO_IPN_URL`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL` và `COOKIE_SECURE=true` trong `.env`, sau đó recreate các container liên quan theo hướng dẫn trong [DOCKER.md](DOCKER.md).
