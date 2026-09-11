# AERO_SOA - Thiết kế Saga Transaction Flow

**Phiên bản:** 1.0  
**Nguồn nghiệp vụ:** `shared/docs/SRS.md`, đặc biệt FR-BOOK, FR-PAY, FR-LOY, FR-GATE, FR-NOTI và NFR-AVAIL.  
**Mô hình:** Saga Orchestration, Booking & Seat Service là Saga Orchestrator.  
**Mục tiêu:** Không dùng distributed transaction/2-phase commit; mỗi service chỉ commit transaction trên database của mình và giao tiếp qua command/event có idempotency.

## 1. Nguyên tắc thiết kế

1. `booking-seat-service` sở hữu `saga_id`, trạng thái Saga và quyết định bước tiếp theo.
2. Mỗi bước gồm một local transaction và một compensating action tương ứng.
3. PostgreSQL là nguồn sự thật cho Booking, Seat, Ticket và Payment; MongoDB chỉ lưu Saga state/audit; Redis chỉ giữ lock, idempotency hoặc session theo ownership của từng service.
4. Không service nào truy vấn database của service khác. UUID liên service là external reference.
5. Mọi command/event phải có `eventId` hoặc `commandId`, `sagaId`, `correlationId`, `causationId`, `occurredAt` và `eventVersion`, thống nhất với API contract.
6. Consumer phải có Inbox/idempotency guard; publisher phải dùng Outbox hoặc cơ chế tương đương để không mất event sau khi local transaction đã commit.
7. Retry RabbitMQ dùng exponential backoff. Message không xử lý được sau số lần retry cấu hình được thì vào DLQ; không tự động bỏ qua event nghiệp vụ.
8. Notification là side effect bất đồng bộ. Lỗi gửi mail không được rollback booking đã thanh toán và đã xuất vé.

## 2. Thành phần và ownership

| Thành phần | Ownership | Trách nhiệm trong Saga |
| --- | --- | --- |
| Booking & Seat | PostgreSQL `booking_db`, MongoDB `saga_instance_states`, Redis seat lock | Tạo Saga, khóa ghế, tạo booking/ticket, điều phối và phục hồi |
| Loyalty & Voucher | PostgreSQL `loyalty_db`, MongoDB immutable ledger | Áp dụng/hoàn voucher; cộng điểm sau chuyến bay |
| Payment | PostgreSQL `payment_db`, Redis idempotency | Tính số tiền từ booking snapshot, xử lý payment/refund |
| Flight Catalog | PostgreSQL `flight_db`, RabbitMQ | Phát `FlightDeparted`/`FlightCompleted`; không tham gia booking transaction |
| Identity & Notification | PostgreSQL `identity_db`, MongoDB notification logs | Consumer `TicketIssued`, gửi e-ticket và thông báo |
| Analytics & Reporting | MongoDB `reporting_db` | Consumer các event thành công để dựng read model, không chặn Saga |

Orchestrator không gọi trực tiếp repository hoặc database của service khác. Lệnh đi qua RabbitMQ command exchange; kết quả quay về event exchange.

## 3. Trạng thái Saga

```text
STARTED
  -> SEATS_LOCKED
  -> VOUCHER_APPLIED       (bỏ qua nếu không dùng voucher)
  -> PAYMENT_PROCESSING
  -> PAYMENT_COMPLETED
  -> TICKET_ISSUED
  -> CONFIRMED
  -> COMPLETED              (sau khi booking hoàn tất; award points là flow hậu kỳ sau FlightCompleted)

STARTED/SEATS_LOCKED/VOUCHER_APPLIED/PAYMENT_PROCESSING
  -> COMPENSATING -> CANCELLED | EXPIRED | PAYMENT_FAILED

PAYMENT_COMPLETED/TICKET_ISSUED
  -> COMPENSATING_PAYMENT -> REFUND_PENDING -> COMPLETED | MANUAL_REVIEW
```

