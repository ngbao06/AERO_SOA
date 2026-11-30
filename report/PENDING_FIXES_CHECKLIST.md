# Danh sách các hạng mục cần rà soát và chỉnh sửa thêm (`PENDING_FIXES_CHECKLIST.md`)

## 1. Bộ kiểm thử Postman / Newman (`test-new/`)

- [ ] **`01_Identity_Auth_Notification.postman_collection.json` — Request `Reject invalid Google credential`**
  - Hiện trạng: Trả về `501 GOOGLE_AUTH_NOT_CONFIGURED` khi biến `GOOGLE_CLIENT_ID` trong `.env` để trống, trong khi test assertion kỳ vọng `401 AUTHENTICATION_REQUIRED`.
  - Cần xử lý: Cấu hình `GOOGLE_CLIENT_ID` mẫu cho môi trường test hoặc cập nhật kỳ vọng trong collection cho phép `501` khi chưa cấu hình Google OAuth.

- [ ] **`03_Booking_Seat_Ticket.postman_collection.json` — Request `Passenger finds own ticket by PNR`**
  - Hiện trạng: `GET /api/v1/tickets/pnr/{pnrCode}` trả về `403 FORBIDDEN` thay vì `200 OK` đối với tài khoản `passenger1@aero.test`.
  - Cần xử lý: Kiểm tra khớp `userId` sở hữu booking/ticket của mã PNR fixture trong `seed_03_booking.sql` hoặc thứ tự chạy request hủy booking trước đó trong collection.

- [ ] **`04_Payment.postman_collection.json` — Nhóm request tạo giao dịch Stripe & Idempotency**
  - Hiện trạng:
    - `Create Stripe payment with idempotency key` trả về `422 BUSINESS_RULE_VIOLATION` (do thiếu cấu hình `STRIPE_SECRET_KEY` hợp lệ hoặc trạng thái `pendingBookingId` đã thay đổi).
    - `Replay identical Stripe payment request idempotently` trả về `422` thay vì `201`.
    - `Reject same key with different fingerprint` trả về `422` thay vì `409 IDEMPOTENCY_CONFLICT`.
    - `Cancel freshly created processing payment` trả về `404` do bước tạo payment phía trên không sinh ra `paymentId`.
  - Cần xử lý: Bổ sung khóa `STRIPE_SECRET_KEY` (Test Mode) hoặc cơ chế fallback/sandbox trong `APP_ENV=local/testing`, đồng thời đảm bảo `pendingBookingId` ở trạng thái `PENDING_PAYMENT` còn hạn trước khi chạy collection `04_Payment`.

- [ ] **`01_Contract_Schema_Validation.postman_collection.json` — Request `Booking detail schema`**
  - Hiện trạng: `GET /api/v1/bookings/{id}` trả về `subtotalAmount` và `discountAmount` ở kiểu `number` (hoặc `null`), trong khi JSON Schema trong test đang kỳ vọng kiểu `string` định dạng thập phân.
  - Cần xử lý: Đồng bộ kiểu dữ liệu `subtotalAmount` / `discountAmount` giữa DTO của `booking-seat-service` và schema kiểm tra trong `test-new/scripts/generate-postman.js`.

- [ ] **`01_Saga_Cross_Service_Flows.postman_collection.json` — Luồng Happy Path & Compensation Saga E2E**
  - Hiện trạng:
    - `Happy — initiate payment idempotently` và `Compensation — initiate payment` trả về `422`.
    - `Happy — local payment simulator returns success` và `Compensation — local payment simulator returns failure` (`/api/v1/payments/mock-simulate`) trả về `401`.
    - Các bước poll trạng thái Saga phía sau (`CONFIRMED` / `PAYMENT_FAILED` / nhả ghế `AVAILABLE`) chưa chuyển trạng thái do bước khởi tạo/giả lập thanh toán bị từ chối.
  - Cần xử lý: Kiểm tra điều kiện xác thực và cấu hình `APP_ENV=local` / `MOCK_GATEWAY_SECRET` trên endpoint `/api/v1/payments/mock-simulate` cùng payload khởi tạo payment trong `01_Saga_Cross_Service_Flows`.

---

## 2. Bộ kiểm thử Unit / Integration của từng Service

