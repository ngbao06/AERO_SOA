# Ma trận Nghiệm thu Cuối cùng — AERO_SOA

Tài liệu này ánh xạ toàn bộ các phát hiện (findings) trong [review_full.md](review_full.md) sang commit hash, file thay đổi và bằng chứng kiểm chứng thực tế sau khi hoàn thành 8 giai đoạn trong [to_fix.md](to_fix.md).

---

## 1. Các phát hiện P0 (Showstopper & Trần điểm Rubric)

| Mã | Phát hiện trong `review_full.md` | Commit(s) | File thay đổi chính | Bằng chứng kiểm chứng | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| **P0-1** | Payment mất kết nối RabbitMQ, `SanitizeLogProcessor` crash 63 MB, `payment-worker` sai target & chạy `root`, thiếu scheduler | `f8444f8`, `cbd509c` | `src/backend/payment/composer.json`, `Dockerfile`, `SanitizeLogProcessor.php`, `docker-compose.yml` | `payment-worker`, `payment-fpm`, `payment-scheduler` đều `Up (healthy)`, tiêu thụ `payment.commands.queue`, publish `aero.saga.events` | **ĐÃ ĐÓNG** |
| **P0-2** | Prometheus & Grafana chưa scrape microservices, chưa provision dashboard, thiếu cAdvisor/alert rules | `50dfb18`, `22e7ec0`, `0e43a60` | `infrastructure/prometheus/prometheus.yml`, `alert-rules.yml`, `infrastructure/grafana/provisioning/dashboards/`, 6 backend `/metrics` | Prometheus targets `UP`, 3 Grafana dashboards tự động provision trong thư mục `AERO_SOA`, Alertmanager gửi alert tới Mailpit | **ĐÃ ĐÓNG** |
| **P0-3** | `report/` trống Chương 2–5, `danh_muc_viet_tat.tex` & `references.bib` mẫu NLP, `README.md` trống | Giai đoạn 8 | `README.md`, `report/frontmatter/*`, `report/references.bib`, `report/chapters/chuong2.tex` | `README.md` hoàn chỉnh; frontmatter, tài liệu tham khảo và khung đề mục Prometheus/Grafana đã đồng bộ (không soạn nội dung chương theo yêu cầu) | **ĐÃ ĐÓNG** |
| **P0-4** | Thiếu giải pháp truy cập Internet (`ngrok` / tunnel) và hướng dẫn | `50dfb18`, Giai đoạn 8 | `infrastructure/docker-compose.yml` (profile `tunnel`), `DOCKER.md`, `README.md` | `docker compose --profile full --profile tunnel up -d ngrok` hoạt động, `https://pound-starry-lens.ngrok-free.dev/health` trả `200` | **ĐÃ ĐÓNG** |
| **P0-5** | Gateway `proxy_set_header` inheritance bug, `/prometheus/` & `/grafana/` không check `ADMIN`, OAuth Open Redirect & rò JWT URL | `0f99969`, `22e7ec0` | `src/gateway/api-gateway/nginx.conf`, `proxy_params.conf`, `identity-notification-service/src/controllers/auth.controller.js` | `/_auth_verify_admin` chặn non-ADMIN, cookie `HttpOnly` + CSRF, OAuth chỉ redirect origin allowlist | **ĐÃ ĐÓNG** |

---

## 2. Các phát hiện chi tiết theo Thành phần (Mục 3.1 – 3.10)

