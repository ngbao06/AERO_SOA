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

Chỉ chạy hạ tầng dùng chung để phát triển service từ IDE:

```powershell
docker compose up -d --wait
```

Chạy Booking & Seat cùng PostgreSQL, MongoDB, Redis và RabbitMQ:

```powershell
docker compose --profile booking up -d --build --wait booking-seat-service
```

Chạy toàn bộ hệ thống:

```powershell
docker compose --profile full up -d --build --wait
```

Các profile backend riêng gồm `flight`, `booking`, `payment`, `loyalty`, `identity` và `analytics`. Có thể dùng `backend` để chạy sáu backend, `frontend` cho web client và `gateway` cho Nginx gateway.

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

- `GET http://localhost/health` kiểm tra tiến trình gateway.
- `GET http://localhost/ready` trả `200` khi frontend và sáu HTTP upstream đều mở cổng; trả `503` khi thiếu một upstream.
- Healthcheck của từng service dùng endpoint ứng dụng, ngoại trừ Flight Catalog tạm kiểm tra TCP do source chưa có HTTP health endpoint.
- Hai service FastAPI chạy một Uvicorn worker theo mặc định để không tạo nhiều RabbitMQ consumer. Có thể thay đổi bằng `LOYALTY_WORKERS` và `ANALYTICS_WORKERS` sau khi xác minh consumer xử lý cạnh tranh an toàn.

## Build đa kiến trúc

Build từng image cho `linux/amd64` và `linux/arm64` bằng Buildx. Không dùng `--push` nếu chỉ cần kiểm tra build:

```powershell
docker buildx build --platform linux/amd64,linux/arm64 src/backend/booking-seat
docker buildx build --platform linux/amd64,linux/arm64 src/backend/payment --target payment-fpm
docker buildx build --platform linux/amd64,linux/arm64 src/backend/payment --target payment-nginx
```

Build đa nền tảng không thể nạp đồng thời nhiều kiến trúc vào image store cục bộ. Dùng registry nội bộ và `--push` khi cần phát hành image.

## Báo cáo kiểm chứng

- Ngày 12/10/2026, `docker compose --profile full config --quiet` hoàn tất với exit code `0`.
- `docker compose --profile full up -d --build --wait` hoàn tất với exit code `0` trên `linux/amd64`. Cả chín image ứng dụng build thành công và toàn bộ 13 container ở trạng thái `healthy`.
- `GET http://localhost/health` trả `200` với trạng thái `UP`; `GET http://localhost/ready` trả `200` với `routing: UP` và `upstreams: UP`.
- `nginx -t` thành công trong container API Gateway. Frontend `/` trả HTTP `200`.
- RabbitMQ tự khôi phục user quản trị và quyền `configure/write/read` từ biến môi trường sau khi container được force-recreate với volume hiện có.
- Các image backend chạy bằng user không phải root theo Dockerfile tương ứng.

## Nhật ký lỗi đã xử lý

- Flight Catalog ban đầu không biên dịch do import alias `flightCtrl` và `flightSvc` bị khai báo trùng trong `cmd/server/main.go`. Sau khi source được sửa, bước `go build` hoàn tất.
- Web Client ban đầu dừng ở Vite vì thiếu `src/data/mockData`. Module dữ liệu được bổ sung và quy tắc `.gitignore` được thu hẹp để file được theo dõi.
- Loyalty & Voucher ban đầu lỗi runtime `ImportError: cannot import name '_QUERY_OPTIONS' from 'pymongo.cursor'`. `pymongo` được pin về `4.6.3`, tương thích với `motor==3.3.2`.
- Booking & Seat và Analytics ban đầu bị RabbitMQ từ chối với `ACCESS_REFUSED`. File definitions không chứa user, còn volume hiện tại cũng không có user. Healthcheck RabbitMQ nay đồng bộ credential và permissions trước khi service phụ thuộc được khởi động.
- Request `/ready` đầu tiên sau khi recreate từng trả kết quả cũ được tính lúc startup. Readiness server nay tạo handler theo từng kết nối và kiểm tra upstream tại thời điểm request.

## Giới hạn hiện tại

- Frontend chưa có lockfile nên builder vẫn dùng `npm install`; build chưa có tính lặp lại chặt như `npm ci`.
- Requirements của hai service Python vẫn chứa dependency kiểm thử/phát triển.
- Cấu hình WebSocket đã được gateway chuẩn bị cho `/socket.io/` và `/ws/notifications`, nhưng Identity hiện chưa gắn Socket.IO server vào HTTP server.
- `/ready` kiểm tra khả năng kết nối TCP tới upstream; nó không thay thế kiểm tra nghiệp vụ E2E.
- Lần kiểm chứng cuối chạy trên `linux/amd64`; chưa build lại toàn bộ image cho `linux/arm64` trong phiên này.
