# Cấu trúc Payment Service

[← Tổng quan dự án](../Folder_Structure.md) · [Mã nguồn](../../../src/backend/payment-service/)

Service PHP/Laravel xử lý payment, giao tiếp payment gateway và hoàn tiền. Dependencies nằm trong `composer.json`/`composer.lock`; bootstrap hiện có là `bootstrap/app.php`.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/payment-service/`. Cây lược bỏ dependencies, build output, cache và các file quản lý Git; giữ `.gitkeep` ở những nhánh chỉ là khung.

```text
payment-service/
├── app/
│   ├── Enums/
│   │   ├── RefundStatus.php
│   │   ├── TransactionStatus.php
│   │   └── TransactionType.php
│   ├── Exceptions/
│   │   ├── ApiException.php
│   │   ├── BusinessRuleViolationException.php
│   │   ├── IdempotencyConflictException.php
│   │   ├── InvalidSignatureException.php
│   │   ├── InvalidStatusTransitionException.php
│   │   └── ResourceNotFoundException.php
│   ├── Http/
│   │   ├── Controllers/
│   │   │   └── Api/
│   │   │       └── V1/
│   │   │           └── PaymentController.php
│   │   ├── Middleware/
│   │   │   ├── EnsureIdempotency.php
│   │   │   ├── RequireAdminRole.php
│   │   │   └── VerifyJwtToken.php
│   │   ├── Requests/
│   │   │   ├── CreatePaymentRequest.php
│   │   │   └── RefundPaymentRequest.php
│   │   └── Resources/
│   │       ├── BookingPaymentResource.php
│   │       ├── CancelPaymentResource.php
│   │       ├── CreatePaymentResource.php
│   │       ├── PaymentDetailResource.php
│   │       └── PaymentResource.php
│   ├── Models/
│   │   ├── Payment.php
│   │   ├── PaymentTransaction.php
│   │   └── Refund.php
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
│       └── Payment/
│           ├── Gateways/
│           │   ├── GatewayFactory.php
│           │   ├── MockGateway.php
│           │   ├── MoMoGateway.php
│           │   ├── PaymentGatewayInterface.php
│           │   └── VNPayGateway.php
│           └── PaymentService.php
├── bootstrap/
│   └── app.php
├── config/
│   ├── database.php
│   ├── payment.php
│   └── services.php
├── routes/
│   ├── api.php
│   └── web.php
├── tests/
│   ├── Feature/
│   │   └── PaymentApiTest.php
│   ├── Unit/
│   │   ├── BookingServiceClientTest.php
│   │   ├── MoMoGatewayTest.php
│   │   └── VNPayGatewayTest.php
│   └── TestCase.php
├── .env.example
├── composer.json
├── composer.lock
├── payment-service.http
└── payment-service.postman_collection.json
```

## Vai trò các thành phần

| Đường dẫn | Trách nhiệm / nội dung hiện có |
| --- | --- |
| `routes/api.php`, `routes/web.php` | Đăng ký HTTP routes. |
| `bootstrap/app.php` | Cấu hình ứng dụng Laravel, routing và xử lý exception. |
| `app/Http/Controllers/Api/V1/PaymentController.php` | HTTP adapter cho use case thanh toán. |
| `app/Http/Middleware/` | JWT, quyền Admin và idempotency. |
| `app/Http/Requests/` | Validation cho tạo payment và refund. |
| `app/Http/Resources/` | Ánh xạ dữ liệu payment sang response. |
| `app/Services/Payment/PaymentService.php` | Nghiệp vụ payment/refund và phối hợp gateway/repository. |
| `app/Services/Payment/Gateways/` | Interface, factory và adapters Mock, MoMo, VNPay. |
| `app/Services/Booking/BookingServiceClient.php` | Adapter gọi Booking qua API; không truy cập database của Booking. |
| `app/Repositories/Contracts/` | Interfaces persistence payment và idempotency. |
| `app/Repositories/Postgres/`, `app/Repositories/Redis/` | Adapter dữ liệu payment và idempotency. |
| `app/Models/`, `app/Enums/` | Models Payment, PaymentTransaction, Refund và enums hiện có. |
| `app/Exceptions/` | Các exception nghiệp vụ và lỗi API. |
| `app/Providers/AppServiceProvider.php` | Đăng ký dependency bindings. |
| `config/` | Cấu hình database, payment và dịch vụ ngoài. |
| `tests/Feature/`, `tests/Unit/` | Test API payment, Booking client và adapters MoMo/VNPay. |
| `.env.example`, `payment-service.http`, `payment-service.postman_collection.json` | Mẫu cấu hình và request kiểm thử. |

## Luồng xử lý

`routes → app/Http/Middleware → PaymentController + Requests → PaymentService → Repositories / BookingServiceClient / Gateways → Resources`.

## Ghi chú hiện trạng

Trong cây hiện tại chưa có `artisan`, `public/index.php`, `database/`, `phpunit.xml` hay Dockerfile. `bootstrap/app.php` còn tham chiếu `routes/console.php` nhưng file này chưa có. Các thư mục `app/Events/`, `app/Listeners/` và `app/Services/Saga/` trong tài liệu cũ cũng chưa hiện diện; không mô tả chúng là tích hợp đã hoàn thành.

Tài liệu phản ánh cấu trúc mã nguồn hiện có; quy tắc nghiệp vụ và hợp đồng tiếp tục theo đặc tả. Khi bổ sung hoặc di chuyển module, cập nhật cây và bảng vai trò tương ứng.

## Tài liệu liên quan

- [Payment API](../../contracts/payment_contract.yaml)
- [SRS](../SRS.md), [Database Design](../Database_Design.md) và [API specification](../APIs.md).
- [Hạ tầng local](../../../infrastructure/docker-compose.yml) và [kiểm thử hệ thống](../../../test/README.md).
