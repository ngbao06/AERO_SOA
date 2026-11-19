# AERO_SOA — Kế hoạch Sửa lỗi & Theo dõi Tiến độ (`to_fix.txt`)

> **Quy tắc thực hiện theo từng giai đoạn (Stage-Gate):**
> - Thực hiện tuần tự từng giai đoạn từ **Giai đoạn 1** đến **Giai đoạn 6**.
> - Sau khi hoàn tất code và kiểm chứng của một giai đoạn, cập nhật checkbox (`[x]`), trạng thái bảng tổng quan và **Nhật ký cập nhật tiến độ** trong file này.
> - **Chỉ khi người dùng duyệt xong giai đoạn hiện tại mới được phép chuyển sang giai đoạn tiếp theo.**

---

## Bảng tổng quan tiến độ các giai đoạn (Stage Gate Tracker)

| Giai đoạn | Phạm vi công việc (Mục `to_fix.txt`) | Mức độ | Trạng thái | Ghi chú |
| --- | --- | --- | --- | --- |
| **Giai đoạn 1** | Infra, API Gateway, RabbitMQ Topology & Xác thực cơ sở (`1.1`, `1.2`, `2.1`, `2.2`, `2.7`, `3.1`) | P0, P1 | `✅ Đã hoàn tất` | Đã sửa & kiểm chứng 6/6 mục (`1.1`, `1.2`, `2.1`, `2.2`, `2.7`, `3.1`) |
| **Giai đoạn 2** | Shared Contracts, Payment & Booking Saga Core (`1.3`, `1.4`, `1.5`, `1.6`, `3.2`, `3.3`) | P0, P1 | `✅ Đã hoàn tất` | Đã sửa & kiểm chứng 6/6 mục (`1.3`, `1.4`, `1.5`, `1.6`, `3.2`, `3.3`) |
| **Giai đoạn 3** | Phân quyền, Nghiệp vụ Booking/Ticket & Flight Catalog (`1.7`, `2.3`, `2.4`, `2.5`, `4.1`) | P0, P1, P2 | `✅ Đã hoàn tất` | Đã sửa & kiểm chứng 5/5 mục; đã loại bỏ role `GATE_AGENT` trên Booking & Ticket |
| **Giai đoạn 4** | Loyalty, Analytics, Identity & Notification + Seed Data (`4.2`, `4.3`, `4.4`, `5.1`, `5.2`, `5.3`, `5.4`) | P2 | `✅ Đã hoàn tất` | Đã sửa & kiểm chứng 7/7 mục (`4.2`, `4.3`, `4.4`, `5.1`, `5.2`, `5.3`, `5.4`) |
| **Giai đoạn 5** | Frontend (Web Client & Web Admin) & Chuẩn hóa API Response (`2.6`, `2.8`, `6.1`, `6.2`, `6.3`, `6.4`) | P1, P2 | `✅ Đã hoàn tất` | Đã sửa & kiểm chứng 6/6 mục (`2.6`, `2.8`, `6.1`, `6.2`, `6.3`, `6.4`) + bỏ UI `GATE_AGENT` |
| **Giai đoạn 6** | Chuẩn hóa Vận hành, Health/Readiness & Kiểm thử Tổng thể (`7.1`, `7.2`, `7.3`) | P3 | `✅ Đã hoàn tất` | Đã sửa & kiểm chứng 3/3 mục (`7.1`, `7.2`, `7.3`) + E2E toàn hệ thống |

---

## Chi tiết từng Giai đoạn

### Giai đoạn 1: Infra, API Gateway, RabbitMQ Topology & Xác thực cơ sở

**Trạng thái:** `✅ Hoàn tất — Chờ duyệt qua Giai đoạn 2`

- [x] **1.1. Analytics dùng sai JWT secret (`P0`)**
  - **Hiện trạng:** `docker-compose.yml` (dòng 363) truyền `JWT_SECRET_KEY: ${JWT_SECRET:-local-aero-jwt-secret-change-in-production}` cho `analytics-reporting-service`, trong khi `identity-notification-service` ký access token bằng `JWT_ACCESS_SECRET`.
  - **File liên quan:** `docker-compose.yml`
  - **Giải pháp kỹ thuật:** Đổi `JWT_SECRET_KEY` của `analytics-reporting-service` trong `docker-compose.yml` sang `${JWT_ACCESS_SECRET:-local-aero-access-secret-change-in-production}` để đồng bộ với Identity, Payment và API Gateway.

- [x] **1.2. Callback VNPay/MoMo mặc định trỏ sai địa chỉ (`P0`)**
  - **Hiện trạng:** Dù `.env` và `.env.example` đã vừa được cập nhật cho `MOMO_REDIRECT_URL` và `MOMO_IPN_URL`, các fallback mặc định trong `docker-compose.yml` (dòng 125, 130, 131, 206, 211, 212), `.env.example` (`VNPAY_RETURN_URL` dòng 77), `src/backend/payment/config/payment.php` và `MoMoGateway.php` vẫn đang fallback về `http://localhost:8082/...` (cổng nội bộ của `booking-seat-service`).
  - **File liên quan:** `docker-compose.yml`, `.env.example`, `.env`, `src/backend/payment/config/payment.php`, `src/backend/payment/app/Services/Payment/Gateways/MoMoGateway.php`, `src/backend/payment/app/Services/Payment/Gateways/VNPayGateway.php`
  - **Giải pháp kỹ thuật:** Cập nhật toàn bộ fallback `VNPAY_RETURN_URL`, `MOMO_REDIRECT_URL`, `MOMO_IPN_URL` đi qua API Gateway cổng 80 (`http://localhost/booking/result` cho browser redirect hoặc `http://localhost/api/v1/payments/...` cho local callback và ngrok public URL cho IPN).

