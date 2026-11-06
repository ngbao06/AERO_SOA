# Kế Hoạch Sửa Đổi Toàn Diện: Bảo Mật, Toàn Vẹn Dữ Liệu & Khắc Phục Lỗ Hổng Hệ Thống AERO_SOA

## 1. Kết Luận Kiểm Tra Audit (Verification Verdict)

> [!IMPORTANT]
> **Toàn bộ nhận định trong audit là 100% CHÍNH XÁC.**
> Sau khi rà soát từng dòng mã nguồn, các lỗ hổng nghiêm trọng đã được kiểm chứng tồn tại trên codebase:
> 1. **Lộ PII (CCCD/Hộ chiếu)** qua `GET /tickets/pnr/{pnr}` và `GET /tickets/{id}` không kiểm tra quyền sở hữu (IDOR).
> 2. **Xác thực vé giả mạo**: `verify_ticket` chỉ check PNR tồn tại, bỏ qua `qrCode`, `flightId` và trạng thái vé.
> 3. **Lỗi sập DB khi đặt nhiều hành khách**: `uq_tickets_pnr_active` trên bảng `tickets(pnr_code)` là UNIQUE, nhưng `create_booking` cấp cùng 1 `pnr` cho tất cả hành khách.
> 4. **Split-brain Payment**: `mock_checkout` commit `COMPLETED` trước rồi nuốt exception khi gọi Booking Service; `create_payment` không kiểm tra booking đã hết hạn hay chưa.
> 5. **Hủy booking bừa bãi**: `cancel_booking` void vé và nhả ghế của đơn đã `CONFIRMED` mà không qua quy trình hoàn tiền (Refund/Saga).
> 6. **JWT lỏng lẻo**: `decode_token` tắt `verify_aud` và bỏ qua `iss`.
> 7. **Frontend bịa dữ liệu giả**: `BookingResultPage` và `BoardingPassTicket` tự bịa mã PNR, Gate, chuyến bay khi thiếu state thay vì chặn/báo lỗi.
> 8. **Phân trang tốn RAM**: Dùng `scalars().all()` nạp toàn bộ bảng vào bộ nhớ Python rồi slice.

---

## 2. Các Quyết Định Cần Người Dùng Chốt (User Review Required)

> [!WARNING]
> ### Vấn đề Kiến trúc PNR & Vé (Decision Required)
> - **Thực tế Hàng không**: 1 Đơn đặt chỗ (Booking) có **1 mã PNR chung** cho cả đoàn khách (Family/Group PNR). Trong Booking đó, mỗi hành khách sở hữu **1 mã vé điện tử riêng biệt (E-Ticket Number, vd: `738-xxxxxxxx`)**.
> - **Hiện trạng DB (`02_booking_db.sql`)**: Cột `pnr_code` lại nằm trên bảng `tickets` và có ràng buộc `UNIQUE INDEX uq_tickets_pnr_active ON tickets (pnr_code)`. Điều này khiến việc đặt vé từ 2 hành khách trở lên bị văng lỗi `UniqueViolation`.
> - **Phương án đề xuất (Khuyến nghị)**:
>   - Đưa `pnr_code VARCHAR(10) UNIQUE` sang bảng `bookings` (hoặc bỏ ràng buộc `UNIQUE` trên `tickets.pnr_code` và thêm `ticket_number VARCHAR(20) UNIQUE` cho từng vé).
>   - Trong bảng `tickets`: Giữ `pnr_code` làm khóa ngoại mềm/denormalized (không đặt UNIQUE trên từng ticket).

---

## 3. Kế Hoạch Thực Hiện Chi Tiết (Proposed Changes)

```mermaid
flowchart TD
    subgraph Phase 1: Security & IDOR
        A[Bảo vệ /tickets API] --> B[Mã hóa PII Fernet]
        B --> C[Siết chặt JWT iss & aud]
    end

    subgraph Phase 2: Transaction & Data Integrity
        D[Sửa PNR & Multi-Passenger DB Crash] --> E[Sửa Split-Brain Payment Outbox/Verify]
        E --> F[Chuẩn hóa State Transition Cancel/Refund]
    end

    subgraph Phase 3: Gate & Validation Logic
        G[Canonical QR & Gate Verification] --> H[Sửa lỗi 500 GET /tickets]
        H --> I[Chuyển Pagination sang COUNT + LIMIT/OFFSET]
    end

    subgraph Phase 4: Frontend Truthfulness
        J[Loại bỏ Mock Fallback trên Boarding Pass] --> K[Chỉ render dữ liệu thật từ API hoặc Redirect/Error]
    end

    Phase 1 --> Phase 2 --> Phase 3 --> Phase 4
```