`booking_status` trong database vẫn dùng các giá trị SRS đã định nghĩa: `PENDING_PAYMENT`, `CONFIRMED`, `PAYMENT_FAILED`, `EXPIRED`, `CANCELLED`. Trạng thái Saga là state machine riêng trong MongoDB, không mở rộng enum Booking để tránh trộn hai khái niệm.

### 3.1 Saga state document tối thiểu

Collection: `booking_db.saga_instance_states`.

```json
{
  "sagaId": "UUID",
  "bookingId": "UUID",
  "userId": "UUID",
  "flightId": "UUID",
  "current_step": "PAYMENT_COMPLETED",
  "status": "IN_PROGRESS",
  "step_history": [
    { "step": "SEATS_LOCKED", "timestamp": "2026-09-11T08:25:10Z", "result": "SUCCESS" },
    { "step": "PAYMENT_COMPLETED", "timestamp": "2026-09-11T08:26:10Z", "result": "SUCCESS" }
  ],
  "compensation_log": [],
  "seat_lock_owner": "UUID",
  "payment_id": "UUID",
  "voucher_id": "UUID",
  "amount_snapshot": "1250000.00",
  "last_command_id": "UUID",
  "last_event_id": "UUID",
  "attempts": 0,
  "nextRetryAt": "2026-09-11T08:30:00Z",
  "version": 4,
  "created_at": "2026-09-11T08:25:00Z",
  "updated_at": "2026-09-11T08:26:10Z"
}
```

Mọi update state dùng optimistic versioning (`version`) để hai instance orchestrator không xử lý cùng một transition. State không được soft delete; mọi lần chuyển state phải có audit record.

## 4. Happy path: đặt vé

### Bước 0 - Khởi tạo Saga và snapshot giá

1. Passenger gọi `POST /api/v1/bookings` qua Gateway.
2. Booking Controller lấy `userId` từ JWT claim, không nhận `userId` từ body.
3. Booking Service gọi Flight Catalog qua gRPC để xác minh flight tồn tại, trạng thái cho phép đặt (`SCHEDULED` hoặc `DELAYED`) và giá ghế hiện tại.
4. Service tạo `sagaId`, lưu price snapshot/tổng tiền vào Booking, tạo Saga state `STARTED` và gửi `LockSeatsCommand`.

Không nhận `amount` từ client. Voucher chỉ được áp dụng sau khi có giá gốc và trước khi tạo payment.

### Bước 1 - Khóa ghế và tạo booking pending

**Command:** `LockSeatsCommand`  
**Owner:** Booking & Seat  
**Local transaction:**

- Với từng ghế, acquire atomically `lock:seat:{flight_id}:{seat_number}` bằng `SET value NX PX 300000` hoặc Redlock.
- `value` phải chứa `sagaId`/owner token; token này được ghi vào `seats.lock_token` và không được thay thế bởi `sessionId` từ client.
- Nếu một ghế thất bại, release các lock đã lấy bằng Lua script kiểm tra owner token.
- Sau khi acquire Redis lock, đọc `seats.version` và cập nhật Seat bằng optimistic condition: `status = AVAILABLE`, `version = expected_version`, `lock_token = owner_token` và `locked_until > clock_timestamp()`. DB update phải tăng `version` đúng một lần.
- Nếu DB update trả về `0`, coi là `SEAT_LOCK_CONFLICT`, release Redis lock bằng Lua và không tạo Booking/Ticket.
- Nếu toàn bộ thành công, cập nhật Seat `AVAILABLE -> LOCKED`, tạo Booking `PENDING_PAYMENT`, tạo Ticket `LOCKED` theo quan hệ 1-1 và ghi Saga `SEATS_LOCKED` trong local transaction.
- PostgreSQL là nguồn sự thật cuối cùng. Redis TTL hết trước khi DB update thì điều kiện `locked_until > clock_timestamp()` từ chối stale lock; mọi transition sau đó tiếp tục kiểm tra `lock_token`, `version` và `locked_until`.

