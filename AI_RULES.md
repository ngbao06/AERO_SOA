# QUY TẮC CODE VỚI AI (AI CODING RULES) — AERO_SOA

**Áp dụng cho:** Toàn bộ hệ thống AERO_SOA (Monorepo: Frontend Web Client, Web Admin, API Gateway, 6 Backend Microservices).  
**Ngày cập nhật:** 10/09/2026  
**Mục đích:** Đảm bảo AI tuân thủ đúng ranh giới Bounded Context, chuẩn giao tiếp liên dịch vụ, mô hình dữ liệu Polyglot và không phá vỡ tính toàn vẹn của các giao dịch phân tán (Saga).

## Cách dùng

1. **Trước mỗi phiên code mới**, dán nội dung `AI_RULES.md` vào prompt đầu tiên cho AI (hoặc trỏ AI đọc file này).
2. **Khi AI hỏi** về chuẩn API/DB/lỗi, chỉ cần trả lời: _"Làm theo `Docs/APIs.md`, `Docs/Database_Design.md` và `.docs/AI_RULES.md`."_
3. **Khi có thay đổi** về quy ước, cập nhật lại file tương ứng để lần sau AI không lặp lỗi cũ.

## Liên kết tài liệu gốc (bắt buộc đọc)

- `shared/docs/SRS.md`                          — Yêu cầu nghiệp vụ & chức năng.
- `shared/docs/Database_Design.md`              — Thiết kế CSDL.
- `shared/docs/APIs.md`                         — Đặc tả API.
- `shared/docs/Folder_Structure.md`             — Cấu trúc thư mục dự án.
- `shared/docs/Saga_Transaction_Flow.md`        — Luồng hoạt động của Saga và cơ chế Bồi hoàn chi tiết

---

## 1. NGUYÊN TẮC CỐT LÕI (CORE PRINCIPLES)

1. **Tuân thủ Bounded Context (DDD):** Không gọi trực tiếp code nội bộ, thư viện hay database của service khác. Tương tác liên dịch vụ chỉ thông qua REST/gRPC (đồng bộ) hoặc RabbitMQ Events (bất đồng bộ).
2. **Không tự suy đoán nghiệp vụ (Zero Hallucination):** Mọi API, schema bảng, event payload, luật chuyển hạng thẻ, quy tắc giữ ghế/hoàn tiền phải bám sát tài liệu đặc tả trong `shared/docs/` và `shared/contracts/`. Nếu thiếu, bắt buộc phải hỏi trước khi code.
3. **Database per Service:** Tuyệt đối không viết câu lệnh truy vấn chéo database giữa các service (kể cả khi các DB nằm chung một cụm máy chủ PostgreSQL vật lý).
4. **Một nhiệm vụ = Một phạm vi:** Chỉ thao tác trong đúng thư mục service/frontend được giao. Không chỉnh sửa lan man sang các service khác trừ khi được yêu cầu đồng bộ Contracts.
5. **Code chạy được ngay (Working Code):** Code sinh ra phải đúng cú pháp theo từng ngôn ngữ tương ứng, vượt qua unit test cơ bản và không làm gãy Docker build.

---

## 2. BẢN ĐỒ TÀI LIỆU THAM CHIẾU BẮT BUỘC

| Đường dẫn tài liệu | Khi nào bắt buộc đọc |
| :--- | :--- |
| `shared/docs/SRS.md` | Hiểu rõ yêu cầu nghiệp vụ, luồng Gate Agent, quy tắc hoàn vé, phân hạng Loyalty |
| `shared/docs/Database_Design.md` | Tạo Entity, Model, Migration (PostgreSQL, MongoDB collections, Redis key conventions) |
| `shared/docs/APIs.md` | Tạo Controller, Handler, DTO request/response, REST Endpoints |
| `shared/docs/Saga_Transaction_Flow.md` | Viết code điều phối giao dịch phân tán, Compensating Actions (nhả ghế, refund) |
| `shared/docs/Folder_Structure.md` | Cấu trúc thư mục toàn bộ dự án |
| `infrastructure/docker-compose.yml` | Cấu hình biến môi trường, cổng (ports), kết nối hạ tầng DB & Broker |

