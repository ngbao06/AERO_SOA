# AERO_SOA - Thiết kế Saga Transaction Flow
**Phiên bản:** 1.1  
**Nguồn nghiệp vụ:** `shared/docs/SRS.md`, đặc biệt FR-BOOK, FR-PAY, FR-LOY, FR-GATE, FR-NOTI và NFR-AVAIL.  
**Mô hình:** Saga Orchestration, Booking & Seat Service là Saga Orchestrator.  
**Mục tiêu:** Không dùng distributed transaction/2-phase commit; mỗi service chỉ commit transaction trên database của mình và giao tiếp qua command/event có idempotency.

## 1. Nguyên tắc thiết kế

1. `booking-seat-service` sở hữu `saga_id`, trạng thái Saga và quyết định bước tiếp theo.
2. Mỗi bước gồm một local transaction và một compensating action tương ứng.
3. PostgreSQL là nguồn sự thật cho Booking, Seat, Ticket và Payment; MongoDB chỉ lưu Saga state/audit; Redis chỉ giữ lock, idempotency hoặc session theo ownership của từng service.
4. Không service nào truy vấn database của service khác. UUID liên service là external reference.
5. Mọi command/event phải có `eventId` hoặc `commandId`, `sagaId`, `correlationId`, `causationId`, `occurredAt` và `eventVersion`.
6. Consumer phải có Inbox/idempotency guard; publisher phải dùng Outbox hoặc cơ chế tương đương để không mất event sau khi local transaction đã commit.
7. Retry RabbitMQ dùng exponential backoff. Message không xử lý được sau số lần retry cấu hình được thì vào DLQ; không tự động bỏ qua event nghiệp vụ.
8. Notification là side effect bất đồng bộ. Lỗi gửi mail không được rollback booking đã thanh toán và đã xuất vé.

## 2. Thành phần và ownership

| Thành phần | Ownership | Trách nhiệm trong Saga |
| --- | --- | --- |
| Booking & Seat | PostgreSQL `booking_db`, MongoDB `saga_instance_states`, Redis seat lock | Tạo Saga, khóa ghế, tạo booking/ticket, điều phối và phục hồi |
| Loyalty & Voucher | PostgreSQL `loyalty_db`, MongoDB immutable ledger | Áp dụng/hoàn voucher; cộng điểm sau chuyến bay |
| Payment | PostgreSQL `payment_db`, Redis idempotency | Khởi tạo phiên thanh toán, nhận callback IPN, xử lý payment/refund |
| Flight Catalog | PostgreSQL `flight_db`, RabbitMQ | Phát `FlightStatusChanged`/`FlightDeparted`/`FlightCompleted`; không tham gia booking transaction |
| Identity & Notification | PostgreSQL `identity_db`, MongoDB notification logs | Consumer `TicketIssued`, gửi e-ticket và thông báo |
| Analytics & Reporting | MongoDB `reporting_db` | Consumer các event thành công để dựng read model, không chặn Saga |

Orchestrator không gọi trực tiếp repository hoặc database của service khác. Lệnh đi qua RabbitMQ command exchange; kết quả quay về event exchange.

## 3. Trạng thái Saga

```text
STARTED
  -> SEATS_LOCKED
  -> VOUCHER_APPLIED       (bỏ qua nếu không dùng voucher)
  -> PAYMENT_PROCESSING    (khách nhận paymentUrl đồng bộ qua REST)
  -> PAYMENT_COMPLETED     (nhận webhook IPN xác thực và bắn event RabbitMQ)
  -> TICKET_ISSUED
  -> CONFIRMED
  -> COMPLETED              (sau FlightCompleted và award points, nếu có)

STARTED/SEATS_LOCKED/VOUCHER_APPLIED/PAYMENT_PROCESSING
  -> COMPENSATING -> CANCELLED | EXPIRED | PAYMENT_FAILED

PAYMENT_COMPLETED/TICKET_ISSUING
  -> COMPENSATING_PAYMENT -> REFUND_PENDING -> REFUNDED | MANUAL_REVIEW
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
  "state": "PAYMENT_COMPLETED",
  "completedSteps": ["SEATS_LOCKED", "VOUCHER_APPLIED", "PAYMENT_COMPLETED"],
  "compensationState": null,
  "seatLockOwner": "UUID",
  "paymentId": "UUID",
  "voucherId": "UUID",
  "amountSnapshot": "1250000.00",
  "lastCommandId": "UUID",
  "lastEventId": "UUID",
  "attempts": 0,
  "nextRetryAt": "2026-09-11T08:30:00Z",
  "version": 4,
  "createdAt": "2026-09-11T08:25:00Z",
  "updatedAt": "2026-09-11T08:26:10Z"
}
```