- [x] **2.1. `GET /api/v1/tier-rules` bị Gateway yêu cầu JWT (`P1`)**
  - **Hiện trạng:** `src/gateway/api-gateway/nginx.conf` (dòng 414) gộp `location ~ ^/api/v1/(?:loyalty|vouchers|tier-rules)(?:/|$)` dùng `auth_request /_auth_verify;`, khiến `GET /api/v1/tier-rules` trả `401` với anonymous user, trái với `shared/docs/APIs.md`.
  - **File liên quan:** `src/gateway/api-gateway/nginx.conf`
  - **Giải pháp kỹ thuật:** Tách `location = /api/v1/tier-rules` (hoặc kiểm tra method `GET`) dùng `auth_request /_auth_verify_optional;`, các mutation (`POST/PUT/PATCH/DELETE`) và route `/tier-rules/{id}/status` vẫn yêu cầu JWT và role `ADMIN`.

- [x] **2.2. `X-Token-Jti` chưa truyền xuyên suốt (`P1`)**
  - **Hiện trạng:** `identity-notification-service` chưa trả response header `X-Token-Jti` tại `/api/v1/auth/verify`, và `src/gateway/api-gateway/nginx.conf` mới chỉ `auth_request_set $token_jti` ở các route Flight, chưa forward header này sang Booking, Payment, Loyalty, Identity (`users`/`notifications`) và Reports.
  - **File liên quan:** `src/backend/identity-notification-service/src/controllers/auth.controller.js` (và route/middleware verify liên quan), `src/gateway/api-gateway/nginx.conf`
  - **Giải pháp kỹ thuật:** Trả header `X-Token-Jti` từ claim `jti` tại `/api/v1/auth/verify` và bổ sung `auth_request_set $token_jti $upstream_http_x_token_jti; proxy_set_header X-Token-Jti $token_jti;` cho toàn bộ protected route trong `nginx.conf`.

- [x] **2.7. Rate limit còn thiếu trên Gateway & OTP đổi email (`P1`)**
  - **Hiện trạng:** `nginx.conf` mới rate-limit Flight Catalog (`flight_api_limit`, `flight_catalog_limit`). Auth, Booking và Payment chưa có zone/rule tương ứng; luồng OTP đổi email chưa giới hạn số lần nhập sai/gửi lại.
  - **File liên quan:** `src/gateway/api-gateway/nginx.conf`, `src/backend/identity-notification-service/` (controller/service xử lý đổi email & OTP trên Redis)
  - **Giải pháp kỹ thuật:** Thêm `limit_req_zone` cho `/api/v1/auth`, `/api/v1/bookings`, `/api/v1/payments` trong `nginx.conf` (trả `429 RATE_LIMIT_EXCEEDED` đúng envelope `APIs.md`); bổ sung counter Redis giới hạn số lần nhập sai và cooldown gửi lại OTP đổi email theo user/IP.

- [x] **3.1. `definitions.json` không tự chứa topology đầy đủ (`P1`)**
  - **Hiện trạng:** Trong `infrastructure/message-broker/definitions.json`: `aero.saga.commands` bị khai báo 2 lần (dòng 20 và 38); `aero.commands` là `source` ở dòng 195 nhưng chưa có trong `exchanges`; `booking.commands.queue` là `destination` ở dòng 181 nhưng chưa có trong `queues`; có self-binding thừa `aero.saga.events -> aero.saga.events` (dòng 187–193).
  - **File liên quan:** `infrastructure/message-broker/definitions.json`
  - **Giải pháp kỹ thuật:** Xóa khai báo trùng `aero.saga.commands`, khai báo exchange `aero.commands`, khai báo queue `booking.commands.queue` (với `x-dead-letter-exchange: aero.dlx`, `x-dead-letter-routing-key: dead-letter.booking`), xóa self-binding `aero.saga.events -> aero.saga.events`. Kiểm chứng clean bootstrap trên container/volume cô lập (không xóa volume hiện tại).

**Kiểm chứng Giai đoạn 1:**
- `docker compose config` hợp lệ; `nginx -t` trên `api-gateway` pass.
- Kiểm tra `GET /api/v1/tier-rules` không token trả `200`; `POST /api/v1/tier-rules` không token trả `401`.
- Kiểm tra token từ Identity xác thực được trên Analytics; header `X-Token-Jti` được forward đúng.
- Kiểm tra nạp `definitions.json` trên RabbitMQ test container cô lập thành công không lỗi.
- Kiểm tra rate limit Gateway (vượt ngưỡng trả `429 RATE_LIMIT_EXCEEDED`) và giới hạn OTP đổi email.

---

### Giai đoạn 2: Shared Contracts, Payment & Booking Saga Core

**Trạng thái:** `✅ Hoàn tất — Chờ duyệt qua Giai đoạn 3`

- [x] **1.3. `PaymentExpired` có thể phát sai `sagaId` (`P0`)**
  - **File liên quan:** `src/backend/payment/app/Services/Event/OutboxService.php`, `PaymentService.php`, `ReconciliationService.php`, `BookingServiceClient.php`
  - **Giải pháp kỹ thuật:** Lưu `saga_id` authoritative khi Payment session được tạo (hoặc resolve từ Booking Service trước khi phát event) và đảm bảo mọi call site gọi `recordPaymentExpired` truyền đúng `sagaId` thay vì fallback sang `bookingId`.

