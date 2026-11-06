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

## 3. Bảng điều khiển & URL kiểm tra Demo (Swagger Docs đầy đủ)

### 3.1. Giao diện Người dùng & Hệ thống
| Thành phần | Địa chỉ (URL) | Tài khoản / Ghi chú |
| :--- | :--- | :--- |
| **Web Client** | [http://localhost:3000](http://localhost:3000) *(Docker)* / [:5173](http://localhost:5173) | Tìm kiếm chuyến bay, bộ lọc, sơ đồ chọn ghế, đặt chỗ |
| **Web Admin** | [http://localhost:3001](http://localhost:3001) *(Docker)* / [:5174](http://localhost:5174) | Quản lý chuyến bay, máy bay, voucher, báo cáo doanh thu |
| **Mailpit (Web Mail)** | [http://localhost:8025](http://localhost:8025) | Hộp thư ảo xem email vé điện tử HTML kèm QR code |
| **RabbitMQ Dashboard** | [http://localhost:15672](http://localhost:15672) | Quản trị hàng đợi (`aero_admin` / `rabbit_dev_secret_123`) |

### 3.2. Full Interactive Swagger Docs (FastAPI Microservices)
Toàn bộ tài liệu Swagger UI của từng dịch vụ và Gateway đều mở trực tiếp trên Docker:

| Microservice | Cổng (Port) | Đường dẫn Swagger Docs trực tiếp | Nghiệp vụ chính |
| :--- | :--- | :--- | :--- |
| **API Gateway Hub** | `8080` | [http://localhost:8080/](http://localhost:8080/) & [/docs](http://localhost:8080/docs) | Cổng trung tâm điều hướng, kiểm tra sức khỏe hệ thống |
| **Flight Catalog** | `8081` | [http://localhost:8081/docs](http://localhost:8081/docs) | Chuyến bay, Sân bay, Hãng hàng không, Sơ đồ tàu bay |
| **Booking & Seat** | `8082` | [http://localhost:8082/docs](http://localhost:8082/docs) | Đặt chỗ, Giữ ghế Redis, Sinh PNR, Quản lý Vé & Gate |
| **Payment Service** | `8083` | [http://localhost:8083/docs](http://localhost:8083/docs) | Thanh toán, Idempotency key, Webhook & Callback |
| **Loyalty & Voucher**| `8084` | [http://localhost:8084/docs](http://localhost:8084/docs) | Voucher giảm giá, Điểm thưởng, Cấp thẻ thành viên |
| **Identity & Notification** | `8085` | [http://localhost:8085/docs](http://localhost:8085/docs) | Auth JWT RS256, Quản lý tài khoản, Email E-ticket |
| **Analytics & Reporting** | `8086` | [http://localhost:8086/docs](http://localhost:8086/docs) | Báo cáo doanh thu, Tỷ lệ lấp đầy ghế (MongoDB) |

---

## 4. Tài khoản mẫu nạp sẵn (Seed Data)

Mật khẩu mặc định cho toàn bộ tài khoản: `AdminSecret!123`

- **Super Admin**: `admin@aero.test` (Đăng nhập vào Web Admin để quản lý danh mục, giá vé, cấu hình máy bay).
- **Gate Agent**: `gateagent@aero.test` (Soát vé tại cửa khởi hành).
- **Hành khách VIP**: `passenger1@aero.test` (Đăng nhập vào Web Client để đặt vé và áp dụng voucher).
- **Hành khách thường**: `passenger2@aero.test`, `passenger3@aero.test`.
