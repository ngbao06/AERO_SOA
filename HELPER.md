# AERO_SOA — Hướng Dẫn Khởi Chạy & Demo Toàn Hệ Thống

Tài liệu hướng dẫn khởi chạy hệ thống **AERO_SOA** (FastAPI Microservices + React Frontends + Hạ tầng CSDL Polyglot cô lập).

Dự án hỗ trợ **2 phương án chạy** tùy theo nhu cầu:
1. **Phương án 1 (Khuyên dùng khi Demo hoặc chạy trên máy khác)**: Toàn bộ hệ thống chạy trọn gói bằng Docker (**1 lệnh duy nhất**).
2. **Phương án 2 (Dành cho lập trình viên phát triển cục bộ)**: Chạy hạ tầng bằng Docker, chạy code Python và Frontend trên máy host để có Hot-Reload.

---

## PHƯƠNG ÁN 1: Chạy trọn gói Full-Stack bằng Docker (1 lệnh duy nhất)

> **Phù hợp nhất khi**: Chuyển sang máy khác, nộp bài, hoặc demo nhanh. Không cần cài đặt Node.js hay môi trường Python thủ công.

### 1. Khởi chạy
Mở PowerShell tại thư mục gốc dự án `d:\Study\KTHDV` và chạy:

```powershell
docker compose up -d --build
```

- Docker sẽ tự tải image, build production frontend (Nginx proxy), build backend FastAPI, khởi chạy 5 CSDL/Broker và nạp sẵn toàn bộ dữ liệu mẫu (Seed data chuẩn Short-ID).
- Đủ **14 containers** hoạt động độc lập và cô lập hoàn toàn (`aero-fastapi-*`).

### (Tùy chọn) Chạy service của mình bằng Python để xem `/docs`

Ở phương án này chỉ Gateway `:8080` được mở ra ngoài; các service backend chạy trong mạng Docker nên `http://127.0.0.1:808x/docs` sẽ báo `ERR_CONNECTION_REFUSED`. **Ai phụ trách service nào thì tự chạy thêm service đó bằng Python** trên máy (cần `.venv` từ `.\scripts\setup_venv.ps1`). Hạ tầng (Postgres, Mongo, Redis, RabbitMQ, Mailpit) của Docker đã mở `127.0.0.1` nên service chạy bằng Python kết nối được luôn.

Mở PowerShell tại thư mục gốc dự án và chạy lệnh của service mình:

| Service | Lệnh | Docs |
| :--- | :--- | :--- |
| Flight Catalog | `.\.venv\Scripts\python.exe -m uvicorn src.backend.flight_catalog.app.main:app --host 127.0.0.1 --port 8081 --reload` | http://127.0.0.1:8081/docs |
| Booking & Seat | `.\.venv\Scripts\python.exe -m uvicorn src.backend.booking_seat.app.main:app --host 127.0.0.1 --port 8082 --reload` | http://127.0.0.1:8082/docs |
| Payment | `.\.venv\Scripts\python.exe -m uvicorn src.backend.payment.app.main:app --host 127.0.0.1 --port 8083 --reload` | http://127.0.0.1:8083/docs |
| Loyalty & Voucher | `.\.venv\Scripts\python.exe -m uvicorn src.backend.loyalty_voucher.app.main:app --host 127.0.0.1 --port 8084 --reload` | http://127.0.0.1:8084/docs |
| Identity & Notification | `.\.venv\Scripts\python.exe -m uvicorn src.backend.identity_notification.app.main:app --host 127.0.0.1 --port 8085 --reload` | http://127.0.0.1:8085/docs |
| Analytics & Reporting | `.\.venv\Scripts\python.exe -m uvicorn src.backend.analytics_reporting.app.main:app --host 127.0.0.1 --port 8086 --reload` | http://127.0.0.1:8086/docs |

Tắt: nhấn `Ctrl + C` trong terminal đó.