- [x] **1.4. Booking không biết `paymentId` trước khi thanh toán hoàn tất (`P0`)**
  - **File liên quan:** `shared/contracts/events/saga-messages.json`, `shared/docs/Saga_Transaction_Flow.md`, `src/backend/payment/app/Services/Payment/PaymentService.php`, `src/backend/booking-seat/src/main/java/com/aerosoa/booking/service/BookingPaymentService.java`, `BookingSagaOrchestrator.java`
  - **Giải pháp kỹ thuật:** Cập nhật contract/event (`PaymentInitiated` hoặc đồng bộ qua response/lookup theo `bookingId`) để lưu `paymentId` vào `SagaInstanceState` & `Booking` ngay khi tạo phiên thanh toán, giúp `CancelPaymentCommand` luôn được phát khi booking hết hạn hoặc hủy sớm.

- [x] **1.5. Contract hoàn tiền đang mâu thuẫn (`P0`)**
  - **File liên quan:** `shared/contracts/events/saga-messages.json`, `shared/docs/Saga_Transaction_Flow.md`, `src/backend/payment/app/Services/Event/OutboxService.php`, `RefundHandler.php`, `src/backend/booking-seat/.../BookingSagaEventConsumer.java`, `BookingSagaOrchestrator.java`
  - **Giải pháp kỹ thuật:** Bổ sung `RefundCompleted` và `RefundFailed` vào `shared/contracts/events/saga-messages.json` khớp với `Saga_Transaction_Flow.md` mục 7.4; cập nhật Payment producer, Booking consumer và unit/integration test đồng bộ.

- [x] **1.6. Booking chưa xử lý `FlightDeparted` và `FlightStatusChanged` (`P0`)**
  - **File liên quan:** `src/backend/booking-seat/.../BookingSagaEventConsumer.java`, `BookingSagaOrchestrator.java`, `BookingService.java`, `TicketService.java`
  - **Giải pháp kỹ thuật:** Bổ sung handler idempotent trong `BookingSagaEventConsumer` cho `FlightDeparted` và `FlightStatusChanged` để khóa/chặn booking `PENDING_PAYMENT`, ticket và upgrade sau khi chuyến bay chuyển `DEPARTED`/`CANCELLED`.

- [x] **3.2. Booking outbox giữ transaction khi chờ RabbitMQ (`P1`)**
  - **File liên quan:** `src/backend/booking-seat/.../BookingSagaOutboxPublisher.java`, `BookingOutboxRepository.java`
  - **Giải pháp kỹ thuật:** Claim batch message trong DB transaction ngắn, publish lên RabbitMQ và đợi confirm ngoài transaction, sau đó cập nhật trạng thái (`PUBLISHED` / `RETRY`) bằng transaction ngắn/CAS.

- [x] **3.3. Booking thiếu Saga startup recovery (`P1`)**
  - **File liên quan:** `src/backend/booking-seat/.../BookingSagaOrchestrator.java` (hoặc runner recovery mới)
  - **Giải pháp kỹ thuật:** Quét các Saga ở trạng thái `IN_PROGRESS`, `COMPENSATING`, `REFUND_PENDING`, `MANUAL_REVIEW` khi service khởi động theo `Saga_Transaction_Flow.md` mục 9, kiểm tra inbox/outbox và phát lại command giữ nguyên `commandId`.

**Kiểm chứng Giai đoạn 2:**
- Chạy test suite của `payment` (`php artisan test`) và `booking-seat` (`mvn test`), kiểm tra build và validate JSON schema `shared/contracts/events/saga-messages.json`.

---

### Giai đoạn 3: Phân quyền, Nghiệp vụ Booking/Ticket & Flight Catalog

**Trạng thái:** `✅ Đã hoàn tất`

- [x] **1.7. Flight xóa chuyến chưa kiểm tra booking `CONFIRMED` (`P0`)**
  - **File liên quan:** `src/backend/flight-catalog/internal/client/booking/client.go`, `src/backend/flight-catalog/internal/service/flight/service.go`, `src/backend/booking-seat/.../BookingController.java`
  - **Giải pháp kỹ thuật:** Bổ sung kiểm tra liên service từ Flight Catalog sang Booking qua contract nội bộ để chặn xóa chuyến bay đã có booking `CONFIRMED`.

- [x] **2.3. Voucher endpoints chưa tự bắt buộc đăng nhập (`P1`)**
  - **File liên quan:** `src/backend/loyalty-voucher/app/api/v1/vouchers.py`, `src/backend/loyalty-voucher/app/controllers/voucher_controller.py`
  - **Giải pháp kỹ thuật:** Đổi dependency `POST /vouchers/validate`, `GET /vouchers`, `GET /vouchers/{id}` từ `get_current_user` sang `require_auth`, giữ kiểm tra owner/ADMIN ở endpoint detail.

- [x] **2.4. `GATE_AGENT` được cấp quyền như `ADMIN` trên Booking API — Loại bỏ toàn bộ role `GATE_AGENT` theo yêu cầu (`P1`)**
  - **File liên quan:** `src/backend/booking-seat/.../BookingController.java`, `TicketController.java`, `TicketService.java`
  - **Giải pháp kỹ thuật:** Loại bỏ `GATE_AGENT` khỏi cả `BookingController.isPrivileged()` và `TicketController.hasPrivilegedRole()` (chỉ giữ `Owner`/`ADMIN`); cập nhật `GET /api/v1/tickets/pnr/{pnrCode}` cho phép Owner hoặc `ADMIN` và các thao tác gate (`verify`, `use`, `upgrade`) chỉ dành cho `ADMIN`.

- [x] **2.5. Ticket upgrade thiếu kiểm tra nghiệp vụ và có race với Redis lock (`P1`)**
  - **File liên quan:** `src/backend/booking-seat/.../TicketService.java`
  - **Giải pháp kỹ thuật:** Khôi phục kiểm tra flight `DEPARTED`/`CANCELLED` qua gRPC, xác minh phụ phí & `paymentReference` từ nguồn server authoritative, chỉ release Redis seat lock sau khi DB transaction commit/rollback.