Mọi update state dùng optimistic versioning (`version`) để hai instance orchestrator không xử lý cùng một transition. State không được soft delete; mọi lần chuyển state phải có audit record.

## 4. Happy path: đặt vé & Sequence Diagram

### 4.1 Sơ đồ tuần tự tương tác (Sequence Diagram)

```mermaid
sequenceDiagram
  autonumber
  actor Passenger
  participant Gateway as API Gateway
  participant Booking as Booking Service (Orchestrator)
  participant Flight as Flight Catalog Service
  participant Loyalty as Loyalty Service
  participant Payment as Payment Service
  participant ThirdParty as VNPAY/MoMo Gateway
  participant Broker as RabbitMQ Broker
  participant Noti as Identity & Notification
  participant Analytics as Analytics & Reporting

  Passenger->>Gateway: POST /api/v1/bookings (flightId, seatLockId, passengers, voucherCode)
  Gateway->>Booking: Forward kèm Header X-User-Id
  Booking->>Flight: gRPC VerifyFlightStatus(flightId)
  Flight-->>Booking: Flight status (SCHEDULED), base prices
  Booking->>Booking: Acquire Redis Redlock (5m), create Booking PENDING_PAYMENT
  
  opt Áp dụng Voucher
    Booking->>Broker: ApplyVoucherCommand (sagaId, bookingId, voucherCode)
    Broker->>Loyalty: ApplyVoucherCommand
    Loyalty->>Loyalty: Validate & mark USED, calculate discount
    Loyalty->>Broker: VoucherApplied (discountAmount, finalAmount)
    Broker->>Booking: VoucherApplied
  end

  Booking->>Payment: REST POST /payments/create (bookingId, amount, method, idempotencyKey)
  Payment->>Payment: Local DB payments (PROCESSING), Redlock idempotency
  Payment-->>Booking: Return paymentId, paymentUrl, expiresAt
  Booking-->>Gateway: Return 201 Created (bookingId, paymentUrl, expiresAt)
  Gateway-->>Passenger: Hiển thị paymentUrl cho Client redirect
  
  Passenger->>ThirdParty: Chuyển hướng trình duyệt đến cổng thanh toán
  Passenger->>ThirdParty: Thực hiện thanh toán thẻ/ví
  ThirdParty-->>Payment: POST /payments/webhook/ipn (vnp_ResponseCode, vnp_SecureHash,...)
  Payment->>Payment: Verify checksum, commit status = COMPLETED
  Payment-->>ThirdParty: 200 {"RspCode": "00", "Message": "Confirm Success"}
  
  Payment->>Broker: Publish PaymentCompleted Event
  Broker->>Booking: Consume PaymentCompleted
  
  Booking->>Booking: IssueTicketsCommand (Local DB: Ticket LOCKED -> ISSUED, Seat LOCKED -> SOLD, Booking -> CONFIRMED)
  Booking->>Broker: Publish TicketIssued Event (userId, bookingId, tickets)
  
  par Xử lý hậu kỳ bất đồng bộ
    Broker->>Noti: Consume TicketIssued
    Noti->>Passenger: Gửi email vé điện tử (E-Ticket PDF/QR)
  and
    Broker->>Analytics: Consume PaymentCompleted & TicketIssued
    Analytics->>Analytics: Update Read-Models (Doanh thu, Tỷ lệ lấp đầy ghế)
  end
```

### 4.2 Chi tiết từng bước thực thi