**Success event:** `SeatsLocked`  
**Failure event:** `SeatLockFailed` với code `SEAT_ALREADY_LOCKED`  
**Compensation:** `ReleaseSeatLocksCommand` -> `SeatsReleased`; Booking `CANCELLED`.

### Bước 2 - Áp dụng voucher (tùy chọn)

**Command:** `ApplyVoucherCommand`  
**Owner:** Loyalty & Voucher  
**Local transaction:**

- Kiểm tra voucher còn hạn, đúng owner/điều kiện và trạng thái `AVAILABLE`.
- Tính giảm giá từ voucher và giá snapshot; không cho giá âm.
- Đánh dấu voucher `USED` ngay khi Booking ở `PENDING_PAYMENT`, theo FR-LOY-04.
- Ghi operation idempotency `sagaId + voucherId + APPLY`.

**Success event:** `VoucherApplied` chứa `discountAmount`, `finalAmount`, `voucherId`. Orchestrator cập nhật amount snapshot dùng cho Payment.  
**Failure event:** `VoucherApplyFailed`; nếu voucher là tùy chọn, client có thể tiếp tục không dùng voucher theo policy endpoint, còn nếu client yêu cầu bắt buộc thì Saga bồi hoàn ghế và kết thúc `CANCELLED`.  
**Compensation:** `RestoreVoucherCommand`; chỉ chuyển `USED -> AVAILABLE` nếu voucher còn hạn và operation hiện tại thuộc Saga đó. Nếu hết hạn, chuyển `EXPIRED` và ghi audit, không khôi phục.

### Bước 3 - Khởi tạo và xử lý payment

**Command:** `InitiatePaymentCommand`  
**Owner:** Payment  
**Local transaction:**

- Amount lấy duy nhất từ signed/internal booking snapshot hoặc dữ liệu payment đã nhận từ Saga; không lấy từ client.
- Bắt buộc `Idempotency-Key`, lưu Redis TTL 24 giờ và unique key trong `payments`.
- Tạo Payment `PROCESSING`, TTL nghiệp vụ đúng 5 phút kể từ lúc giữ ghế.
- Gọi VNPAY/MoMo/bank gateway; webhook phải xác minh chữ ký và cũng idempotent.

**Success event:** `PaymentCompleted` chứa `paymentId`, `bookingId`, `amount`, `transactionReference`.  
**Failure event:** `PaymentFailed` hoặc `PaymentExpired`.  
**Compensation:**

- Chưa thu tiền: `CancelPaymentCommand` -> Payment `CANCELLED`.
- Đã thu tiền nhưng bước sau thất bại: `RefundPaymentCommand` -> `REFUNDED` hoặc `REFUND_PENDING`/`MANUAL_REVIEW` nếu gateway chưa xác nhận.

Orchestrator chỉ coi payment thành công khi nhận event đã xác thực. Không coi HTTP redirect của gateway là bằng chứng thanh toán.

### Bước 4 - Xuất vé và xác nhận booking

**Command:** `IssueTicketsCommand`  
**Owner:** Booking & Seat  
**Local transaction:**

- Kiểm tra Saga chưa bị cancel/expire và payment đã `COMPLETED`.
- Mỗi seat LOCKED của booking tạo hoặc cập nhật đúng một Ticket; sinh PNR/QR duy nhất.
- Chuyển Ticket `LOCKED -> ISSUED`, Seat `LOCKED -> SOLD`, Booking `PENDING_PAYMENT -> CONFIRMED`.
- Ghi outbox event sau commit.

**Success event:** `TicketIssued` (một event có danh sách ticket hoặc một event/ticket, phải chọn thống nhất trong contract).  
**Failure event:** `TicketIssuanceFailed`.  
**Compensation:** chuyển Ticket đã phát hành `ISSUED -> VOIDED`, Seat về `AVAILABLE` sau khi release Redis lock, Booking `CANCELLED`; gửi `RefundPaymentCommand` nếu Payment đã hoàn tất.