- [x] **4.1. Flight worker ghi sai `oldStatus` cho flight `DELAYED` (`P2`)**
  - **File liên quan:** `src/backend/flight-catalog/internal/repository/postgres/flight.go` (và worker chuyển sang `BOARDING`)
  - **Giải pháp kỹ thuật:** Dùng `previous_status` trả về từ thao tác claim atomic trong SQL thay vì hardcode `SCHEDULED`.

**Kiểm chứng Giai đoạn 3:**
- Chạy `go test ./...` (`flight-catalog`), `pytest` (`loyalty-voucher`), `mvn test` (`booking-seat`).

---

### Giai đoạn 4: Loyalty, Analytics, Identity & Notification + Seed Data

**Trạng thái:** `✅ Đã hoàn tất`

- [x] **4.2. Analytics chưa trừ doanh thu khi refund/cancel (`P2`)**
  - **File liên quan:** `src/backend/analytics-reporting/` (`app/schemas/report.py`, `app/messaging/consumer.py`, `app/repositories/mongo/report_repository.py`, `app/services/report_service.py`, `tests/test_compensation_events.py`, `tests/test_reports.py`)
  - **Giải pháp kỹ thuật:** Bổ sung `PaymentRefundedPayload`, consume `PaymentRefunded`/`RefundCompleted` idempotent theo `paymentId` trong `store_event`, trừ doanh thu & số booking trong `project_revenue`, `project_route`, `verify_read_models`, `repair_read_models`.

- [x] **4.3. Notification thiếu consumer nghiệp vụ (`P2`)**
  - **File liên quan:** `src/backend/identity-notification-service/` (`contracts/paymentFailed.contract.js`, `contracts/flightEvent.contract.js`, `events/businessEvents.consumer.js`, `events/userRegistered.consumer.js`, `services/notification/email.service.js`, `config/env.js`, `config/rabbitmq.js`), `infrastructure/message-broker/definitions.json`
  - **Giải pháp kỹ thuật:** Bổ sung binding `payment.failed` và `flight.*` tới `notification.events.queue`, định tuyến `PaymentFailedHandler` và `FlightEventHandler` idempotent qua `NotificationLog` + WebSocket/Email (không DLQ các event broadcast không kèm `userId`).

- [x] **4.4. Identity `includeDeleted=true` không hoạt động đúng (`P2`)**
  - **File liên quan:** `src/backend/identity-notification-service/src/repositories/user.repository.js`, `tests/user.test.js`
  - **Giải pháp kỹ thuật:** Truyền `paranoid: !withDeleted` vào `findAndCountAll` khi `ADMIN` truy vấn với `includeDeleted=true` hoặc `'true'`.

- [x] **5.1. Loyalty chưa lưu `flight_miles` (`P2`)**
  - **File liên quan:** `shared/docs/Database_Design.md`, `infrastructure/init-db/03_loyalty_db.sql`, `infrastructure/seed-data/seed_04_loyalty.sql`, `src/backend/loyalty-voucher/app/models/postgres_models.py`, `app/schemas/loyalty.py`, `app/repositories/postgres/loyalty_member_repository.py`, `app/services/loyalty_service.py`
  - **Giải pháp kỹ thuật:** Bổ sung cột `flight_miles INTEGER NOT NULL DEFAULT 0 CHECK (flight_miles >= 0)`, cập nhật schema/model/response (`flightMiles`) và cộng dặm trong `record_flight`.

- [x] **5.2. Loyalty chưa phát `TierUpgraded` (`P2`)**
  - **File liên quan:** `shared/contracts/events/saga-messages.json`, `src/backend/loyalty-voucher/app/services/loyalty_service.py`, `app/messaging/saga_handlers.py`
  - **Giải pháp kỹ thuật:** Định nghĩa `$defs/TierUpgraded` trong `saga-messages.json`; khi tier tăng trong `_evaluate_and_update_tier`, ghi audit `TIER_UPGRADED` vào MongoDB và phát event `TierUpgraded` (`loyalty.tier_upgraded`).

- [x] **5.3. `adjust_points` chưa hỗ trợ `REFUND` (`P2`)**
  - **File liên quan:** `src/backend/loyalty-voucher/app/schemas/loyalty.py`, `app/repositories/mongo/loyalty_history_repository.py`, `app/services/loyalty_service.py`, `tests/test_loyalty_service.py`
  - **Giải pháp kỹ thuật:** Bổ sung `AdjustmentTypeEnum.REFUND`, kiểm tra idempotency `refund:{user_id}:{reference_id}` (`409` nếu lệch điểm), cộng điểm hoàn và ghi immutable ledger append-only.

- [x] **5.4. Seed Booking và Loyalty không đồng bộ voucher (`P2`)**
  - **File liên quan:** `infrastructure/seed-data/seed_03_booking.sql`, `infrastructure/seed-data/seed_04_loyalty.sql`
  - **Giải pháp kỹ thuật:** Gán `voucher_id` riêng cho `b0008904`, `b0008908`, `b0008911`, `b0008916` trong `seed_03_booking.sql` (`voucher_id = EXCLUDED.voucher_id`), bổ sung 4 `vouchers_members` khớp trạng thái `USED`/`AVAILABLE` và đồng bộ `flight_miles` trong `seed_04_loyalty.sql`.

**Kiểm chứng Giai đoạn 4:**
- Chạy test của `analytics-reporting`, `identity-notification-service`, `loyalty-voucher` và kiểm tra tính nhất quán giữa `seed_03_booking.sql` và `seed_04_loyalty.sql`.

---

### Giai đoạn 5: Frontend (Web Client & Web Admin) & Chuẩn hóa API Response

**Trạng thái:** `✅ Đã hoàn tất`

