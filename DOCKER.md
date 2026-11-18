# Chạy AERO_SOA bằng Docker Compose

## Yêu cầu

- Docker Engine hoặc Docker Desktop có Docker Compose 2.20.3 trở lên.
- BuildKit được bật. Docker Desktop bật BuildKit mặc định.
- Các giá trị trong `.env.example` chỉ dành cho phát triển cục bộ. Không sử dụng chúng cho môi trường thật.

Tạo file môi trường tại thư mục gốc:

```powershell
Copy-Item .env.example .env
```

Các backend chỉ được truy cập trong `aero-network`. Gateway là HTTP entrypoint duy nhất. PostgreSQL, MongoDB, Redis và RabbitMQ chỉ bind vào `127.0.0.1` để ứng dụng chạy trong IDE có thể kết nối.

## Các chế độ chạy

File `.env.example` cấu hình mặc định `COMPOSE_PROFILES=full` để lệnh sau khởi tạo toàn bộ 16 container ngay từ lần chạy đầu tiên:

```powershell
docker compose up -d --build --wait
```

Hoặc chỉ định rõ profile `full`:

```powershell
docker compose --profile full up -d --build --wait
```

Chỉ chạy hạ tầng dùng chung (`postgres-db`, `mongo-db`, `redis`, `message-broker`) để phát triển service từ IDE (tạm ghi đè `COMPOSE_PROFILES`):

```powershell
$env:COMPOSE_PROFILES = ""
docker compose up -d --wait
Remove-Item Env:COMPOSE_PROFILES
```

Chạy Booking & Seat cùng PostgreSQL, MongoDB, Redis và RabbitMQ:

```powershell
docker compose --profile booking up -d --build --wait booking-seat-service
```

Nếu máy host đã có dịch vụ PostgreSQL (`5432`) hoặc MongoDB (`27017`) chạy sẵn, cấu hình `POSTGRES_PUBLISHED_PORT` (ví dụ `5433`) và `MONGO_PUBLISHED_PORT` (ví dụ `27018`) trong `.env`.

Các profile backend riêng gồm `flight`, `booking`, `payment`, `loyalty`, `identity` và `analytics`. Có thể dùng `backend` để chạy sáu backend (cùng `payment-fpm`, `payment-worker`, `mailpit`), `frontend` cho `web-client` và `web-admin`, và `gateway` cho Nginx API Gateway.

Kiểm tra trạng thái và log:

```powershell
docker compose --profile full ps
docker compose logs -f booking-seat-service
```

Dừng container và giữ dữ liệu:

```powershell
docker compose --profile full down
```

Muốn khởi tạo lại toàn bộ database từ `.env`, phải chủ động xóa volume:

```powershell
docker compose --profile full down --volumes
```

Lệnh này xóa dữ liệu cục bộ trong PostgreSQL, MongoDB, Redis và RabbitMQ. Khi RabbitMQ khởi động, healthcheck đồng bộ user, mật khẩu và quyền trên vhost `/` từ `.env`, kể cả khi dùng lại volume cũ.

## Health và readiness

- `GET http://localhost/health` kiểm tra tiến trình gateway (`HTTP 200`, `{"status":"UP"}`).
- `GET http://localhost/ready` trả `200` (`{"status":"READY","checks":{"routing":"UP","upstreams":"UP"}}`) khi `web-client:80` và sáu HTTP upstream (`flight-catalog-service:8081`, `booking-seat-service:8082`, `payment-service:8083`, `loyalty-voucher-service:8084`, `identity-notification-service:8085`, `analytics-reporting-service:8086`) đều mở cổng; trả `503` khi thiếu một upstream.
- Toàn bộ 16 container sử dụng endpoint/lệnh kiểm tra ứng dụng thực tế (`flight-catalog` dùng `/readyz` trên cổng `8081`, `booking-seat` dùng `/actuator/health` trên `8082`, `payment-service` dùng `/api/v1/health` trên `8083`, `loyalty-voucher` trên `8084/health`, `identity-notification` trên `8085/health`, `analytics-reporting` trên `8086/health`, `web-client`/`web-admin`/`api-gateway` trên `/health`).
- Hai service FastAPI chạy một Uvicorn worker theo mặc định để không tạo nhiều RabbitMQ consumer. Có thể thay đổi bằng `LOYALTY_WORKERS` và `ANALYTICS_WORKERS` sau khi xác minh consumer xử lý cạnh tranh an toàn.

## Build đa kiến trúc

Build từng image cho `linux/amd64` và `linux/arm64` bằng Buildx. Không dùng `--push` nếu chỉ cần kiểm tra build:

```powershell
docker buildx build --platform linux/amd64,linux/arm64 src/backend/booking-seat
docker buildx build --platform linux/amd64,linux/arm64 src/backend/payment --target payment-fpm
docker buildx build --platform linux/amd64,linux/arm64 src/backend/payment --target payment-nginx
```

