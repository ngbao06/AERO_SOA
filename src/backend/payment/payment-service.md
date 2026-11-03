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
| `config/payment.php` | Cấu hình cổng thanh toán sandbox và RabbitMQ (đồng bộ cả 2 cặp exchange `aero.events` / `aero.saga.events` và `aero.commands` / `aero.saga.commands`, queue `payment.commands.queue`, DLX `aero.dlx`). |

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

## Tài liệu liên quan

- [Saga Transaction Flow](../../shared/docs/Saga_Transaction_Flow.md)
- [Saga Messages JSON Schema](../../shared/contracts/events/saga-messages.json)
- [Payment Contract](../../shared/contracts/payment_contract.yaml)
- [Kế hoạch dự án Sprint 5 & Sprint 6](../../shared/docs/PROJECT_PLAN.md)