---

### Phase 1: Khắc Phục Lỗ Hổng Bảo Mật & Lộ PII (Security & Privacy)

#### 1. Siết chặt phân quyền trên `src/backend/booking_seat/app/api/v1/tickets.py`
- `GET /tickets`: Chỉ cho phép `ADMIN` hoặc `GATE_AGENT`. Khách hàng thông thường chỉ được xem vé của chính mình thông qua `GET /bookings/{id}` hoặc `GET /bookings/me`.
- `GET /tickets/{ticketId}`: Kiểm tra `client_role == 'ADMIN'` hoặc vé thuộc sở hữu của `client_user_id`. Khách khác gọi ➔ `403 FORBIDDEN`.
- `GET /tickets/pnr/{pnrCode}`: Chỉ cấp quyền cho `GATE_AGENT` hoặc `ADMIN` tra cứu tại quầy; hoặc nếu là Passenger thì PNR đó phải thuộc booking của chính họ.
- `POST /tickets/verify`, `POST /tickets/{id}/upgrade`, `POST /tickets/{id}/use`: Bắt buộc role `GATE_AGENT` hoặc `ADMIN`. Chặn đứng việc hành khách tự gọi API để upgrade ghế hoặc check-in.

#### 2. Mã hóa dữ liệu CCCD/Hộ chiếu (PII Encryption)
- Sử dụng Fernet key tại service boundary trong `BookingService`:
  - Khi lưu `passenger_identity_document`: gọi `encrypt_document(doc)`.
  - Khi xuất dữ liệu ra response cho hành khách sở hữu: mask dữ liệu (ví dụ: `0792******34`) hoặc giải mã an toàn cho Admin. Không bao giờ để lộ CCCD đầy đủ cho người lạ.

#### 3. Siết chặt JWT Decoding (`src/backend/identity_notification/app/core/security.py`)
- Bật kiểm tra bắt buộc:
  - `issuer="aero-identity-service"`
  - `audience="aero-microservices"`
  - Kiểm tra `type == 'access'` cho các API gọi nghiệp vụ, chặn việc dùng refresh token để gọi API.

---

### Phase 2: Sửa Toàn Vẹn Dữ Liệu & Tránh Split-Brain (Data Integrity)

#### 1. Khắc phục lỗi Crash khi Đặt Nhiều Hành Khách (Multi-Passenger Booking)
- Sửa file migration/DDL Postgres: Bỏ chỉ mục `UNIQUE` đơn lẻ trên `tickets(pnr_code)`.
- Chuyển `pnr_code` thành định danh của Booking, các vé trong cùng Booking dùng chung PNR và có `ticket_number` riêng (`TKT-0001-01`, `TKT-0001-02` hoặc mã vé IATA 13 số).

#### 2. Ngăn chặn Split-Brain trong Payment Service (`payment_service.py`)
- **Kiểm tra trạng thái Booking trước khi tạo payment**:
  ```python
  status = booking.get("status")
  if status != "PENDING_PAYMENT":
      raise AppException(code=ErrorCode.CONFLICT, message=f"Booking is in state {status}, cannot create payment.", status_code=409)
  ```
- **Xử lý đồng bộ hóa Mock Checkout an toàn**:
  - Không commit `COMPLETED` độc lập rồi nuốt lỗi Booking.
  - Phải gọi `notify_payment_status` đồng bộ trong cùng khối xử lý hoặc sử dụng hàng đợi Outbox/Retry. Nếu Booking báo lỗi (ví dụ booking đã bị hủy), Payment phải đánh dấu `FAILED` hoặc hoàn tiền tức thì, không để trạng thái Payment `COMPLETED` đối nghịch với Booking `CANCELLED`.