Build đa nền tảng không thể nạp đồng thời nhiều kiến trúc vào image store cục bộ. Dùng registry nội bộ và `--push` khi cần phát hành image.

## Kích thước Docker Image (sau tối ưu hóa)

Kết quả đo trực tiếp từ `docker images` và `docker image inspect` trên `linux/amd64` ngày `16/11/2026`:

| Image | Service / Container | `docker images` Size | Dung lượng chính xác (Bytes / MiB) | Tối ưu áp dụng |
| --- | --- | --- | --- | --- |
| `aero/flight-catalog-service:local` | `flight-catalog-service` | `66.2 MB` | `66,180,485` (`63.11 MiB`) | Multi-stage `golang:1.27.1-alpine` → `alpine:3.22`, binary tĩnh `-trimpath -ldflags="-s -w"` |
| `aero/payment-service:http-local` | `payment-service` | `74.2 MB` | `74,170,049` (`70.73 MiB`) | `nginx:1.25-alpine`, chỉ copy `/var/www/payment/public`, root & port `8083` |
| `aero/web-admin:local` | `web-admin` | `75.4 MB` | `75,403,647` (`71.91 MiB`) | Multi-stage `node:22-alpine` (`npm ci`) → `nginx:1.27.5-alpine` |
| `aero/api-gateway:local` | `api-gateway` | `76.9 MB` | `76,941,128` (`73.38 MiB`) | `nginx:1.27.5-alpine` + static Swagger UI |
| `aero/web-client:local` | `web-client` | `103 MB` | `102,969,830` (`98.2 MiB`) | Multi-stage `node:22-alpine` (`npm ci`) → `nginx:1.27.5-alpine` |
| `aero/payment-service:fpm-local` | `payment-fpm`, `payment-worker` | `183 MB` | `183,320,897` (`174.83 MiB`) | `php:8.2-fpm-alpine`, tách `.build-deps` và `apk del .build-deps`, bỏ `supervisor` (worker chạy qua `entrypoint.sh`) |
| `aero/analytics-reporting-service:local` | `analytics-reporting-service` | `245 MB` | `244,747,785` (`233.41 MiB`) | `python:3.11-slim`, loại bỏ gói test (`pytest*`) và gỡ `pip`/`setuptools`/`wheel`/`__pycache__` khỏi `/opt/venv` trước khi copy vào runtime |
| `aero/loyalty-voucher-service:local` | `loyalty-voucher-service` | `276 MB` | `275,607,168` (`262.84 MiB`) | `python:3.11-slim`, dùng `fastapi==0.110.0` (bỏ `[all]`), loại bỏ `pytest*`/`black`/`ruff` và gỡ `pip`/`setuptools`/`wheel`/`__pycache__` trước khi copy vào runtime |
| `aero/booking-seat-service:local` | `booking-seat-service` | `310 MB` | `309,550,216` (`295.21 MiB`) | Thống nhất `eclipse-temurin:21-jdk-alpine` cho builder & `jlink` (tránh kéo `21-jdk-jammy` ~450 MB), Spring Boot layered JAR + `alpine:3.21` |
| `aero/identity-notification-service:local` | `identity-notification-service` | `359 MB` | `359,106,214` (`342.47 MiB`) | Multi-stage `node:22-alpine`, `npm ci --omit=dev`, non-root `node` |

Image hạ tầng dùng chung: `redis:7-alpine` (`58.5 MB`), `axllent/mailpit:v1.31.6` (`59.9 MB`), `rabbitmq:3.12-management-alpine` (`272 MB`), `postgres:15-alpine` (`417 MB`), `mongo:6-jammy` (`1.1 GB`).

## Báo cáo kiểm chứng

- Ngày `16/11/2026`, `docker compose --profile full config --quiet` hoàn tất với exit code `0`.
- Khởi tạo sạch volume (`docker compose down --volumes && docker compose up -d --wait` với `.env` `COMPOSE_PROFILES=full`) và build lại `booking-seat-service` hoàn tất với exit code `0` trên `linux/amd64`. Cả 10 image ứng dụng build thành công và toàn bộ **16/16 container** đạt trạng thái `Up (healthy)`: `postgres-db`, `mongo-db`, `redis`, `message-broker`, `mailpit`, `flight-catalog-service`, `booking-seat-service`, `payment-fpm`, `payment-service`, `payment-worker`, `loyalty-voucher-service`, `identity-notification-service`, `analytics-reporting-service`, `web-client`, `web-admin`, và `api-gateway`.
- `GET http://localhost/health` trả HTTP `200` với `{"success":true,"message":"Gateway is healthy","data":{"status":"UP"},...}`.
- `GET http://localhost/ready` trả HTTP `200` với `{"success":true,"message":"Gateway is ready","data":{"status":"READY","checks":{"routing":"UP","upstreams":"UP"}},...}`.
- `GET http://localhost/` (`web-client` qua gateway) và `GET http://localhost:3001/` (`web-admin`) đều trả HTTP `200`.
- RabbitMQ tự khôi phục user quản trị và quyền `configure/write/read` từ biến môi trường sau khi container được force-recreate với volume hiện có.
- Các container backend chạy bằng user không phải root theo Dockerfile tương ứng (`app` UID `10001` cho Go/Java/Python, `node` cho Node.js, `www-data` cho PHP-FPM).

