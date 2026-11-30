# Hướng Dẫn Import và Kiểm Thử API AERO_SOA Bằng Postman

Thư mục `test-new/` chứa toàn bộ bộ kiểm thử Postman cho hệ thống **AERO_SOA**, bao gồm **8 collection chính** (chia theo 3 cấp độ kiểm thử), **1 file Environment** dùng chung và ma trận kiểm thử chi tiết tại `TEST_MATRIX.md`.

---

## 1. Cấu trúc thư mục

| Đường dẫn | Mô tả |
| --- | --- |
| `AERO_SOA.postman_environment.json` | File biến môi trường dùng chung (`AERO_SOA_Environment`) chứa `baseUrl`, các ID fixture seed sẵn và biến lưu token tự động. |
| `1-isolated-service/` | **6 collection kiểm thử độc lập từng microservice:**<br>- `01_Identity_Auth_Notification.postman_collection.json`<br>- `02_Flight_Catalog.postman_collection.json`<br>- `03_Booking_Seat_Ticket.postman_collection.json`<br>- `04_Payment.postman_collection.json`<br>- `05_Loyalty_Voucher_Tier.postman_collection.json`<br>- `06_Analytics_Reporting.postman_collection.json` |
| `2-contract/` | **1 collection kiểm thử Contract & Schema:**<br>- `01_Contract_Schema_Validation.postman_collection.json` |
| `3-end-to-end/` | **1 collection kiểm thử luồng Saga xuyên service:**<br>- `01_Saga_Cross_Service_Flows.postman_collection.json` |
| `TEST_MATRIX.md` | Ma trận liệt kê chi tiết toàn bộ test case, điều kiện đầu vào và kết quả mong đợi. |
| `scripts/` | Script sinh lại collection (`generate-postman.js`) và kiểm tra cấu trúc (`validate-postman.js`). |
| `L1_isolated/` | 6 collection phiên bản cũ được giữ lại để tương thích ngược (không thuộc bộ 8 collection chính). |

---

## 2. Điều kiện tiên quyết trước khi chạy test

1. **Khởi động toàn bộ stack local bằng Docker Compose** (đã nạp dữ liệu seed):
   ```powershell
   docker compose up -d --wait
   ```
2. Kiểm tra API Gateway đã sẵn sàng (`HTTP 200`):
   - `GET http://localhost/health`
   - `GET http://localhost/ready`
3. Đảm bảo chuyến bay fixture (`flightId` / `e2eFlightId`) còn **ít nhất 2 ghế trống** và các worker (`payment-worker`, `identity-notification-service` worker, RabbitMQ) đều đang chạy ở trạng thái `healthy`.
4. **Chỉ chạy trên môi trường local/testing**, tuyệt đối **không** chạy trên dữ liệu thật/production.

---

## 3. Hướng dẫn Import vào Postman (Giao diện Desktop / Web)

### Bước 1: Import Environment
1. Mở **Postman** → bấm nút **Import** (góc trên bên trái).
2. Chọn file:
   ```text
   test-new/AERO_SOA.postman_environment.json
   ```
3. Sau khi import xong, chọn môi trường **`AERO_SOA_Environment`** ở góc trên bên phải màn hình Postman.

### Bước 2: Cấu hình biến môi trường bắt buộc
1. Bấm vào mục **Environments** (thanh bên trái) → chọn **`AERO_SOA_Environment`**.
2. Kiểm tra và điền các biến sau ở cột **Current value**:
   - `baseUrl`: `http://localhost` *(nếu bạn đổi `GATEWAY_PUBLISHED_PORT` trong `.env`, sửa lại cho khớp, ví dụ `http://localhost:8080`)*.
   - `seedPassword`: nhập **mật khẩu của tài khoản seed local** *(biến này cố ý để trống trong file commit vì lý do bảo mật)*.
   - Các biến `token`, `adminToken`, `passengerToken`, `passenger2Token`: **để trống** — các request đăng nhập đầu collection sẽ tự động lấy và lưu vào Environment.
3. Nhấn **Save** (`Ctrl + S`).

### Bước 3: Import các Collection
1. Bấm **Import** → chọn (hoặc kéo thả) các file `.postman_collection.json` cần test từ:
   - `test-new/1-isolated-service/` (6 file)
   - `test-new/2-contract/` (1 file)
   - `test-new/3-end-to-end/` (1 file)
2. Sau khi import, toàn bộ collection sẽ xuất hiện trong mục **Collections**.

---

## 4. Hướng dẫn chạy Test trên Postman

### Cách 1: Chạy tự động cả Collection bằng Collection Runner (Khuyên dùng)
1. Chuột phải vào Collection muốn chạy (ví dụ `01_Contract_Schema_Validation`) → chọn **Run collection**.
2. Kiểm tra ở góc trên bên phải đã chọn đúng Environment **`AERO_SOA_Environment`**.
3. Trong màn hình **Runner**:
   - Giữ nguyên thứ tự request (chạy **tuần tự**, không chạy song song) vì các bước sau phụ thuộc vào token, booking hoặc voucher do bước trước tạo ra.
   - Bấm **Run \<Tên Collection\>**.
4. Xem kết quả Pass/Fail từng assertion trong tab **Test Results** của từng request.

### Cách 2: Chạy thủ công từng Request
- Khi test thủ công một endpoint cần đăng nhập, hãy chạy request **Login** (Admin hoặc Passenger) ở đầu collection trước để Postman tự động ghi `adminToken` / `passengerToken` vào Environment, sau đó mới gọi các request phía sau.

### Cách 3: Chạy qua dòng lệnh (Postman CLI)
Chạy bộ Contract:
```powershell
postman collection run test-new/2-contract/01_Contract_Schema_Validation.postman_collection.json `
  -e test-new/AERO_SOA.postman_environment.json `
  --env-var seedPassword=<mat-khau-seed-local> `
  --no-report-events
```

Chạy từng bộ Isolated Service hoặc End-to-End bằng cách thay đường dẫn file collection tương ứng trong lệnh trên.

---

## 5. Lưu ý quan trọng khi kiểm thử

- **Thứ tự chạy:** Nên chạy tuần tự từng collection một (không chạy đồng thời nhiều collection) vì các test tạo/hủy booking, khóa ghế và áp dụng voucher trên cùng bộ dữ liệu seed.
- **Bộ End-to-End Saga (`3-end-to-end/`):** Sử dụng endpoint `/api/v1/payments/mock-simulate` để giả lập kết quả thanh toán. Endpoint này chỉ được bật khi `payment-service` chạy ở `APP_ENV=local` hoặc `APP_ENV=testing` (môi trường `production` không mở endpoint này).
- **Không dùng test mock để thay thế sandbox thật:** Bộ mock trong Saga chỉ dùng để kiểm chứng luồng phân tán/compensation, không thay thế kiểm thử MoMo/Stripe sandbox thật.
- **Kiểm tra cấu trúc bộ test (dành cho developer):**
  ```powershell
  node test-new/scripts/validate-postman.js
  ```
  *(Lưu ý: validator chỉ kiểm tra đủ file, schema Postman, script và biến — không thay thế việc chạy test thực tế trên stack đang hoạt động.)*