#### 3. Chuẩn hóa Hủy Đơn (Cancel Booking State Machine)
- Trong `booking_service.py`:
  - Nếu `booking.status == "CONFIRMED"`: Không cho phép chuyển thẳng `CANCELLED` mà phải từ chối hoặc chuyển hướng sang quy trình yêu cầu Hoàn tiền (`REFUND_REQUESTED` / Saga bồi hoàn).
  - Nếu `booking.status in ("EXPIRED", "CANCELLED")`: Báo lỗi không thể hủy lại.
  - Xử lý lỗi `restore_voucher` có logging và ghi nhận Outbox nếu Loyalty Service tạm thời không phản hồi.

---

### Phase 3: Hoàn Thiện Nghiệp Vụ Gate & Vé Máy Bay

#### 1. Logic Xác Thực Vé Chuẩn Hàng Không (`verify_ticket`)
- Trong `ticket_service.py`:
  - Kiểm tra khớp đồng thời: `ticket.pnr_code == req.pnr_code`, `ticket.qr_code == req.qr_code`, `booking.flight_id == req.flight_id`.
  - Kiểm tra trạng thái vé: Chỉ chấp nhận vé có trạng thái `ISSUED`. Vé `VOIDED`, `USED`, `LOCKED` ➔ `valid: false` cùng lý do cụ thể.
  - Kiểm tra thời gian: Chỉ cho phép xác thực trước giờ bay trong khung giờ mở cửa Gate (ví dụ: trong vòng 3 tiếng trước giờ khởi hành).

#### 2. Sửa lỗi 500 trên `GET /tickets` & Thay thế Pagination in-memory
- Trích xuất `flight_id` chuẩn xác từ quan hệ `booking.flight_id` (không để `flightId=""`).
- Thay thế toàn bộ đoạn code:
  ```python
  # CŨ: Nạp sạch DB vào RAM
  all_results = list(result.scalars().all())
  return all_results[start : start + page_size], len(all_results)
  ```
  bằng truy vấn chuẩn SQL:
  ```python
  # MỚI: COUNT(*) riêng biệt + LIMIT/OFFSET
  total = await self.session.scalar(select(func.count()).select_from(base_stmt.subquery()))
  items = await self.session.scalars(base_stmt.limit(page_size).offset((page - 1) * page_size))
  ```

---

### Phase 4: Loại Bỏ Dữ Liệu Bịa Đặt trên Giao Diện (Frontend Truthfulness)

#### 1. Sửa `BookingResultPage.jsx`
- Xóa bỏ toàn bộ fallback giả lập (`pnr || 'AERO88F9'`, `flight || { flightNumber: 'VN-210', ... }`).
- Nếu truy cập trực tiếp hoặc thiếu dữ liệu đơn đặt chỗ: Hiển thị giao diện "Không tìm thấy thông tin đơn đặt chỗ" cùng nút "Quay lại danh sách đơn của tôi (`/mybooking`)" thay vì dựng ra 1 vé ảo.

#### 2. Sửa `BoardingPassTicket.jsx`
- Chỉ hiển thị số ghế thực, cửa Gate thực từ API.
- Nếu chuyến bay chưa phân Gate: Hiển thị `GATE: TBA` (To be announced) thay vì fix cứng `08`.
- Mã QR và Barcode: Mã hóa chính xác chuỗi `canonical` của vé từ server trả về, không sinh mã giả.

---

## 4. Kế Hoạch Kiểm Thử (Verification Plan)

### Automated Tests
1. **Kiểm tra Phân quyền (IDOR)**:
   - Viết test xác nhận Passenger A không thể đọc vé / PII của Passenger B qua `GET /tickets/pnr/...` và `GET /tickets/{id}`.
2. **Kiểm tra Gate Verification**:
   - Gửi QR code giả / Flight ID giả ➔ API phải trả `valid: false` kèm mã lỗi rõ ràng.
3. **Kiểm tra Đặt chỗ nhiều hành khách**:
   - Đặt đơn hàng gồm 3 hành khách ➔ Đảm bảo lưu thành công vào PostgreSQL mà không vướng `UniqueViolation`.
4. **Kiểm tra Chống Split-Brain Thanh toán**:
   - Tạo payment cho booking đã hết hạn ➔ API từ chối với lỗi 409 Conflict.

### Manual Verification
- Dùng tài khoản Passenger mở URL kết quả đặt vé khi không có state ➔ Phải chuyển hướng an toàn, không sinh vé giả.
- Dùng tài khoản Admin vào `/admin/bookings` in vé thực tế từ dữ liệu DB.