Để chống xử lý trùng, `IssueTicketsCommand` dùng unique key `sagaId + ISSUE_TICKETS`; retry phải trả lại cùng PNR/ticket thay vì sinh vé mới.

### Bước 5 - Notification và reporting

`TicketIssued` được publish qua RabbitMQ. Identity & Notification consumer tạo notification log và gửi e-ticket. Analytics consumer cập nhật read model từ `PaymentCompleted`, `TicketIssued` và các event liên quan.

Lỗi Notification/Analytics chỉ retry và chuyển DLQ; không chạy compensation cho Booking/Payment vì đây là consumer hậu xử lý.

## 5. Tích điểm sau chuyến bay

SRS yêu cầu FR-LOY-06 cộng điểm sau khi hành khách đã sử dụng vé, nên đây là flow hậu kỳ, không phải bước blocking của payment/issuance.

1. Flight Catalog chuyển chuyến bay sang `DEPARTED` và phát `FlightDeparted` để Booking khóa các vé/ghế chưa sử dụng, không cho đặt/hủy/nâng hạng.
2. Khi chuyến bay thực sự hoàn thành theo lịch trình, phát event riêng `FlightCompleted`. Không dùng `DEPARTED` thay cho `FlightCompleted` nếu thời điểm nghiệp vụ khác nhau.
3. Loyalty consumer nhận `FlightCompleted`, tìm các hành khách có Ticket `ISSUED`/`USED` theo contract service-to-service và gửi `AwardPointsCommand` hoặc xử lý local.
4. Loyalty ghi immutable ledger, tăng balance trong local transaction, tự đánh giá tier `SILVER/GOLD/DIAMOND` theo rule Admin cấu hình, rồi phát `PointsAwarded`/`TierUpgraded`.
5. Nếu award retry thất bại, dùng Inbox/idempotency theo `flightCompletedEventId + ticketId`; không cộng điểm hai lần. Lỗi cần can thiệp vào ledger đi DLQ/manual review, không làm hỏng Booking đã hoàn tất.

## 6. Compensation matrix

| Đã hoàn tất | Bồi hoàn theo thứ tự ngược | Kết quả cuối |
| --- | --- | --- |
| Không có bước | Không cần | Saga không tạo hoặc `CANCELLED` |
| Ghế | Release seat lock bằng Lua, `Seat LOCKED -> AVAILABLE` | `CANCELLED` |
| Ghế + voucher | Restore voucher nếu còn hạn, rồi release seat | `CANCELLED` |
| Ghế + voucher + payment PROCESSING | Cancel payment, restore voucher, release seat | `PAYMENT_FAILED`/`CANCELLED` |
| Ghế + voucher + payment COMPLETED | Refund payment, restore voucher, release seat, void ticket nếu có | `REFUNDED`/`MANUAL_REVIEW` |
| TicketIssued + email đã gửi | Void ticket/refund theo policy; gửi cancellation notification, không thể thu hồi email | `MANUAL_REVIEW` nếu refund chưa chắc chắn |
| FlightDeparted | Không mở lại seat/ticket bằng compensation booking | Chỉ xử lý event vận hành; chặn mutation sau DEPARTED |

Compensation phải idempotent. Nếu một compensation thất bại, retry riêng từng action dựa trên `step_history` và `compensation_log`; không chạy lại các action đã thành công.

## 7. Timeout, cancellation và failure scenarios

### 7.1 Khách hủy trước thanh toán

`CancelBookingCommand` chỉ hợp lệ khi Booking `PENDING_PAYMENT` và flight chưa `DEPARTED`. Orchestrator restore voucher, cancel payment nếu đã tạo, release lock bằng owner token, chuyển Booking `CANCELLED`.

