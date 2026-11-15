# Cấu trúc Payment Service

[← Tổng quan dự án](../../shared/docs/Folder_Structure.md) · [Mã nguồn](./)

Service PHP/Laravel xử lý payment, giao tiếp payment gateway (VNPay, MoMo, Bank Transfer), bồi hoàn (refund), và tham gia vào luồng giao dịch phân tán Saga Orchestration qua RabbitMQ.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/payment/`.

```text
payment/
├── app/
│   ├── Console/
│   │   └── Commands/
│   │       ├── ConsumePaymentCommandsCommand.php
│   │       ├── ExpirePaymentsCommand.php
│   │       └── PublishOutboxCommand.php
│   ├── Enums/
│   │   ├── PaymentMethod.php
│   │   ├── PaymentStatus.php
│   │   ├── RefundStatus.php
│   │   ├── TransactionStatus.php
│   │   └── TransactionType.php
│   ├── Exceptions/
│   │   ├── ApiException.php
│   │   ├── BusinessRuleViolationException.php
│   │   ├── ForbiddenException.php
│   │   ├── IdempotencyConflictException.php
│   │   ├── InvalidSignatureException.php
│   │   ├── InvalidStatusTransitionException.php
│   │   └── ResourceNotFoundException.php
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── Controller.php
│   │   │   └── Api/
│   │   │       └── V1/
│   │   │           └── PaymentController.php
│   │   ├── Middleware/
│   │   │   ├── EnsureIdempotency.php
│   │   │   ├── EnsureRequestIdHeader.php
│   │   │   ├── RequireAdminRole.php
│   │   │   └── VerifyJwtToken.php
│   │   ├── Requests/
│   │   │   ├── CreatePaymentRequest.php
│   │   │   └── RefundPaymentRequest.php
│   │   ├── Resources/
│   │   │   ├── BookingPaymentResource.php
│   │   │   ├── CancelPaymentResource.php
│   │   │   ├── CreatePaymentResource.php
│   │   │   ├── PaymentDetailResource.php
│   │   │   └── PaymentResource.php
│   │   └── Responses/
│   │       └── ApiResponse.php
│   ├── Models/
│   │   ├── OutboxEvent.php
│   │   ├── Payment.php
│   │   ├── PaymentTransaction.php
│   │   ├── Refund.php
│   │   └── User.php
│   ├── Providers/
│   │   └── AppServiceProvider.php
│   ├── Repositories/
│   │   ├── Contracts/
│   │   │   ├── IdempotencyRepositoryInterface.php
│   │   │   └── PaymentRepositoryInterface.php
│   │   ├── Postgres/
│   │   │   └── PaymentRepository.php
│   │   └── Redis/
│   │       └── IdempotencyRepository.php
│   └── Services/
│       ├── Booking/
│       │   └── BookingServiceClient.php
│       ├── Event/
│       │   └── OutboxService.php
│       ├── Payment/
│       │   ├── Gateways/
│       │   │   ├── BankTransferGateway.php
│       │   │   ├── GatewayFactory.php
│       │   │   ├── MockGateway.php
│       │   │   ├── MoMoGateway.php
│       │   │   ├── PaymentGatewayInterface.php
│       │   │   └── VNPayGateway.php
│       │   ├── PaymentService.php
│       │   └── RefundHandler.php
│       ├── RabbitMQ/
│       │   ├── FakeRabbitMQService.php
│       │   ├── RabbitMQService.php
│       │   └── RabbitMQServiceInterface.php
│       └── Saga/
│           ├── CancelPaymentCommandHandler.php
│           ├── InitiatePaymentCommandHandler.php
│           ├── RefundHandler.php
│           └── RefundPaymentCommandHandler.php
├── bootstrap/
│   └── app.php
├── config/
│   ├── database.php
│   ├── payment.php
│   └── services.php
├── docker/
│   └── nginx.conf
├── routes/
│   ├── api.php
│   ├── console.php
│   └── web.php
├── tests/
│   ├── Feature/
│   │   ├── PaymentApiTest.php
│   │   ├── PaymentCommandConsumerTest.php
│   │   └── SandboxIntegrationTest.php
│   ├── Unit/
│   │   ├── BookingServiceClientTest.php
│   │   ├── InitiatePaymentCommandHandlerTest.php
│   │   ├── MoMoGatewayTest.php
│   │   ├── PaymentCompletedEventTest.php
│   │   ├── RefundHandlerTest.php
│   │   └── VNPayGatewayTest.php
│   └── TestCase.php
├── .env.example
├── composer.json
├── composer.lock
├── Dockerfile
├── payment-service.http
└── payment-service.postman_collection.json
```

## Vai trò các thành phần (Sprint 5 & Sprint 6)

| Đường dẫn | Trách nhiệm / nội dung |
| --- | --- |
| `app/Console/Commands/ConsumePaymentCommandsCommand.php` | Artisan consumer command `payments:consume-commands` lắng nghe queue `payment.commands.queue` (`InitiatePaymentCommand`, `CancelPaymentCommand`, `RefundPaymentCommand`). |
| `app/Services/Saga/InitiatePaymentCommandHandler.php` | Xử lý `InitiatePaymentCommand` từ Saga Orchestrator: xác thực schema Envelope/Payload, kiểm tra Idempotency Redis/DB, tạo phiên thanh toán `PROCESSING`, sinh URL redirect và ghi nhận `payment_transactions` liên kết `saga_id` và `booking_id`. |
| `app/Services/Payment/RefundHandler.php` | Xử lý bồi hoàn Saga (`RefundPaymentCommand`, `CancelPaymentCommand`): gọi API Refund của cổng thanh toán (VNPay/MoMo Sandbox, Bank Transfer, Mock), ghi nhận bản ghi bảng `refunds` (`id`/`refund_id`, `payment_id`, `amount`, `reason`, `provider_refund_id`, `status`), cập nhật `payments` sang `REFUNDED` (hoặc `CANCELLED`), và phát sự kiện `PaymentRefunded` qua `OutboxService`. |
| `app/Services/RabbitMQ/` | Giao tiếp message broker (`RabbitMQServiceInterface`, `RabbitMQService` hỗ trợ `ext-amqp`, `php-amqplib`, socket), kèm `FakeRabbitMQService` phục vụ kiểm thử in-memory. |
| `app/Services/Event/OutboxService.php` | Ghi nhận transactional outbox và xuất bản các domain event `PaymentCompleted`, `PaymentFailed`, `PaymentExpired`, `PaymentRefunded` theo chuẩn schema `saga-messages.json`. |
| `app/Models/PaymentTransaction.php` | Entity giao dịch, cung cấp accessors `saga_id` và `booking_id` trích xuất từ `raw_response`. |
| `app/Services/Payment/PaymentService.php` | Nghiệp vụ thanh toán, hoàn tiền, tiếp nhận và xử lý callback IPN (VNPay, MoMo, Bank Transfer, Mock), kích hoạt xuất bản domain event. |
| `app/Services/Payment/ReconciliationService.php` | Module đối soát thanh toán (Reconciliation) giữa Payment DB và cổng thanh toán (VNPay `querydr`, MoMo `query`, đối soát theo lô `providerRecords`), tự động khôi phục IPN bị sót (`PROCESSING` -> `COMPLETED`) hoặc tự động hoàn tiền bồi hoàn khi cổng thu tiền trễ sau khi phiên đã hủy/hết hạn (`CANCELLED`/`FAILED` -> `REFUNDED`), và tổng hợp báo cáo dòng tiền Admin (`GET /api/v1/admin/payments/summary`). |
| `app/Console/Commands/ReconcilePaymentsCommand.php` | Artisan command `payments:reconcile` thực thi đối soát thanh toán định kỳ trong background worker. |
| `app/Services/Security/SensitiveDataMasker.php` | Bộ lọc bảo mật thông tin tài chính & PII: tự động che giấu chữ ký số (`vnp_SecureHash`, `signature`), khóa bí mật (`accessKey`, `secretKey`, `token`, `cvv`, `otp`), số thẻ/tài khoản ngân hàng (PAN 4 số đầu/cuối), và thông tin cá nhân khách hàng (`email`, `phone`, `identityDocument`, `fullName`) trong `payment_transactions.raw_response` và log hệ thống. |
| `app/Logging/SanitizeLogProcessor.php` | Monolog Processor / Laravel Tap tích hợp vào toàn bộ kênh log (`config/logging.php`) đảm bảo log hệ thống thanh toán đạt chuẩn bảo mật thông tin tài chính. |
| `Dockerfile`, `docker/opcache.ini`, `docker/supervisord.conf`, `docker/entrypoint.sh` | Cấu hình container PHP-FPM + OPcache (`opcache` + `pcntl` + JIT), biên dịch sẵn `php artisan config:cache` & `php artisan route:cache`, và Supervisor/self-healing daemon tự khởi động lại worker RabbitMQ khi gặp sự cố. |
| `config/payment.php` | Cấu hình cổng thanh toán sandbox, JWT và RabbitMQ (đồng bộ cả 2 cặp exchange `aero.events` / `aero.saga.events` và `aero.commands` / `aero.saga.commands`, queue `payment.commands.queue`, DLX `aero.dlx`). |

## Luồng Saga trong Sprint 5 & Sprint 6

### 1. Chiều thuận (Forward Command)
1. Booking Service (Orchestrator) phát `InitiatePaymentCommand` lên exchange `aero.commands` (routing key `payment.command.*`).
2. Queue `payment.commands.queue` tiếp nhận command.
3. Command `php artisan payments:consume-commands` (hoặc daemon worker) tiêu thụ message:
   - Xác thực Envelope: `commandId`, `sagaId`, `correlationId`, `eventType == 'InitiatePaymentCommand'`.
   - Kiểm tra Idempotent (Redis `idempotency:saga:{sagaId}` và DB `payments.idempotency_key`): nếu đã xử lý thì trả về phiên hiện có, không tạo 2 transaction thanh toán trùng.
   - Tạo bản ghi `payments` trạng thái `PROCESSING`.
   - Tạo bản ghi `payment_transactions` trạng thái `PENDING` lưu vết `sagaId`, `bookingId`, `checkoutUrl`.
   - Lưu ánh xạ `payment:saga:{paymentId}` trên Redis.
   - Phản hồi ACK cho RabbitMQ.

### 2. Tiếp nhận IPN và Phát sự kiện (Webhook & Event Publishing)
1. Cổng thanh toán gửi IPN callback tới endpoint `/api/v1/payments/vnpay-ipn` hoặc `/momo-ipn` hoặc `/providers/{provider}/callback`.
2. `PaymentController` và `PaymentService::processWebhook` xác thực chữ ký bảo mật (HMAC SHA512/SHA256).
3. Kiểm tra tính toàn vẹn: trùng lặp (deduplication), hết hạn (expired), sai khớp số tiền.
4. Cập nhật trạng thái `payments` thành `COMPLETED` (hoặc `FAILED`).
5. Ghi nhận bản ghi `payment_transactions` thành công kèm `sagaId` và `bookingId`.
6. `OutboxService` lưu domain event vào bảng `outbox_events` và phát trực tiếp event `PaymentCompleted` lên RabbitMQ exchange `aero.events` (routing key `payment.completed`) chứa chính xác `sagaId`, `bookingId`, `paymentId`, `amount`, `transactionReference`.
7. Booking Service tiêu thụ `PaymentCompleted` để tiếp tục bước xuất vé `IssueTicketsCommand`.

### 3. Chiều bồi hoàn (Compensation / Rollback - Sprint 6)
1. Khi bước xuất vé lỗi (`TicketIssueFailed`) hoặc phiên đặt chỗ bị hủy/hết hạn, Orchestrator phát `RefundPaymentCommand` hoặc `CancelPaymentCommand` tới queue `payment.commands.queue`.
2. `ConsumePaymentCommandsCommand` điều phối command sang `RefundHandler`:
   - Xác thực chặt chẽ Envelope (`commandId`, `sagaId`, `correlationId`) và Payload (`paymentId`, `bookingId`, `reason`), kiểm tra khớp chủ sở hữu `booking_id` và tính toàn vẹn số tiền hoàn từ bản ghi gốc.
   - Kiểm tra Idempotency trên Redis (`saga-refund:{sagaId}:{paymentId}`) và khóa dòng dữ liệu (`SELECT ... FOR UPDATE`) tránh hoàn tiền trùng lặp.
   - Gọi API Refund của cổng VNPay/MoMo Sandbox (hoặc Bank Transfer / Mock).
   - Ghi nhận bản ghi vào bảng `refunds` (`id`/`refund_id`, `payment_id`, `amount`, `reason`, `status`, `provider_refund_id`) và `payment_transactions` (`type = REFUND`, `status = SUCCESS`).
   - Cập nhật trạng thái `payments` sang `REFUNDED` (hoặc `CANCELLED` nếu phiên đang `PROCESSING`).
   - Ghi nhận và phát sự kiện `PaymentRefunded` (routing key `payment.refunded`) qua `OutboxService` để thông báo cho Orchestrator.

### 4. Tối ưu hóa Hiệu năng, Worker Supervisor & Bảo mật Log Tài chính (Sprint 7)
1. **Tối ưu `Dockerfile` PHP-FPM + OPcache & Cache Laravel:**
   - Cài đặt extension `opcache` (kèm JIT `1255` trong `docker/opcache.ini`), `pcntl`, và ẩn thông tin phiên bản PHP (`expose_php=Off`, `display_errors=Off`).
   - Toàn bộ route trong `routes/api.php` và `routes/web.php` chuyển sang Controller action để tương thích 100% với `php artisan route:cache` và `php artisan config:cache`.
2. **Worker RabbitMQ chạy ngầm tự phục hồi (Supervisor & Self-Healing Daemon):**
   - Cấu hình `docker/supervisord.conf` quản lý tiến trình `payment-commands-worker` (`autorestart=true`, `startretries=15`, `stopsignal=TERM`) và `payment-maintenance-loop` (`payments:expire`, `payments:publish-outbox`).
   - `ConsumePaymentCommandsCommand` và `docker/entrypoint.sh` tự động bắt lỗi kết nối tạm thời và tự khởi động lại worker khi gặp sự cố.
3. **Bảo mật thông tin tài chính trong Log giao dịch (`SensitiveDataMasker` & `SanitizeLogProcessor`):**
   - Tự động che giấu (`[REDACTED]` hoặc mask PAN/PII) đối với chữ ký bảo mật (`signature`, `vnp_SecureHash`, `X-Provider-Signature`), khóa API (`accessKey`, `secretKey`, `token`, `cvv`, `otp`), số thẻ/tài khoản ngân hàng (`9704***********2198`), và thông tin khách hàng (`email`, `phone`, `identityDocument`, `fullName`) trong cả bảng `payment_transactions.raw_response` lẫn Monolog application logs.

### 5. Đối soát Thanh toán (Reconciliation), Xử lý Webhook Trễ/Trùng 5 Lần & Báo cáo Dòng tiền Admin (Sprint 8)
1. **Module Đối soát Thanh toán (`ReconciliationService` & `php artisan payments:reconcile`):**
   - Hỗ trợ tra cứu trạng thái giao dịch trực tiếp từ cổng thanh toán (`VNPayGateway::queryTransaction` qua `querydr`, `MoMoGateway::queryTransaction` qua `/v2/gateway/api/query`) và đối soát theo lô bảng kê (`POST /api/v1/admin/payments/reconcile`).
   - Tự động xử lý các sai lệch:
     - **Sót IPN (`PROCESSING` tại DB nhưng `COMPLETED` tại cổng):** Khôi phục sang `COMPLETED` và phát event `PaymentCompleted`.
     - **Thu tiền trễ trên phiên đã hủy/hết hạn (`CANCELLED`/`FAILED` tại DB nhưng `COMPLETED` tại cổng - RSK-05):** Tự động gọi API Refund của cổng thanh toán, ghi bảng `refunds`, chuyển trạng thái sang `REFUNDED` và phát `PaymentRefunded`.
     - **Sai lệch số tiền (`AMOUNT_MISMATCH`) hoặc thiếu giao dịch (`MISSING_IN_DB`):** Ghi nhận vào danh sách `discrepancies` để cảnh báo.
2. **Xử lý triệt để Webhook gửi trễ hoặc lặp nhiều lần (Duplicate 5x -> Idempotent):**
   - Khi cổng thanh toán gửi lặp 5 lần cùng một IPN/Webhook, chỉ duy nhất lần đầu tiên cập nhật trạng thái và phát sự kiện; 4 lần tiếp theo trả về kết quả idempotent (`duplicate: true` / `RspCode: '02'` / `resultCode: 0`) mà không sinh thêm transaction hay event trùng.
   - Khi Webhook thành công gửi trễ sau khi phiên đã `CANCELLED`/`FAILED`, hệ thống ghi nhận duy nhất 1 bản ghi audit `lateWebhook = true` để `ReconciliationService` tự động hoàn tiền.
3. **API Báo cáo Dòng tiền (`GET /api/v1/admin/payments/summary`):**
   - Yêu cầu xác thực JWT với role `ADMIN` (`VerifyJwtToken` + `RequireAdminRole`).
   - Trả về tổng dòng tiền thu vào (`grossAmount`/`inflow`), hoàn tiền (`refundedAmount`/`outflow`), doanh thu ròng (`netRevenue`/`netCashflow`), tỷ lệ thành công (`successRate`), và phân tích chi tiết theo trạng thái (`byStatus`) cũng như phương thức thanh toán (`byMethod`).

## Tài liệu liên quan

- [Saga Transaction Flow](../../shared/docs/Saga_Transaction_Flow.md)
- [Saga Messages JSON Schema](../../shared/contracts/events/saga-messages.json)
- [Payment Contract](../../shared/contracts/payment_contract.yaml)
- [Kế hoạch dự án Sprint 5, Sprint 6, Sprint 7 & Sprint 8](../../shared/docs/PROJECT_PLAN.md)