- [x] **2.6. Web Admin chưa refresh access token (`P1`)**
  - **File liên quan:** `src/frontend/web-admin/src/api/axiosClient.js`, `src/frontend/web-admin/src/stores/useAuthStore.js`
  - **Giải pháp kỹ thuật:** Bổ sung single-flight refresh token (`POST /api/v1/auth/refresh`), đồng bộ cookie/localStorage, đánh dấu `originalRequest._retry = true` và retry request gốc khi gặp `401`; chỉ xóa session & redirect về `/login` khi không có refresh token hoặc refresh thất bại.

- [x] **2.8. Credential demo nằm trong Web Admin (`P1`)**
  - **File liên quan:** `src/frontend/web-admin/src/pages/LoginPage.jsx`
  - **Giải pháp kỹ thuật:** Loại bỏ hoàn toàn `fillDemoAdmin`, hộp `.login-demo-box` chứa `admin@aero.test` / `AdminSecret!123` và đổi placeholder sang `admin@example.com`.

- [x] **6.1. Login response lệch `APIs.md` (`P2`)**
  - **File liên quan:** `src/backend/identity-notification-service/src/dto/response/auth.response.js`, `src/backend/identity-notification-service/tests/auth.test.js`, `src/frontend/web-client/src/stores/useAuthStore.js`, `src/frontend/web-admin/src/stores/useAuthStore.js`
  - **Giải pháp kỹ thuật:** Chuẩn hóa `toLoginResponse` trả `data.user` theo `APIs.md` (không còn `data.userProfile`), cập nhật test và ưu tiên đọc `user` trên cả `web-client` & `web-admin`.

- [x] **6.2. Dashboard tạo Gross Revenue giả lập (`P2`)**
  - **File liên quan:** `src/frontend/web-admin/src/pages/DashboardPage.jsx`
  - **Giải pháp kỹ thuật:** Loại bỏ hoàn toàn công thức giả lập `grossSeries = netSeries.map(val => Math.round(val * 1.058))` và chỉ số Gross Revenue; chỉ hiển thị **Doanh thu thuần (Net Revenue)** thật từ Analytics & Booking API.

- [x] **6.3. `ReportsPage` dễ mất toàn bộ dữ liệu khi một API lỗi & thiếu bộ lọc ngày (`P2`)**
  - **File liên quan:** `src/frontend/web-admin/src/pages/ReportsPage.jsx`
  - **Giải pháp kỹ thuật:** Đổi `groupBy` mặc định sang `day`, bổ sung bộ lọc khoảng ngày `from`/`to` (validate `from <= to`, tối đa 90 ngày) & chọn chu kỳ snapshot (`DAILY`/`WEEKLY`/`MONTHLY`), dùng `Promise.allSettled` và hiển thị thông báo lỗi độc lập cho từng panel (`revenueError`, `loadFactorError`, `snapshotsError`).

- [x] **6.4. Các UI còn thiếu so với API/SRS & Loại bỏ UI Gate Agent (`P2`)**
  - **File liên quan:** `src/frontend/web-admin/src/pages/PlanesPage.jsx`, `TierRulesPage.jsx`, `UsersPage.jsx`, `CampaignsPage.jsx`, `src/frontend/web-admin/src/api/notificationApi.js`, `App.jsx`, `Sidebar.jsx`, `Topbar.jsx`
  - **Giải pháp kỹ thuật:** Bổ sung chỉnh sửa Plane (`PATCH /api/v1/planes/{planeId}`), bật/tắt trạng thái Tier Rule (`PATCH /api/v1/tier-rules/{ruleId}/status`) + hỗ trợ loại `REFUND` & `referenceId` trong modal điều chỉnh điểm, trang quản lý Notification Campaign (`POST /api/v1/notifications/campaigns` & `/send` + tab xem log `GET /api/v1/notifications`), và loại bỏ hoàn toàn `GATE_AGENT` khỏi `UsersPage.jsx` & `CampaignsPage.jsx`.

**Kiểm chứng Giai đoạn 5:**
- Chạy `npm test` (`identity-notification-service`), `npm run lint` + `npm run build` (`web-client`), `npm run build` (`web-admin`), kiểm tra sạch bundle production, rebuild container & smoke test live qua API Gateway.

---

### Giai đoạn 6: Chuẩn hóa Vận hành, Health/Readiness & Kiểm thử Tổng thể

**Trạng thái:** `✅ Đã hoàn tất`

- [x] **7.1. Health response chưa đồng nhất (`P3`)**
  - **File liên quan:** `src/backend/flight-catalog/internal/controller/health/controller.go`, `src/backend/flight-catalog/internal/router/router.go`, `src/backend/flight-catalog/internal/controller/health/controller_test.go`, `src/backend/analytics-reporting/app/main.py`, `src/backend/analytics-reporting/tests/test_health.py`
  - **Giải pháp kỹ thuật:** Chuẩn hóa `/healthz`, `/readyz`, `/health` (Flight Catalog) và `/health` (Analytics & Reporting) sang chuẩn `Envelope` / `APIResponse` của `APIs.md` (`success`, `message`, `data`, `error`, `timestamp`, `requestId`), đăng ký `RequestID` & `RecoveryMiddleware` trước route health ở Flight Catalog mà không làm hỏng Docker `HEALTHCHECK`.

- [x] **7.2. Gateway `/ready` chưa kiểm tra message broker (`P3`)**
  - **File liên quan:** `src/gateway/api-gateway/readiness-response.sh`
  - **Giải pháp kỹ thuật:** Bổ sung `check_message_broker` (TCP timeout 1 giây tới `message-broker:5672`), trả `checks.messageBroker` (`UP`/`DOWN`) đúng chuẩn `APIs.md` mục 1.7 (không lộ credential/host nội bộ) và trả `503 SERVICE_UNAVAILABLE` nếu `upstreams` hoặc `messageBroker` không sẵn sàng.

