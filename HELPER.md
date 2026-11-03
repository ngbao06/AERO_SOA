Dưới đây là hướng dẫn chi tiết từng bước để bạn tự chạy toàn bộ hệ thống AERO_SOA (FastAPI + React Frontend + Hạ tầng DB/Broker cô lập) phục vụ demo Sprint 3 trên máy của bạn.

---

### 1. Chuẩn bị trước khi chạy

1. **Mở Docker Desktop**: Đảm bảo icon Docker ở góc màn hình báo *Engine running*.
2. **Mở PowerShell** tại thư mục gốc dự án `d:\Study\KTHDV`.

---

### 2. Quy trình 5 bước thực hiện

#### **Bước 1: Khởi động hạ tầng Docker (Chỉ chạy DB & Broker)**

Lệnh này sẽ khởi chạy 5 containers cô lập mang tiền tố `aero-fastapi-*` (không trùng với bản 5 ngôn ngữ):

```powershell
.\scripts\start_infra.ps1
```

> Hoặc gõ lệnh trực tiếp:
>
> ```powershell
> docker compose -f infrastructure/docker-compose.yml up -d
> ```

*Chờ khoảng 5–10 giây để PostgreSQL và MongoDB khởi động xong hoàn toàn.*

---

#### **Bước 2: Tạo cặp khóa bảo mật RS256 JWT (Nếu chưa có)**

Hệ thống sử dụng chữ ký bất đối xứng RS256 để xác thực giữa Gateway và các Services:

```powershell
.\scripts\generate_keys.ps1
```

*(Khóa sẽ được lưu tự động vào thư mục [`.keys/`](file:///d:/Study/KTHDV/.keys))*

---

#### **Bước 3: Nạp dữ liệu mẫu (Seed Data)**

Nạp danh mục sân bay, chuyến bay, 20 tài khoản mẫu, voucher, cấu hình ghế và biểu đồ thống kê:

```powershell
.\scripts\seed_data.ps1
```

---

#### **Bước 4: Khởi chạy 7 FastAPI Microservices**

Chạy script tự động mở 7 tiến trình Uvicorn ở chế độ nền:

```powershell
.\scripts\run_all.ps1
```

> *(Nếu bạn muốn tự chạy từng service riêng biệt trong các tab PowerShell khác nhau để dễ soi log):*
>
> ```powershell
> # Tab 1 - API Gateway (Cổng 8080)
> .\.venv\Scripts\uvicorn src.gateway.api_gateway.app.main:app --port 8080 --reload
>
> # Tab 2 - Flight Catalog (Cổng 8081)
> .\.venv\Scripts\uvicorn src.backend.flight_catalog.app.main:app --port 8081 --reload
>
> # Tab 3 - Booking & Seat (Cổng 8082)
> .\.venv\Scripts\uvicorn src.backend.booking_seat.app.main:app --port 8082 --reload
>
> # Tab 4 - Payment Service (Cổng 8083)
> .\.venv\Scripts\uvicorn src.backend.payment.app.main:app --port 8083 --reload
>
> # Tab 5 - Loyalty & Voucher (Cổng 8084)
> .\.venv\Scripts\uvicorn src.backend.loyalty_voucher.app.main:app --port 8084 --reload
>
> # Tab 6 - Identity & Notification (Cổng 8085)
> .\.venv\Scripts\uvicorn src.backend.identity_notification.app.main:app --port 8085 --reload
>
> # Tab 7 - Analytics & Reporting (Cổng 8086)
> .\.venv\Scripts\uvicorn src.backend.analytics_reporting.app.main:app --port 8086 --reload
> ```

---

#### **Bước 5: Khởi chạy 2 giao diện Frontend**

Mở thêm 2 tab PowerShell mới để chạy Client và Admin:

- **Web Client (Giao diện khách đặt vé)**:

  ```powershell
  cd src/frontend/web-client
  npm run dev
  ```

  *(Truy cập tại: **http://localhost:3000**)*
- **Web Admin (Giao diện quản trị CRUD chuyến bay, vé, doanh thu)**:

  ```powershell
  cd src/frontend/web-admin
  npm run dev
  ```

  *(Truy cập tại: **http://localhost:3001**)*

---

### 3. Bảng điều khiển & URL kiểm tra Demo

| Thành phần                 | Địa chỉ (URL)           | Tài khoản / Ghi chú                                     |
| :--------------------------- | :------------------------- | :--------------------------------------------------------- |
| **Web Client**         | http://localhost:3000      | Tìm kiếm, xem chuyến bay, chọn ghế, đặt chỗ        |
| **Web Admin**          | http://localhost:3001      | Thêm / Sửa / Xóa chuyến bay, quản lý voucher         |
| **API Gateway Docs**   | http://localhost:8080/docs | Swagger UI tương tác trực tiếp hơn 100 API endpoints |
| **Mailpit (Web Mail)** | http://localhost:8025      | Hộp thư ảo xem email OTP / vé xác nhận gửi đi      |
| **RabbitMQ Dashboard** | http://localhost:15672     | Quản trị hàng đợi (`guest` / `guest`)             |

---

### 4. Tài khoản mẫu nạp sẵn (Seed Data)

Mật khẩu mặc định cho toàn bộ tài khoản seed: `AdminSecret!123`

- **Super Admin**: `admin@aero.test` (Đăng nhập vào Web Admin để quản lý chuyến bay, giá vé, cấu hình ghế).
- **Gate Agent**: `gateagent@aero.test` (Soát vé tại cửa khởi hành).
- **Hành khách VIP**: `passenger1@aero.test` (Đăng nhập vào Web Client để đặt vé và dùng điểm tích lũy).

---

### 5. Dừng hệ thống khi demo xong

Khi kết thúc buổi demo, bạn chỉ cần chạy:

```powershell
# 1. Dừng toàn bộ 7 tiến trình FastAPI
.\scripts\stop_all.ps1

# 2. Tắt các container Docker
docker compose -f infrastructure/docker-compose.yml down
```