> **Quy tắc vàng:** Khi có sự mâu thuẫn giữa code cũ và tài liệu đặc tả, **tài liệu trong `shared/` luôn là chân lý**.

---

## 3. TECH STACK & PHÂN BỔ CÔNG NGHỆ THEO BOUNDED CONTEXT

| Module / Service | Ngôn ngữ / Framework | Cơ sở dữ liệu & Vai trò lưu trữ |
| :--- | :--- | :--- |
| **API Gateway** | Nginx / Reverse Proxy | Định tuyến tập trung, kiểm tra chữ ký JWT ban đầu |
| **Flight Catalog Service** | Go (Golang) | **PostgreSQL** (`flight_db`) + **Redis** (Cache tìm kiếm chuyến bay TTL 60–120s) |
| **Booking & Seat Service** | Java (Spring Boot) | **PostgreSQL** (`booking_db`) + **Redis** (Distributed Lock Redlock giữ ghế 5 phút) + **MongoDB** (Saga state) |
| **Payment Service** | PHP (Laravel API) | **PostgreSQL** (`payment_db`) + **Redis** (Idempotency key chống thanh toán trùng TTL 24h) |
| **Loyalty & Voucher Service** | C# (ASP.NET Core) | **PostgreSQL** (`loyalty_db`) + **MongoDB** (Lịch sử biến động dặm bay immutable audit) |
| **Identity & Notification** | Node.js (Express) | **PostgreSQL** (`identity_db`) + **MongoDB** (Notification logs) + **Redis** (Token blacklist, Refresh token) |
| **Analytics & Reporting** | Python (FastAPI) | **MongoDB** (`reporting_db` — Read Models, Snapshot denormalized) |
| **Frontend Web Client** | React / Vite | Web đặt vé khách hàng (Responsive) |
| **Frontend Web Admin** | React / Vite | Cổng điều hành nội bộ & Dashboard Gate Agent |

---

## 4. QUY TẮC KIẾN TRÚC THEO TỪNG SERVICE

### 4.1. Phân tầng nội bộ (Layered + Repository Pattern)

Mọi service phải tuân thủ dòng chảy dữ liệu một chiều:  
`HTTP/gRPC/Consumer` $\rightarrow$ `Service (Business Logic)` $\rightarrow$ `Repository (Data Access)` $\rightarrow$ `Database/Broker`.

- **Controller / Handler:** Chỉ validate DTO đầu vào, kiểm tra quyền, gọi Service và format response. Không viết business logic tại đây.
- **Service Layer:** Nơi duy nhất xử lý quy tắc nghiệp vụ, tính toán tiền/dặm bay, điều phối transaction.
- **Repository Layer:** Chỉ tương tác với ORM, raw query, Redis hoặc Mongo driver.

### 4.2. Triển khai CQRS (Command Query Responsibility Segregation)

- Áp dụng rõ nét tại `booking-seat-service` và `analytics-reporting-service`.
- Tách biệt rõ file thực thi: **Command** (thay đổi trạng thái, ghi dữ liệu, bắn event) và **Query** (chỉ đọc, tối ưu cache, không gây side-effect).

### 4.3. Quản lý Giao dịch Phân tán (Saga Pattern)

- **Saga Orchestrator:** Nằm tại `booking-seat-service` (`BookingSagaOrchestrator`).
- Mọi action tham gia chuỗi Saga ở các service con (`payment`, `loyalty`, `seat`) **bắt buộc phải có Compensating Action tương ứng**:
  - `LockSeatAction` $\leftrightarrow$ `Compensate: ReleaseSeatLock` (Nhả khóa Redis / cập nhật vé).
  - `ProcessPaymentAction` $\leftrightarrow$ `Compensate: RefundPaymentAction` (Gọi hoàn tiền cổng VNPAY/MoMo).
  - `ApplyVoucherAction` $\leftrightarrow$ `Compensate: RestoreVoucherAction` (Mở lại voucher chưa dùng).