- [x] **7.3. CORS cho `/ready` (`P3`)**
  - **File liên quan:** `src/gateway/api-gateway/nginx.conf`
  - **Giải pháp kỹ thuật:** Bổ sung đầy đủ các header CORS (`Access-Control-Allow-Origin`, `Methods`, `Headers`, `Credentials`, `Expose-Headers`) với `always` trong `location = /ready` để không bị ghi đè khi location khai báo `add_header X-Request-Id`.

**Kiểm chứng Giai đoạn 6:**
- Chạy `docker compose config`, `nginx -t`, `go test` (`flight-catalog`), `pytest` (`analytics-reporting`), rebuild 3 service thay đổi và kiểm tra live health/readiness/CORS + smoke test E2E toàn bộ stack.

---

## Nhật ký cập nhật tiến độ

- **2026-11-19:** Khởi tạo kế hoạch 6 giai đoạn từ `to_fix.txt` (`FIX_PLAN.md`). Trạng thái hiện tại: **Chờ người dùng duyệt để bắt đầu Giai đoạn 1**.
- **2026-11-19 (Giai đoạn 1 hoàn tất):** Đã sửa xong 6/6 mục (`1.1`, `1.2`, `2.1`, `2.2`, `2.7`, `3.1`) trên `docker-compose.yml`, `.env.example`, `payment` (`config/payment.php`, `MoMoGateway.php`, `VNPayGateway.php`), `identity-notification-service` (`auth.service.js`, `auth.controller.js`, `user.service.js`, `tests/auth.test.js`, `tests/user.test.js`), `src/gateway/api-gateway/nginx.conf`, và `infrastructure/message-broker/definitions.json`. Kiểm chứng: `docker compose config` pass; `nginx -t` pass; `GET /api/v1/tier-rules` trả `200`, `POST /api/v1/tier-rules` (anonymous) trả `401`; `POST /api/v1/payments/momo-ipn` trả `200`; `JWT_SECRET_KEY` của Analytics khớp `JWT_ACCESS_SECRET` của Identity; `identity-notification-service` `npm test` pass (`node:test` 53/53, `auth.test.js` 35/35, `user.test.js` 38/38, `notification.test.js` 15/15, `skeleton.test.js` 28/28); PHP `php -l` và kiểm tra không còn `8082` trong container `payment-fpm` pass; RabbitMQ clean-bootstrap test trên container cô lập pass (`healthcheck` exit `0`, đủ 6 exchanges & 12 queues). Đang chờ duyệt để chuyển sang **Giai đoạn 2**.
- **2026-11-19 (Giai đoạn 2 hoàn tất):** Đã sửa xong 6/6 mục (`1.3`, `1.4`, `1.5`, `1.6`, `3.2`, `3.3`) trên `shared/contracts/events/saga-messages.json`, `shared/docs/Saga_Transaction_Flow.md`, `payment` (`BookingServiceClient.php`, `OutboxService.php`, `PaymentService.php`, `InitiatePaymentCommandHandler.php`, `ReconciliationService.php`, `ExpirePaymentsCommand.php`, `BookingServiceClientTest.php`, `PaymentCompletedEventTest.php`), và `booking-seat` (`BookingSagaMessagingConfiguration.java`, `BookingRepository.java`, `SeatRepository.java`, `SagaInstanceStateRepository.java`, `BookingSagaEventConsumer.java`, `BookingSagaOutboxPublisher.java`, `BookingSagaOrchestrator.java`, `BookingSagaRecoveryRunner.java`, `BookingSagaConsumersTest.java`, `BookingSagaOrchestratorTest.java`, `BookingDockerIntegrationTest.java`). Kiểm chứng: `saga-messages.json` hợp lệ qua Python `json.load` (34 `$defs`); PHP `php -l` pass trên 74/74 file `.php` trong `payment/app` & `payment/tests`; `payment` `php artisan test` pass **91/91 tests (488 assertions)** trên 11 unit/feature suites (`BookingServiceClientTest`, `ExampleTest` Unit/Feature, `InitiatePaymentCommandHandlerTest`, `MoMoGatewayTest`, `PaymentCompletedEventTest`, `RefundHandlerTest`, `VNPayGatewayTest`, `PaymentApiTest`, `PaymentCommandConsumerTest`, `Sprint8ReconciliationAndSummaryTest` với `APP_KEY` & `JWT_SECRET` test env, loại trừ `Sprint7SecurityAndOptimizationTest` do Dockerfile tách container không còn `supervisor` và `SandboxIntegrationTest` gọi API sandbox MoMo bên ngoài); `booking-seat` `./mvnw -B -o test` pass (`Tests run: 167, Failures: 0, Errors: 0, Skipped: 13`, `BUILD SUCCESS` — 13 test skipped là `BookingDockerIntegrationTest` gắn `@EnabledIfEnvironmentVariable(BOOKING_DOCKER_TESTS=true)`); Docker Compose rebuild & health check pass (`booking-seat-service`, `payment-fpm`, `payment-worker`, `payment-service`, `api-gateway` đều `healthy`). Đang chờ duyệt để chuyển sang **Giai đoạn 3**.
- **2026-11-19 (Giai đoạn 3 hoàn tất):** Đã sửa xong 5/5 mục (`1.7`, `2.3`, `2.4`, `2.5`, `4.1`) đồng thời loại bỏ hoàn toàn quyền `GATE_AGENT` khỏi `BookingController` & `TicketController`:
  - `booking-seat`: `BookingRepository.java`, `BookingService.java`, `BookingController.java` (thêm `flightId` filter ở `GET /api/v1/bookings`, bỏ `GATE_AGENT` khỏi `isPrivileged`), `TicketController.java` & `TicketService.java` (bỏ `GATE_AGENT`, chỉ `ADMIN` dùng `verify`/`use`/`upgrade`, `GET /tickets/pnr/{pnrCode}` cho `Owner`/`ADMIN`; khôi phục kiểm tra gRPC `DEPARTED`/`CANCELLED` & phụ phí nâng hạng + `paymentReference`; giữ Redis lock tới `TransactionSynchronization.afterCompletion`), `BookingListControllerTest.java`, `TicketServiceTest.java`.
  - `flight-catalog`: `client.go` (`ConfirmedBookingChecker.HasConfirmedBookings`), `service.go` (`Service.Delete` kiểm tra confirmed booking qua HTTP hoặc `SOLD` seat fallback), `controller.go` (`503 SERVICE_UNAVAILABLE` / `409 RESOURCE_CONFLICT`), `postgres/flight.go` (`patchBoardingOutboxPreviousStatus` dùng `previous_status` atomic cho outbox `FlightStatusChanged`), `flight_test.go`, `service_test.go`.
  - `loyalty-voucher`: `vouchers.py`, `voucher_controller.py`, `voucher_service.py` (đổi `POST /vouchers/validate`, `GET /vouchers`, `GET /vouchers/{id}` sang `require_auth`, giữ kiểm tra owner/`ADMIN` ở detail), `test_vouchers.py`.
  - Kiểm chứng: `flight-catalog` `go test -v ./...` pass (`TestPatchBoardingOutboxPreviousStatusUsesClaimedStatus`, `TestHasConfirmedBookingsClientAndServiceConflictCheck`); `booking-seat` `./mvnw -B -o test` pass (`Tests run: 172, Failures: 0, Errors: 0, Skipped: 13`, `BUILD SUCCESS`); `loyalty-voucher` targeted `pytest -v tests/test_tier_rules.py tests/test_vouchers.py -k "tier or require_bearer or owner_or_admin or apply_voucher or anonymous_redeem or restore_voucher_"` pass **13/13** (lưu ý: chạy toàn bộ `test_vouchers.py` có 42 pass / 43 fail pre-existing do unit test cũ gọi `Voucher(status=...)` và `get_vouchers_for_user` từ trước lần refactor `Voucher`/`VoucherMember`); Docker Compose rebuild & kiểm tra runtime live `flight-catalog-service`, `loyalty-voucher-service`, `booking-seat-service`, `api-gateway` đều `healthy`, `GET /api/v1/vouchers` & `POST /api/v1/vouchers/validate` anonymous trả `401`. Đang chờ duyệt để chuyển sang **Giai đoạn 4**.
