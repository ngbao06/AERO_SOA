# AERO_SOA — Trạng thái khắc phục

Ngày kiểm tra lại: **2026-11-19**

## Kết quả

| ID | Trạng thái | Kết quả hiện tại |
| --- | --- | --- |
| R1 | Đã khắc phục | Runtime, contracts, seed, UI, tài liệu hiện hành và Postman generator chỉ còn `PASSENGER`/`ADMIN`. Migration vẫn giữ chuỗi role cũ để chuyển dữ liệu legacy sang `PASSENGER`; `to_fix.txt` và `FIX_PLAN.md` được giữ như hồ sơ lịch sử. |
| R2 | Đã khắc phục | Flight Catalog gọi `/internal/v1/flights/{flightId}/confirmed-bookings` bằng service credential. Ba Booking internal endpoints đã được khai báo trong OpenAPI và `APIs.md`. |
| R3 | Đã khắc phục | Nâng hạng có phụ phí luôn xác minh Payment authoritative; `reason` không còn có thể bỏ qua kiểm tra. Kiểm tra đúng booking, owner, status, VND, số tiền chính xác và chống replay. |
| R4 | Đã khắc phục | Outbox dùng claim token, owner, trạng thái `PROCESSING`, lease và CAS; có reclaim khi worker chết. |
| R5 | Đã khắc phục | Notification tra recipient qua Booking internal API. Lỗi mạng/5xx được ném lên để retry; không còn ACK im lặng khi dependency tạm lỗi. Recipient không tồn tại được đưa vào DLQ thay vì mất sự kiện. |
| R6 | Đã khắc phục | MoMo IPN không dùng fallback localhost ở cấu hình external; cấu hình production fail-fast. |
| R7 | Đã khắc phục | Event hoàn tiền canonical là `PaymentRefunded`/`PaymentRefundFailed`; alias cũ chỉ phục vụ tương thích. |
| R8 | Đã khắc phục | Login response và frontend dùng duy nhất `data.user`; Postman generator cũng đã bỏ `userProfile`. |

## Thay đổi bổ sung trong lần kiểm tra này

- Bổ sung OpenAPI cho Booking internal API và Payment reference verification API.
- Đồng bộ shared contracts sang Gateway Swagger copies.
- Đóng lỗ hổng `reason=LOYALTY_BENEFIT` bỏ qua payment verification.
- Yêu cầu payment nâng hạng phải bằng đúng phụ phí server tính, không chấp nhận overpayment không liên quan.
- Phân biệt Booking `404` với lỗi dependency retryable trong Notification client.
- Sửa và tái sinh Postman collections trong `test-new/` để chỉ dùng `ADMIN` cho boarding operations.

## Kiểm chứng đã chạy

- Parse 6 file OpenAPI YAML: đạt.
- Booking `TicketServiceTest`: **4/4 đạt**, Maven `BUILD SUCCESS`.
- Identity & Notification `npm test`: toàn bộ suite đạt (`56` node tests + `35` auth + `41` user + `15` notification + `28` skeleton).
- Booking Postman generator/validator: **83 scenarios**, **16 business endpoints**, đạt.
- `git diff --check`: đạt; chỉ có cảnh báo chuẩn hóa CRLF ở file người dùng đã chỉnh trước đó.

## Tham chiếu legacy được giữ có chủ đích

- `infrastructure/init-db/migrations/001_remove_gate_agent_role.sql`: bắt buộc nhận diện enum/dữ liệu cũ để migrate an toàn.
- `to_fix.txt` và `FIX_PLAN.md`: hồ sơ mô tả lỗi và lịch sử sửa, không được nạp vào runtime.

Hiện không còn lỗi triển khai mở nào trong 8 mục R1–R8.