- [ ] **`src/frontend/web-client` — Vitest (`PaymentBookingPage.test.jsx`)**
  - Hiện trạng: Khi chạy `vitest run`, báo lỗi `Cannot find module 'src/test/setup.js'` do tệp `src/frontend/web-client/src/test/setup.js` được khai báo trong `vite.config.js` nhưng chưa có trên repo.
  - Cần xử lý: Thêm tệp `src/frontend/web-client/src/test/setup.js` (import `@testing-library/jest-dom`) hoặc cập nhật `setupFiles` trong `vite.config.js`.

- [ ] **`src/backend/identity-notification-service` — Node Test Runner (`npm test`)**
  - Hiện trạng: `62/65` subtests PASS; `3` subtests kiểm tra tĩnh đường dẫn tương đối (`../../gateway/api-gateway/nginx.conf` và `../../frontend/...`) báo lỗi khi chạy độc lập trong container do chỉ mount thư mục service và `shared/contracts`.
  - Cần xử lý: Mount đầy đủ thư mục `src/gateway` và `src/frontend` khi chạy test trong container hoặc chạy trực tiếp từ thư mục gốc monorepo sau khi `npm ci`.

- [ ] **`src/backend/booking-seat` — Maven Test (`./mvnw test`)**
  - Hiện trạng: Máy host đang cài JDK 17 (`Temurin-17.0.20.1`), trong khi `pom.xml` của `booking-seat` yêu cầu JDK 21; chạy qua Docker build stage `dependency:go-offline` mất nhiều thời gian tải Maven Central.
  - Cần xử lý: Cài JDK 21 trên máy host hoặc gắn persistent Maven cache volume (`/root/.m2`) cho container `booking-unit-tests` trong `test-new/docker-compose.tests.yml` để chạy trọn bộ 20 file JUnit 5.

---

## 3. Giám sát & Hạ tầng Docker (`infrastructure/`)

- [ ] **Endpoint `/actuator/prometheus` của `booking-seat-service`**
  - Hiện trạng: Trên giao diện Prometheus Targets (`http://127.0.0.1:9090/targets`), target `booking-seat` (`http://booking-seat-service:8082/actuator/prometheus`) báo `HTTP status 500` (trong khi `/actuator/health` vẫn `UP`).
  - Cần xử lý: Kiểm tra dependency `micrometer-registry-prometheus` trong `src/backend/booking-seat/pom.xml` và cấu hình `management.endpoints.web.exposure.include=health,info,prometheus` trong `application.yml`.

- [ ] **Container `cadvisor` và `node-exporter` trên Windows Docker Desktop (WSL2)**
  - Hiện trạng: Khi bật đồng thời cả 23 container, `cadvisor` (`privileged: true`, mount `/:/rootfs:ro`, `/var/lib/docker:ro`) tiêu thụ nhiều tài nguyên trên WSL2.
  - Cần xử lý: Giới hạn `mem_limit` / `cpus` hoặc tách profile riêng nếu chạy trên máy Windows RAM hạn chế.

---

## 4. Hình ảnh và Số liệu trong Báo cáo (`report/`) cần cập nhật lại sau khi sửa xong mục 1–3

- [ ] **`report/images/6/fig-6-1-newman-e2e-results.png`**: Chụp lại sau khi fix xong các assertion fail ở Mục 1 (để đạt `168/168` hoặc `176/176` PASS).
- [ ] **`report/images/6/fig-6-2-backend-test-results.png`**: Chụp lại sau khi bổ sung kết quả chạy `mvnw test` (Booking & Seat) và `vitest run` (Web Client) ở Mục 2.
- [ ] **`report/images/5/fig-5-11-grafana-dashboard.png` & `fig-5-14-prometheus-alerts.png`**: Chụp lại sau khi fix target `/actuator/prometheus` của `booking-seat-service` để toàn bộ targets hiển thị `UP`.
- [ ] **`report/images/5/fig-5-10-mailpit-eticket.png`**: Mở chi tiết 1 email xác nhận vé điện tử (`[AERO] Vé điện tử & Mã đặt chỗ PNR`) có đính kèm file `.pdf` trong Mailpit trước khi chụp để thấy rõ nội dung vé và tệp PDF đính kèm.
- [ ] **`report/chapters/chuong6.tex`, `report/chapters/phu_luc.tex`, `report/REPORT.md` và `report/main.pdf`**: Cập nhật lại con số Pass/Fail tại `Bảng 6.1` và `Bảng D.1` rồi chạy `xelatex` biên dịch lại `main.pdf`.