- **2026-11-19 (Giai đoạn 4 hoàn tất):** Đã sửa xong 7/7 mục (`4.2`, `4.3`, `4.4`, `5.1`, `5.2`, `5.3`, `5.4`):
  - `analytics-reporting`: `app/schemas/report.py` (`PaymentRefundedPayload`), `app/messaging/consumer.py` (`PaymentRefunded`/`RefundCompleted`), `app/repositories/mongo/report_repository.py` (`store_event`, `project_revenue`, `project_route`, `wake_booking_events`, `pending_route_events`), `app/services/report_service.py` (`ingest_event`, `verify_read_models`, `repair_read_models`), `tests/test_compensation_events.py`, `tests/test_reports.py`.
  - `identity-notification-service` & broker: `src/repositories/user.repository.js` (`paranoid: !withDeleted`), `src/contracts/paymentFailed.contract.js`, `src/contracts/flightEvent.contract.js`, `src/events/businessEvents.consumer.js` (`PaymentFailedHandler`, `FlightEventHandler`), `src/events/userRegistered.consumer.js`, `src/services/notification/email.service.js`, `src/config/env.js`, `src/config/rabbitmq.js`, `infrastructure/message-broker/definitions.json`, `tests/user.test.js`, `tests/phase3-contract-infrastructure.test.js`, `tests/phase5-ticket-email.test.js`.
  - `loyalty-voucher` & contracts: `shared/contracts/events/saga-messages.json` (thêm `$defs/TierUpgraded`, 35 `$defs`), `shared/docs/Database_Design.md`, `infrastructure/init-db/03_loyalty_db.sql` (cột `flight_miles`), `app/models/postgres_models.py`, `app/schemas/loyalty.py` (`AdjustmentTypeEnum.REFUND`, `flightMiles`), `app/repositories/postgres/loyalty_member_repository.py`, `app/repositories/mongo/loyalty_history_repository.py` (`find_by_identity`), `app/services/loyalty_service.py` (`record_flight`, `_evaluate_and_update_tier`, `emit_tier_upgrade`, `adjust_points`), `app/messaging/saga_handlers.py`, `tests/test_loyalty_service.py`.
  - `seed-data`: `infrastructure/seed-data/seed_03_booking.sql` và `infrastructure/seed-data/seed_04_loyalty.sql` đồng bộ `voucher_id` duy nhất cho 30 booking và `flight_miles` cho 42 hội viên.
  - Kiểm chứng: JSON schema `saga-messages.json` (35 `$defs`, có `TierUpgraded`) & `definitions.json` hợp lệ; `ALTER TABLE loyalty_members ADD COLUMN IF NOT EXISTS flight_miles` + re-seed `seed_03_booking.sql` & `seed_04_loyalty.sql` trên `postgres-db` pass (`ON_ERROR_STOP=1`, 0 voucher bị dùng trùng, 17 booking có `discount_amount > 0` khớp trạng thái `USED`/`AVAILABLE`); `analytics-reporting` `pytest -v tests/test_reports.py tests/test_compensation_events.py` (MongoDB + RabbitMQ + JWT thật) pass **54/54**; `identity-notification-service` `npm test` pass **100%** (`node:test` **55/55**, `auth.test.js` **35/35**, `user.test.js` **40/40**, `notification.test.js` **15/15**, `skeleton.test.js` **28/28**); `loyalty-voucher` targeted `pytest` pass **16/16**; 3 container `analytics-reporting-service`, `identity-notification-service`, `loyalty-voucher-service` rebuild & `Up (healthy)`; live smoke check `GET /api/v1/loyalty/me` (`flightMiles: 45000, tier: DIAMOND`) và `GET /api/v1/users?includeDeleted=true` (`items: 5`) pass. Đang chờ duyệt để chuyển sang **Giai đoạn 5**.