## Nhật ký lỗi đã xử lý

- **API Gateway trùng `location`**: `src/gateway/api-gateway/nginx.conf` chứa hai block `location = /api/v1/airports`; đã xóa block trùng lặp để `nginx -t` và gateway khởi động sạch.
- **Payment Nginx sai document root & healthcheck port**: `src/backend/payment/docker/nginx.conf` từng trỏ `root` và `SCRIPT_FILENAME` về `/var/www/html/public` thay vì `/var/www/payment/public`, còn `src/backend/payment/Dockerfile` từng `EXPOSE 8080` và healthcheck cổng `8080` thay vì `8083`. Đã đồng bộ về `/var/www/payment/public` và cổng `8083`.
- **Booking & Seat layered JAR và JDK module**: Đã thống nhất `builder` dùng `eclipse-temurin:21-jdk-alpine` (cài `unzip`, `gcompat`, `libstdc++` để `protobuf-maven-plugin` chạy `protoc` trên musl). Giữ `ENTRYPOINT ["java", "-jar", "application.jar"]` vì Spring Boot 3.3 `-Djarmode=tools extract --layers` trích xuất `application.jar` + `lib/` chứ không giải nén `JarLauncher`; giữ `java.compiler,java.desktop` trong `jlink` vì Spring Boot Binder cần `java.beans.PropertyEditorSupport` từ `java.desktop`.
- **PostgreSQL ownership khi khởi tạo volume mới (`SQLSTATE 42501`)**: `01_flight_db.sql` chạy bằng superuser `postgres` nên bảng `flight_outbox_events` thuộc sở hữu `postgres`, khiến GORM `AutoMigrate()` của `flight_user` bị từ chối. Đã cập nhật `infrastructure/init-db/99_grant_permissions.sh` để chuyển `OWNER TO` cho `SCHEMA public`, toàn bộ bảng, sequence và enum type sang user của từng service (`flight_db`, `booking_db`, `loyalty_db`, `identity_db`, `payment_db`).
- **Frontend `npm install` gặp 404 trên package chưa pin**: `web-client/Dockerfile` dùng `npm install` nên kéo `oxlint@1.94.0` bị `404 Not Found` trên registry. Đã chuyển cả `web-client/Dockerfile` và `web-admin/Dockerfile` sang `COPY package.json package-lock.json ./` và `npm ci --no-audit --no-fund` theo lockfile có sẵn.
- **Flight Catalog BuildKit Go module cache mismatch**: Cache mount `/go/pkg/mod` dùng chung có thể giữ tệp `.mod` rỗng (`emptyGoModHash`), gây lỗi checksum ở `github.com/cloudwego/base64x@v0.1.6/go.mod`. Đã cô lập cache mount bằng `id=aero-flight-go-mod` và dọn tệp rỗng trước `go mod download` trong `src/backend/flight-catalog/Dockerfile`.
- **Tự động bật toàn bộ stack với `docker compose up`**: Đã thêm `COMPOSE_PROFILES=full` vào `.env.example` và `.env`.
- **Lịch sử các sprint trước**: Khắc phục trùng alias import trong `flight-catalog/cmd/server/main.go`, bổ sung `web-client/src/data/mockData`, pin `pymongo==4.6.3` cho `motor==3.3.2`, đồng bộ credential RabbitMQ trong healthcheck, và sửa `/ready` kiểm tra upstream theo từng kết nối.

## Giới hạn hiện tại

- File `requirements.txt` của hai service Python vẫn khai báo `pytest` (và `black`/`ruff` ở `loyalty-voucher`) để phục vụ stage `test` và dev local; tuy nhiên stage production runtime trong `Dockerfile` đã lọc bỏ các gói này và dọn `pip`/`setuptools`/`wheel`/`__pycache__`.
- Cấu hình WebSocket đã được gateway chuẩn bị cho `/socket.io/` và `/ws/notifications`, nhưng Identity hiện chưa gắn Socket.IO server vào HTTP server.
- `/ready` kiểm tra khả năng kết nối TCP tới upstream; nó không thay thế kiểm tra nghiệp vụ E2E.
- Lần kiểm chứng cuối chạy trên `linux/amd64`; chưa build lại toàn bộ image cho `linux/arm64` trong phiên này.