#### Bước 0 - Khởi tạo Saga và snapshot giá
1. Passenger gọi `POST /api/v1/bookings` qua Gateway.
2. API Gateway xác thực JWT và inject Header `X-User-Id` (UUID) xuống Booking Service.
3. Booking Service gọi Flight Catalog qua gRPC (`VerifyFlightStatus`) để xác minh flight tồn tại, trạng thái cho phép đặt (`SCHEDULED` hoặc `DELAYED`) và giá ghế hiện tại.
4. Service tạo `sagaId`, lưu price snapshot/tổng tiền vào Booking, tạo Saga state `STARTED` và gửi `LockSeatsCommand`.

Không nhận `amount` từ client. Voucher chỉ được áp dụng sau khi có giá gốc và trước khi tạo payment.

#### Bước 1 - Khóa ghế và tạo booking pending
**Command:** `LockSeatsCommand`  
**Owner:** Booking & Seat  
**Local transaction:**
- Với từng ghế, acquire atomically `lock:seat:{flight_id}:{seat_number}` bằng `SET value NX PX 300000` hoặc Redlock.
- `value` phải chứa `sagaId`/owner token để chỉ chủ lock được release.
- Nếu một ghế thất bại, release các lock đã lấy bằng Lua script kiểm tra owner token.
- Nếu toàn bộ thành công, cập nhật Seat `AVAILABLE -> LOCKED`, tạo Booking `PENDING_PAYMENT`, tạo Ticket `LOCKED` theo quan hệ 1-1 và ghi Saga `SEATS_LOCKED`.

**Success event:** `SeatsLocked`  
**Failure event:** `SeatLockFailed` với code `SEAT_ALREADY_LOCKED`  
**Compensation:** `ReleaseSeatLocksCommand` được Booking xử lý nội bộ và ghi kết quả trong Saga; Booking `CANCELLED`. Sprint 6 chưa phát event `SeatsReleased`.

#### Bước 2 - Áp dụng voucher (tùy chọn)
**Command:** `ApplyVoucherCommand`  
**Owner:** Loyalty & Voucher  
**Local transaction:**
- Kiểm tra voucher còn hạn, đúng owner/điều kiện và trạng thái `AVAILABLE`.
- Tính giảm giá từ voucher và giá snapshot; không cho giá âm.
- Đánh dấu voucher `USED` ngay khi Booking ở `PENDING_PAYMENT`, theo FR-LOY-04.
- Ghi operation idempotency `sagaId + voucherId + APPLY`.

**Success event:** `VoucherApplied` chứa `discountAmount`, `finalAmount`, `voucherId`. Orchestrator cập nhật amount snapshot dùng cho Payment.  
**Failure event:** `VoucherApplyFailed`; với các endpoint Booking hiện tại, voucher đã được gửi được coi là bắt buộc: Saga bồi hoàn ghế và kết thúc `CANCELLED`. Không tự động tiếp tục với giá chưa giảm; request không có voucher vẫn bỏ qua bước này.
**Compensation:** `RestoreVoucherCommand`; chỉ chuyển `USED -> AVAILABLE` nếu voucher còn hạn và operation hiện tại thuộc Saga đó. Nếu hết hạn, chuyển `EXPIRED` và ghi audit, không khôi phục.

#### Bước 3 - Khởi tạo phiên thanh toán và Webhook IPN
**Luồng tích hợp:** Kết hợp HTTP Đồng bộ (tạo URL redirect) và RabbitMQ Bất đồng bộ (nhận callback IPN).  
**Owner:** Payment  
**Local transaction & Broker:**
1. Booking Service gọi `POST /payments/create` hoặc gửi `InitiatePaymentCommand` với amount snapshot và `idempotencyKey`.
2. Payment Service kiểm tra Idempotency trên Redis (TTL 24h) và lưu bản ghi `payments` trạng thái `PROCESSING`.
3. Payment Service sinh URL thanh toán (VNPAY/MoMo sandbox) và trả về đồng bộ `paymentUrl` cùng `paymentId`.
4. Client nhận `paymentUrl` từ phản hồi HTTP 201 của Booking Service và chuyển hướng trình duyệt đến cổng thanh toán.
5. Khi thanh toán hoàn tất, Cổng thanh toán gửi callback IPN (`POST /payments/webhook/ipn`) về Payment Service.
6. Payment Service kiểm tra tính toàn vẹn chữ ký bảo mật (`vnp_SecureHash`), cập nhật trạng thái `COMPLETED` trong `payment_db` và phản hồi mã 200 `{"RspCode": "00", "Message": "Confirm Success"}` cho cổng thanh toán.
7. Payment Service phát sinh sự kiện miền `PaymentCompleted` lên RabbitMQ Broker.