> ⚠️ Đây là bản chạy riêng trên máy, Gateway `:8080` và Frontend vẫn gọi bản trong Docker. Gọi thẳng vào service là bỏ qua Gateway (không xác thực JWT), chỉ dùng để xem docs/debug.

### 2. Dừng hệ thống khi demo xong:
```powershell
docker compose down
```

---

## PHƯƠNG ÁN 2: Chạy chế độ Lập trình viên (Local Dev với Hot-Reload)

> **Phù hợp nhất khi**: Bạn đang trực tiếp code tính năng, cần Uvicorn và Vite tự động reload khi sửa code trên máy Windows.

### Quy trình 5 bước thực hiện:

#### **Bước 1: Khởi động hạ tầng Docker (Chỉ chạy DB & Broker)**
```powershell
.\scripts\start_infra.ps1
```
*(Khởi chạy 5 container hạ tầng: PostgreSQL, MongoDB, Redis, RabbitMQ, Mailpit).*

#### **Bước 2: Tạo cặp khóa bảo mật RS256 JWT (Nếu chưa có)**
```powershell
.\scripts\generate_keys.ps1
```
*(Khóa được lưu tự động tại thư mục `.keys/`).*

#### **Bước 3: Nạp dữ liệu mẫu (Seed Data Short-ID)**
```powershell
.\scripts\seed_data.ps1
```
*(Nạp sân bay, hãng bay, máy bay, chuyến bay, người dùng, voucher, ghế và số liệu analytics chuẩn Short-ID).*

#### **Bước 4: Khởi chạy 7 FastAPI Microservices**
```powershell
.\scripts\run_all.ps1
```
*(Chạy tự động 7 microservices ở chế độ nền. Hoặc chạy từng service riêng biệt trong các tab terminal).*

#### **Bước 5: Khởi chạy 2 giao diện Frontend**
Mở 2 tab terminal mới:
- **Web Client (Giao diện khách đặt vé)**:
  ```powershell
  cd src/frontend/web-client
  npm run dev
  ```
- **Web Admin (Giao diện quản trị)**:
  ```powershell
  cd src/frontend/web-admin
  npm run dev
  ```

#### **Dừng hệ thống Local:**
```powershell
.\scripts\stop_all.ps1
docker compose -f infrastructure/docker-compose.yml down
```

---

## 3. Bảng điều khiển & URL kiểm tra Demo

| Thành phần | Địa chỉ (URL) | Tài khoản / Ghi chú |
| :--- | :--- | :--- |
| **Web Client** | [http://localhost:3000](http://localhost:3000) *(Docker hoặc dev)* | Tìm kiếm chuyến bay, bộ lọc, sơ đồ chọn ghế, đặt chỗ |
| **Web Admin** | [http://localhost:3001](http://localhost:3001) *(Docker hoặc dev)* | Quản lý chuyến bay, máy bay, voucher, báo cáo doanh thu |
| **API Gateway Docs** | [http://localhost:8080/docs](http://localhost:8080/docs) | Swagger UI tương tác trực tiếp hơn 100 API endpoints |
| **Mailpit (Web Mail)** | [http://localhost:8025](http://localhost:8025) | Hộp thư ảo xem email vé điện tử HTML kèm QR code |
| **RabbitMQ Dashboard** | [http://localhost:15672](http://localhost:15672) | Quản trị hàng đợi (`aero_admin` / `rabbit_dev_secret_123`) |

---

## 4. Tài khoản mẫu nạp sẵn (Seed Data)

Mật khẩu mặc định cho toàn bộ tài khoản: `AdminSecret!123`

- **Super Admin**: `admin@aero.test` (Đăng nhập vào Web Admin để quản lý danh mục, giá vé, cấu hình máy bay).
- **Gate Agent**: `gateagent@aero.test` (Soát vé tại cửa khởi hành).
- **Hành khách VIP**: `passenger1@aero.test` (Đăng nhập vào Web Client để đặt vé và áp dụng voucher).
- **Hành khách thường**: `passenger2@aero.test`, `passenger3@aero.test`.