### 7.2 Hết hạn 5 phút

- Redis seat lock và Payment TTL cùng mốc 300 giây.
- Passive expiry: khi đọc booking, nếu lock/payment đã hết hạn thì phát hiện và enqueue compensation.
- Active reconciliation: scheduler quét `PENDING_PAYMENT` quá hạn, claim Saga bằng optimistic lock rồi chạy `ExpireBookingCommand`; transition seat dùng `locked_until <= clock_timestamp()` và `version = expected_version`, không được ghi đè lock mới.
- Kết quả: Payment `CANCELLED` nếu còn processing, voucher `AVAILABLE` nếu còn hạn, seat `AVAILABLE`, Booking `EXPIRED`.
- Không dựa chỉ vào keyspace notification của Redis vì notification có thể mất; reconciliation là cơ chế đảm bảo cuối. Redis chỉ là distributed lock, còn `status`, `lock_token`, `locked_until` và `version` trong PostgreSQL quyết định transition hợp lệ.

### 7.3 Payment thất bại

Nhận `PaymentFailed` -> đánh dấu Saga `COMPENSATING` -> restore voucher -> release seat -> Booking `PAYMENT_FAILED`, sau đó `CANCELLED` theo policy. Chỉ phát cancellation notification sau khi compensation hoàn tất hoặc chuyển `MANUAL_REVIEW`.

### 7.4 Xuất vé thất bại sau khi đã thu tiền

Nhận `TicketIssuanceFailed` -> giữ state `COMPENSATING_PAYMENT` -> phát refund -> chờ `RefundCompleted`/`RefundFailed` -> void ticket nếu cần -> restore voucher -> release seat. Nếu refund chưa xác nhận, giữ `MANUAL_REVIEW`; không báo khách đã hoàn tiền chỉ dựa trên command đã gửi.

### 7.5 Flight chuyển DEPARTED giữa các bước

Mọi command mutation seat/ticket phải kiểm tra flight status tại thời điểm commit. Nếu đã `DEPARTED`, từ chối lock/issue/cancel/upgrade theo FR-CAT-05 và đưa Saga vào compensation phù hợp. Event `FlightDeparted` phải được xử lý idempotent để khóa các seat/ticket chưa sử dụng một lần duy nhất.

## 8. RabbitMQ command/event contract

### 8.1 Envelope chung

```json
{
  "eventId": "UUID",
  "eventType": "PaymentCompleted",
  "eventVersion": 1,
  "occurredAt": "2026-09-11T08:30:00Z",
  "producer": "payment-service",
  "sagaId": "UUID",
  "correlationId": "UUID",
  "causationId": "UUID",
  "payload": {}
}
```

### 8.2 Tên message chuẩn

| Message | Loại | Producer -> Consumer |
| --- | --- | --- |
| `LockSeatsCommand` | Command | Booking -> Booking handler |
| `SeatsLocked` / `SeatLockFailed` | Event | Booking -> Orchestrator |
| `ApplyVoucherCommand` | Command | Orchestrator -> Loyalty |
| `VoucherApplied` / `VoucherApplyFailed` | Event | Loyalty -> Orchestrator |
| `InitiatePaymentCommand` | Command | Orchestrator -> Payment |
| `PaymentCompleted` / `PaymentFailed` / `PaymentExpired` | Event | Payment -> Orchestrator |
| `IssueTicketsCommand` | Command | Orchestrator -> Booking |
| `TicketIssued` / `TicketIssuanceFailed` | Event | Booking -> Notification, Analytics, Orchestrator |
| `RestoreVoucherCommand` | Compensation | Orchestrator -> Loyalty |
| `CancelPaymentCommand` / `RefundPaymentCommand` | Compensation | Orchestrator -> Payment |
| `ReleaseSeatLocksCommand` | Compensation | Orchestrator -> Booking |
| `FlightDeparted` | Domain event | Flight -> Booking |
| `FlightCompleted` | Domain event | Flight -> Loyalty, Analytics |
| `AwardPointsCommand` / `PointsAwarded` | Command/event | Loyalty flow |