**Success event:** `PaymentCompleted` chứa `paymentId`, `bookingId`, `amount`, `transactionReference`.  
**Failure event:** `PaymentFailed` hoặc `PaymentExpired`.  
**Compensation:**
- Chưa thu tiền: `CancelPaymentCommand` -> Payment `CANCELLED`.
- Đã thu tiền nhưng bước sau thất bại: `RefundPaymentCommand` -> `REFUNDED` hoặc `REFUND_PENDING`/`MANUAL_REVIEW` nếu gateway chưa xác nhận.

Orchestrator chỉ coi payment thành công khi nhận event `PaymentCompleted` đã xác thực từ Broker. Tuyệt đối không coi HTTP redirect trình duyệt là bằng chứng thanh toán.

#### Bước 4 - Xuất vé và xác nhận booking
**Command:** `IssueTicketsCommand`  
**Owner:** Booking & Seat  
**Local transaction:**
- Kiểm tra Saga chưa bị cancel/expire và payment đã `COMPLETED`.
- Mỗi seat LOCKED của booking tạo hoặc cập nhật đúng một Ticket; sinh PNR/QR duy nhất.
- Chuyển Ticket `LOCKED -> ISSUED`, Seat `LOCKED -> SOLD`, Booking `PENDING_PAYMENT -> CONFIRMED`.
- Ghi outbox event sau commit.

**Success event:** `TicketIssued` (chứa `userId`, `bookingId`, `paymentId` và danh sách tickets).  
**Failure event:** `TicketIssuanceFailed`.  
**Compensation:** chuyển Ticket đã phát hành `ISSUED -> VOIDED`, Seat về `AVAILABLE` sau khi release Redis lock, Booking `CANCELLED`; gửi `RefundPaymentCommand` nếu Payment đã hoàn tất.

Để chống xử lý trùng, `IssueTicketsCommand` dùng unique key `sagaId + ISSUE_TICKETS`; retry phải trả lại cùng PNR/ticket thay vì sinh vé mới.

#### Bước 5 - Notification và reporting
`TicketIssued` được publish qua RabbitMQ. Identity & Notification consumer lấy `userId` trực tiếp từ payload để truy vấn email/phone, tạo notification log và gửi e-ticket PDF/QR. Analytics consumer cập nhật read model từ `PaymentCompleted`, `TicketIssued` và các event liên quan.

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

Compensation phải idempotent. Nếu một compensation thất bại, retry riêng từng action dựa trên `completedSteps`; không chạy lại các action đã thành công.

## 7. Timeout, cancellation và failure scenarios

### 7.1 Khách hủy trước thanh toán
`CancelBookingCommand` chỉ hợp lệ khi Booking `PENDING_PAYMENT` và flight chưa `DEPARTED`. Orchestrator restore voucher, cancel payment nếu đã tạo, release lock bằng owner token, chuyển Booking `CANCELLED`.

### 7.2 Hết hạn 5 phút
- Redis seat lock và Payment TTL cùng mốc 300 giây.
- Passive expiry: khi đọc booking, nếu lock/payment đã hết hạn thì phát hiện và enqueue compensation.
- Active reconciliation: scheduler quét `PENDING_PAYMENT` quá hạn, claim Saga bằng optimistic lock rồi chạy `ExpireBookingCommand`.
- Kết quả: Payment `CANCELLED` nếu còn processing, voucher `AVAILABLE` nếu còn hạn, seat `AVAILABLE`, Booking `EXPIRED`.
- Không dựa chỉ vào keyspace notification của Redis vì notification có thể mất; reconciliation là cơ chế đảm bảo cuối.