- Khi có lỗi ở bất kỳ bước nào, Orchestrator phải kích hoạt chuỗi bồi hoàn ngược lại.

---

## 5. BẢO MẬT, XÁC THỰC & PHÂN QUYỀN

1. **Cơ chế Token:**
   - **Access Token:** Ký bằng thuật toán chuẩn (RS256 hoặc HS256), thời gian sống ngắn (15 phút), chứa claims tối thiểu: `userId`, `roles`, `email`, `exp`.
   - **Refresh Token:** Thời gian sống dài (7 ngày), lưu trữ an toàn trong Redis hoặc HttpOnly Cookie.
2. **Ủy quyền (Authorization):**
   - Không bao giờ tin tưởng `userId` hay `role` gửi từ client qua Request Body. Luôn trích xuất từ JWT Claims sau khi giải mã.
   - Các API quản trị danh mục (Airports, Planes, Flights) và duyệt quy tắc thăng hạng **bắt buộc kiểm tra role `ADMIN`**.
   - API nâng hạng ghế tại cổng (`/tickets/upgrade`) **bắt buộc kiểm tra role `GATE_AGENT` hoặc `ADMIN`**.
3. **Bảo mật thanh toán:**
   - **Fixed Price Rule:** Số tiền thanh toán phải lấy từ Database/Booking snapshot, tuyệt đối không nhận số tiền từ client gửi lên.
   - **Idempotency:** Mọi API thanh toán phải yêu cầu `Idempotency-Key` (lưu tại Redis) để chống trừ tiền nhiều lần khi mạng lag.

---

## 6. QUY TẮC PERSISTENCE & ĐỒNG THỜI (CONCURRENCY)

1. **Chống Overbooking ghế máy bay:**
   - Khóa ghế bắt buộc dùng **Redis Distributed Lock (Redlock)** với key pattern: `lock:seat:{flight_id}:{seat_number}`.
   - TTL khóa giữ chỗ: **Chính xác 5 phút (300 giây)**.
   - Nhả khóa phải dùng **Lua Script** để đảm bảo chỉ client sở hữu khóa mới có quyền giải phóng.
2. **Quy tắc chuyến bay cất cánh:**
   - Khi trạng thái chuyến bay chuyển sang `DEPARTED`, service phải tự động phát event để khóa toàn bộ các ghế/vé còn trống chưa bán.
3. **Audit Log & Lịch sử dặm bay:**
   - Lưu vào MongoDB dưới dạng **Append-only (Immutable)**. Tuyệt đối không chạy lệnh `UPDATE` hoặc `DELETE` trên bảng lịch sử biến động điểm thưởng.

---

## 7. CHUẨN GIAO TIẾP VÀ API SPECIFICATION

### 7.1. Chuẩn REST Response Envelope

Tất cả các service (bất kể viết bằng Go, Java, PHP, C# hay Node.js) khi trả về dữ liệu cho client/Gateway đều phải đóng gói theo định dạng chuẩn:

```json
// Thành công (HTTP 200, 201)
{
  "success": true,
  "message": "Booking created successfully",
  "data": { ... },
  "error": null,
  "timestamp": "2026-09-10T08:30:00Z",
  "requestId": "32132example23131"
}

// Thất bại (HTTP 400, 401, 403, 404, 409, 500)
{
  "success": false,
  "message": "Seat already locked by another passenger",
  "data": null,
  "error": {
    "code": "SEAT_ALREADY_LOCKED",
    "details": [
      { "field": "seatNumber", "issue": "Seat 12A is temporarily unavailable" }
    ]
  },
  "timestamp": "2026-09-10T08:30:00Z",
  "requestId": "32132example23131"
}