Payload contract phải được lưu versioned dưới `shared/contracts/events/`. Breaking change tạo schema version mới; consumer phải hỗ trợ transition period.

## 9. Recovery, retry và DLQ

1. Khi orchestrator khởi động, đọc các Saga `IN_PROGRESS`, `COMPENSATING`, `REFUND_PENDING`, `MANUAL_REVIEW` từ MongoDB.
2. Với state chưa có success event, kiểm tra Inbox/outbox và gửi lại command có cùng `commandId`; không tạo Saga mới.
3. Retry transient error tối đa 3-5 lần với backoff. Lỗi validation/business (`SEAT_ALREADY_LOCKED`, voucher hết hạn, amount mismatch) không retry vô hạn.
4. Mỗi queue có retry queue và DLQ riêng theo bounded context; DLQ message phải giữ nguyên `sagaId`, `eventId`, lỗi cuối và số lần retry.
5. `MANUAL_REVIEW` là trạng thái cần Admin/operations xử lý, đặc biệt refund gateway, mismatch payment, hoặc compensation không xác định được ownership.
6. Health/readiness phải cảnh báo độ dài queue, tuổi message lâu nhất, tỷ lệ retry/DLQ và Saga `MANUAL_REVIEW`.

## 10. Invariants bắt buộc để kiểm thử

- Không có hai Saga cùng sở hữu một Redis seat lock.
- Mỗi transition của Seat phải tăng `version` đúng một lần; stale `version` hoặc sai `lock_token` không được phép ghi DB.
- Không có Seat `LOCKED` được tạo bởi lock đã quá `locked_until`; reconciliation không được ghi đè transition có version mới hơn.
- `Seat SOLD` phải có đúng một `Ticket ISSUED` hoặc trạng thái hậu kỳ hợp lệ.
- Không có `Ticket ISSUED` nếu Payment chưa `COMPLETED`.
- Không nhận amount từ client; Payment amount phải bằng amount snapshot của Booking.
- Cùng `Idempotency-Key` không tạo hai payment.
- Voucher chỉ `USED` một lần; compensation không khôi phục voucher đã hết hạn.
- `points_balance` không bao giờ âm; immutable loyalty ledger không update/delete.
- Sau `DEPARTED`, không có booking mới, cancel ticket hoặc gate upgrade thành công.
- Notification và Analytics không được làm Saga giao dịch chính thất bại.
- Restart orchestrator không tạo lại booking, payment, ticket hoặc points đã tồn tại.

## 11. Traceability với SRS

| SRS | Được đáp ứng bởi |
| --- | --- |
| FR-BOOK-02, FR-BOOK-03, FR-BOOK-05 | Lock owner token, TTL 300 giây, reconciliation và release compensation |
| FR-BOOK-04 | PaymentCompleted gate, unique issue command, PNR/QR và quan hệ 1-1 |
| FR-PAY-01..05 | Amount snapshot, Idempotency-Key, payment TTL, webhook verification, cancel/refund |
| FR-LOY-03, FR-LOY-04, FR-LOY-07 | Atomic voucher/points action, restore voucher và immutable audit |
| FR-LOY-06 | `FlightCompleted` hậu kỳ, award points idempotent |
| FR-CAT-05 | `FlightDeparted` khóa seat/ticket và chặn mutation |
| FR-NOTI-03 | `TicketIssued` consumer bất đồng bộ |
| FR-REP-01 | Analytics consumer/read model denormalized |
| NFR-PERF-02 | Redis atomic lock/Redlock và không query chéo database |
| NFR-AVAIL-02..05 | Retry/backoff, DLQ, outbox/inbox, recovery từ MongoDB và health metrics |