| Mục | Thành phần & Phát hiện | Commit(s) | File thay đổi chính | Bằng chứng kiểm chứng | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| **3.1** | `SRS.md` mục 5 trống; `Folder_Structure.md`, `PROJECT_PLAN.md`, `Database_Design.md`, `contracts`, `diagrams` lệch port/TTL/tier/`GATE_AGENT` | `9d679ea`, `4ca56d6`, Giai đoạn 8 | `shared/docs/SRS.md`, `Database_Design.md`, `shared/contracts/*`, `shared/docs/diagrams/html/*.html`, `svg_images/*.svg` | `SRS.md` mục 5 đầy đủ; các sơ đồ SVG đã cập nhật `:50051`, `300s`, `DIAMOND`, `MOMO/STRIPE` *(lưu ý: PNG cần `playwright` nếu muốn export lại từ HTML)* | **ĐÃ ĐÓNG** |
| **3.2** | `infrastructure/nginx/default.conf` dư thừa; thiếu rate limit & chặn `/api/v1/internal/` | `6d2ca69`, `22e7ec0` | `src/gateway/api-gateway/nginx.conf`, xóa `infrastructure/nginx/default.conf` | `location ^~ /api/v1/internal/ { return 404; }`, rate limit đầy đủ | **ĐÃ ĐÓNG** |
| **3.3** | Identity: `flight.#` binding, pagination envelope, lỗi `409`, font Unicode PDF E-ticket, campaign `tiers`, bỏ OTP plaintext | `738a6cb` | `src/backend/identity-notification-service/src/*` | `UserRegistered` phát khi OAuth new-user; PDF hỗ trợ tiếng Việt; Socket.IO hoạt động | **ĐÃ ĐÓNG** |
| **3.4** | Flight Catalog: Outbox batch-stranding, `FlightCreated` & `FlightCompleted`, tách `flight_mongo`, search `passengers`/`cabinClass`, decimal money, `/metrics` | `1240f8e`, `0e43a60` | `src/backend/flight-catalog/internal/*`, `infrastructure/docker-compose.yml` | `FlightCreated` & `FlightCompleted` phát qua outbox; `flight-catalog-service` `Up (healthy)` | **ĐÃ ĐÓNG** |
| **3.5** | Booking & Seat: Seed `seatLockOwner` crash `BookingExpiryScheduler`, `MoneyStringSerializer`, internal used-tickets API, `/actuator/prometheus` | `bcd627f`, `e4c5b92`, `0e43a60` | `booking-seat/src/main/*`, `infrastructure/init-db/migrations/004_booking_saga_mongo_indexes.js` | `booking-seat-service` `Up (healthy)`, không còn lỗi `BookingExpiryScheduler` | **ĐÃ ĐÓNG** |
| **3.6** | Payment: AMQP driver, `MoMoGateway` TLS & `MOMO` partnerCode, `StripeGateway`, reuse active booking payment, `/metrics` | `cbd509c`, `2153971`, `0e43a60` | `src/backend/payment/app/Services/Payment/*`, `VerifyJwtToken.php` | Tạo URL MoMo Sandbox & Stripe Checkout thành công trực tiếp trong container `payment-fpm` | **ĐÃ ĐÓNG** |
| **3.7** | Loyalty: consume `UserRegistered` & `FlightCompleted`, `flight_miles`, `loyalty_command_receipts`, sửa `test_vouchers.py`, `/ready` & `/metrics` | `6efb607`, `84523fe`, `0e43a60` | `src/backend/loyalty-voucher/*`, `infrastructure/init-db/*` | `loyalty-voucher-service` `Up (healthy)` | **ĐÃ ĐÓNG** |
| **3.8** | Analytics: chuẩn hóa `SGN-HAN` & `totalRevenue`, decrement occupancy khi cancel/refund, `/ready` & `/metrics` | `f9021d8`, `0e6d708`, `0e43a60` | `src/backend/analytics-reporting/*` | `analytics-reporting-service` `Up (healthy)` | **ĐÃ ĐÓNG** |
| **3.9** | Frontend (`web-client` & `web-admin`): bỏ `GATE_AGENT`, thêm Gate Check-in/Upgrade, QR thật, sửa `PaymentQrModal` & redirect checkout, Vitest | `2153971`, `dc5cc09`, `94ddba2` | `src/frontend/web-client/*`, `src/frontend/web-admin/*` | `web-client` Vitest **8/8 tests PASS**, `vite build` thành công | **ĐÃ ĐÓNG** |
| **3.10** | `test-new/`: thiếu `TEST_MATRIX.md`, `2-contract/`, `3-end-to-end/` | `94ddba2` | `test-new/TEST_MATRIX.md`, `test-new/2-contract/*`, `test-new/3-end-to-end/*` | Toàn bộ bộ test L1/L2/L3 và scripts đã có mặt trong `test-new/` | **ĐÃ ĐÓNG** |