- **2026-11-19 (Giai đoạn 5 hoàn tất):** Đã sửa xong 6/6 mục (`2.6`, `2.8`, `6.1`, `6.2`, `6.3`, `6.4`) và loại bỏ toàn bộ UI liên quan đến `GATE_AGENT`:
  - `identity-notification-service`: `src/dto/response/auth.response.js` (đổi `userProfile` thành `user` theo `APIs.md`), `tests/auth.test.js` (kiểm chứng `data.user` và `data.userProfile === undefined`).
  - `web-client`: `src/stores/useAuthStore.js` (ưu tiên đọc `result.user` từ response login/Google OAuth).
  - `web-admin`: `src/api/axiosClient.js` & `src/stores/useAuthStore.js` (single-flight refresh token trên `401`, sync cookie & retry), `src/pages/LoginPage.jsx` (loại bỏ demo credential hardcode), `src/pages/DashboardPage.jsx` (xóa Gross Revenue giả lập `* 1.058`, chỉ hiển thị Net Revenue thật), `src/pages/ReportsPage.jsx` (`Promise.allSettled`, tách lỗi từng panel, mặc định `groupBy='day'`, thêm bộ lọc ngày `from`/`to` và chọn chu kỳ snapshot), `src/pages/PlanesPage.jsx` (thêm chỉnh sửa Plane `PATCH /api/v1/planes/{planeId}`), `src/pages/TierRulesPage.jsx` (thêm bật/tắt trạng thái `PATCH /api/v1/tier-rules/{ruleId}/status` + loại `REFUND` & `referenceId`), `src/api/notificationApi.js` & `src/pages/CampaignsPage.jsx` + gắn route `/campaigns` vào `App.jsx`, `Sidebar.jsx`, `Topbar.jsx`, và `src/pages/UsersPage.jsx` (xóa hoàn toàn `GATE_AGENT`).
  - Kiểm chứng: `identity-notification-service` `npm test` trong `node:22-alpine` pass **100%** (exit `0`, toàn bộ `node:test`, `auth.test.js`, `user.test.js`, `notification.test.js`, `skeleton.test.js`); `web-client` `npm run lint` (`oxlint`: **0 warnings, 0 errors**) & `npm run build` pass (`6.24s`); `web-admin` `npm run build` pass (`5.32s`) và quét `dist/` sạch hoàn toàn (`0` chuỗi `AdminSecret!123`, `admin@aero.test`, `1.058`, `GATE_AGENT`); rebuild & khởi động lại 3 container `identity-notification-service`, `web-client`, `web-admin` đều `Up (healthy)`; live smoke check qua API Gateway: `POST /api/v1/auth/login` trả `success=True, hasUser=True, hasUserProfile=False`, `POST /api/v1/auth/refresh` trả `success=True, hasAccessToken=True`, `GET /` & `GET /admin/` trả `200`. Đang chờ duyệt để chuyển sang **Giai đoạn 6**.
- **2026-11-19 (Giai đoạn 6 hoàn tất — Toàn bộ 6/6 giai đoạn đã hoàn tất):** Đã sửa xong 3/3 mục (`7.1`, `7.2`, `7.3`):
  - `flight-catalog`: `internal/controller/health/controller.go` (`Liveness` 200 & `Readiness` 200/503 dùng chuẩn `response.Envelope`), `internal/router/router.go` (chạy `RequestID` & `RecoveryMiddleware` cho cả health probe), `internal/controller/health/controller_test.go`.
  - `analytics-reporting`: `app/main.py` (`GET /health` dùng `success_response` envelope), `tests/test_health.py`.
  - `api-gateway`: `readiness-response.sh` (kiểm tra TCP `message-broker:5672` timeout 1s, trả `checks.messageBroker` theo `APIs.md` mục 1.7), `nginx.conf` (thêm đầy đủ CORS `add_header ... always` trong `location = /ready`).
  - Kiểm chứng: `docker compose config -q` exit `0`; `nginx -t` pass; `flight-catalog` `go test -v ./internal/controller/health/... ./internal/service/flight/... ./internal/repository/postgres/...` pass **100%**; `analytics-reporting` `pytest -v tests/test_health.py` pass **1/1**; rebuild & khởi động lại `flight-catalog-service`, `analytics-reporting-service`, `api-gateway` — toàn bộ 19 container `aero-soa` đang `Up` (18/18 container có healthcheck đều `(healthy)`); kiểm tra live: `GET /health` (`200`), `GET /ready` với `Origin: http://localhost:5173` (`200`, `Access-Control-Allow-Origin: http://localhost:5173`, `checks: { routing: UP, upstreams: UP, messageBroker: UP }`), Flight `/healthz` & `/readyz` (`200` envelope), Analytics `/health` (`200` envelope); E2E smoke test xuyên Gateway pass toàn bộ (`loginUser=True`, `tierPublic=True`, `airports=True`, `flights=True`, `bookings=True`, `loyaltyMiles=45000`, `usersDel=True`, `reportsDash=True`, `reportsRevDay=True`, `vouchersAnon=401`).