### 7.3 Payment thất bại
Nhận `PaymentFailed` -> đánh dấu Saga `COMPENSATING` -> restore voucher -> release seat -> Booking `PAYMENT_FAILED`. Policy Booking hiện tại giữ `PAYMENT_FAILED` để bảo toàn nguyên nhân; không tự động chuyển tiếp `CANCELLED`. `compensationState` phân biệt đang xử lý, hoàn tất hoặc cần `MANUAL_REVIEW`. Chỉ phát cancellation notification sau khi compensation hoàn tất hoặc chuyển `MANUAL_REVIEW`.

### 7.4 Xuất vé thất bại sau khi đã thu tiền
Nhận `TicketIssuanceFailed` -> giữ state `COMPENSATING_PAYMENT` -> phát `RefundPaymentCommand` -> chờ `PaymentRefunded`/`PaymentRefundFailed` (canonical) -> void ticket nếu cần -> restore voucher -> release seat. Nếu refund chưa xác nhận, giữ `MANUAL_REVIEW`; không báo khách đã hoàn tiền chỉ dựa trên command đã gửi.

> **Ghi chú tương thích (Deprecated aliases):** `RefundCompleted` và `RefundFailed` chỉ còn được giữ ở Booking/Analytics consumer như alias tương thích ngược tạm thời trong giai đoạn chuyển đổi (dự kiến gỡ bỏ ở major version tiếp theo); producer mới bắt buộc phát `PaymentRefunded` / `PaymentRefundFailed`.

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
| `PaymentInitiated` | Event | Payment -> Orchestrator |
| `PaymentCompleted` / `PaymentFailed` / `PaymentExpired` | Event | Payment -> Orchestrator |
| `PaymentRefunded` / `PaymentRefundFailed` | Event | Payment -> Orchestrator, Analytics |
| `IssueTicketsCommand` | Command | Orchestrator -> Booking |
| `TicketIssued` / `TicketIssuanceFailed` | Event | Booking -> Notification, Analytics, Orchestrator |
| `RestoreVoucherCommand` | Compensation | Orchestrator -> Loyalty |
| `CancelPaymentCommand` / `RefundPaymentCommand` | Compensation | Orchestrator -> Payment |
| `ReleaseSeatLocksCommand` | Compensation | Orchestrator -> Booking |
| `FlightStatusChanged` | Domain event | Flight -> Booking, Analytics |
| `FlightDeparted` | Domain event | Flight -> Booking |
| `FlightCompleted` | Domain event | Flight -> Loyalty, Analytics |
| `AwardPointsCommand` / `PointsAwarded` | Command/event | Loyalty flow |

Payload contract phải được lưu versioned dưới `shared/contracts/events/`. Breaking change tạo schema version mới; consumer phải hỗ trợ transition period.

### 8.3 Booking failure handlers và topology Sprint 6

`booking.saga.events.queue` bind `payment.*`, `loyalty.*`, `flight.*` trên `aero.saga.events`. Booking xử lý `PaymentFailed` (`payment.failed`), `PaymentExpired` (`payment.expired`), `VoucherApplyFailed` (`loyalty.voucher_apply_failed`), `VoucherRestored` (`loyalty.voucher_restored`) và `VoucherRestoreFailed` (`loyalty.voucher_restore_failed`) ngoài các success event hiện có. Voucher restore thành công với trạng thái `EXPIRED` vẫn hoàn tất bồi hoàn, không kích hoạt lại voucher hết hạn. Response schema lấy từ producer Loyalty hiện có; `VoucherApplyFailed.voucherId` có thể null khi mã voucher không tồn tại.

`ReleaseSeatLocksCommand` dùng `aero.saga.commands` / `booking.command.release_seat_locks` / `booking.commands.queue`, cùng retry và DLQ `aero.dlx` (`dead-letter.booking`) như consumer sự kiện. Handler kiểm tra owner token, version và trạng thái trước khi release; vé `LOCKED` chuyển `VOIDED` và được giữ để audit. Unique index ghế-vé chỉ áp dụng cho vé chưa `VOIDED` và chưa soft-delete.

Event có envelope hợp lệ nhưng `eventType` ngoài danh sách hỗ trợ phải log ERROR (eventType, messageId, sagaId), retry hữu hạn rồi reject vào DLQ, giữ nguyên message để điều tra; JSON/envelope/payload hỏng cũng retry rồi DLQ. Saga identity được kiểm tra nghiêm ngặt với Booking đã lưu; không thay `sagaId` sai bằng `bookingId` hoặc suy đoán Saga khác.

Nghiệm thu history Booking: ghi `STARTED` trước `SEATS_LOCKED`, sau đó các bước thành công đúng thứ tự tới `CONFIRMED`; nhánh không voucher bỏ qua `VOUCHER_APPLIED`. Không yêu cầu persist riêng từng state trung gian. Transaction xuất vé được giữ nguyên; history `PAYMENT_COMPLETED`, `TICKET_ISSUED`, `CONFIRMED` được ghi sau commit cùng state cuối. Replay/reconciliation không thêm lại bước thành công đã ghi.

Topology chuẩn dùng `aero.saga.commands` và `aero.saga.events`, bao gồm DLX của Notification retry queues. Partial index vé do init SQL tạo; bỏ migration V3 drop/recreate index dư thừa. Consumer Booking kiểm tra đầy đủ envelope, bắt buộc `causationId` và khớp chặt `sagaId` với Booking đã lưu.

Scheduler `booking.saga.expiry.fixed-delay-ms` (mặc định 10000 ms), `booking.saga.expiry.batch-size` (100) lấy batch `PENDING_PAYMENT` quá `expiresAt`, sắp theo `expiresAt`, `id`. Mỗi booking có transaction riêng, chỉ instance thắng cập nhật có điều kiện pending + quá hạn mới ghi compensation Outbox. TTL giữ 300 giây theo cấu hình lock hiện có; scheduler dùng `expiresAt` đã lưu, không tính lại TTL.

**Trạng thái tích hợp hiện tại:** Payment Service đã triển khai đầy đủ consumer `InitiatePaymentCommand`/`CancelPaymentCommand`/`RefundPaymentCommand`, resolve và gắn `sagaId` authoritative từ Booking Service vào `PaymentInitiated`, `PaymentCompleted`, `PaymentFailed`, `PaymentExpired`, `PaymentRefunded` và `PaymentRefundFailed` (với `RefundCompleted`/`RefundFailed` chỉ giữ lại ở consumer như alias deprecated trong giai đoạn chuyển đổi). Flight Catalog Outbox đã phát `FlightStatusChanged` và `FlightDeparted` đúng `previous_status`; không tạo alias `SeatReleased`/`VoucherReleased` hoặc giả lập xác nhận hoàn tiền.

## 9. Recovery, retry và DLQ

1. Khi orchestrator khởi động, đọc các Saga `IN_PROGRESS`, `COMPENSATING`, `REFUND_PENDING`, `MANUAL_REVIEW` từ MongoDB.
2. Với state chưa có success event, kiểm tra Inbox/outbox và gửi lại command có cùng `commandId`; không tạo Saga mới.
3. Retry transient error tối đa 3-5 lần với backoff. Lỗi validation/business (`SEAT_ALREADY_LOCKED`, voucher hết hạn, amount mismatch) không retry vô hạn.
4. Mỗi queue có retry queue và DLQ riêng theo bounded context; DLQ message phải giữ nguyên `sagaId`, `eventId`, lỗi cuối và số lần retry.
5. `MANUAL_REVIEW` là trạng thái cần Admin/operations xử lý, đặc biệt refund gateway, mismatch payment, hoặc compensation không xác định được ownership.
6. Health/readiness phải cảnh báo độ dài queue, tuổi message lâu nhất, tỷ lệ retry/DLQ và Saga `MANUAL_REVIEW`.

## 10. Invariants bắt buộc để kiểm thử

- Không có hai Saga cùng sở hữu một Redis seat lock.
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
