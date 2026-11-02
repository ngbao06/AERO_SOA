# Cấu trúc Loyalty & Voucher Service

[← Tổng quan dự án](../../../shared/docs/Folder_Structure.md) · [Mã nguồn](./)

Service Python/FastAPI quản lý thành viên, điểm thưởng, hạng thành viên và voucher. `app/main.py` đăng ký routers, middleware và lifecycle kết nối.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/loyalty-voucher/`. Cây rút gọn lược bỏ dependencies, build output, cache và các file quản lý Git.

```text
loyalty-voucher/
├── app/
│   ├── api/
│   │   └── v1/
│   │       ├── loyalty.py
│   │       ├── tier_rules.py
│   │       └── vouchers.py
│   ├── controllers/
│   │   ├── loyalty_controller.py
│   │   ├── tier_rule_controller.py
│   │   └── voucher_controller.py
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   └── dependencies.py
│   ├── messaging/
│   │   ├── connection.py
│   │   ├── consumer.py
│   │   └── saga_handlers.py
│   ├── middlewares/
│   │   └── auth_middleware.py
│   ├── models/
│   │   └── postgres_models.py
│   ├── repositories/
│   │   ├── mongo/
│   │   │   └── loyalty_history_repository.py
│   │   └── postgres/
│   │       ├── loyalty_member_repository.py
│   │       └── voucher_repository.py
│   ├── schemas/
│   │   ├── envelope.py
│   │   ├── loyalty.py
│   │   ├── tier_rule.py
│   │   └── voucher.py
│   ├── services/
│   │   ├── loyalty_service.py
│   │   ├── tier_rule_service.py
│   │   └── voucher_service.py
│   └── main.py
├── tests/
│   ├── loyalty_api.http
│   ├── test_concurrency_real.py
│   ├── test_tier_rules.py
│   └── test_vouchers.py
├── scripts/migrations/001_command_receipts.sql
├── Dockerfile
├── requirements.txt
└── Aero_SOA_Loyalty_Voucher.postman_collection.json
```

## Vai trò các thành phần

| Đường dẫn | Trách nhiệm / nội dung hiện có |
| --- | --- |
| `app/main.py` | Khởi tạo FastAPI, exception handlers và lifecycle. |
| `app/api/v1/` | Routers loyalty, tier rules và vouchers. |
| `app/controllers/` | Controller tương ứng ba nhóm API. |
| `app/services/` | Nghiệp vụ loyalty, tier rules và voucher. |
| `app/core/dependencies.py` | Dependencies dùng trong request: user, quyền và request ID. |
| `app/models/postgres_models.py` | ORM models PostgreSQL. |
| `app/repositories/postgres/` | Repositories thành viên và voucher hiện có. |
| `app/repositories/mongo/loyalty_history_repository.py` | Persistence lịch sử loyalty. |
| `app/schemas/` | Pydantic schemas cho loyalty, tier rule, voucher và envelope. |
| `app/messaging/saga_handlers.py` | Handlers cho các thao tác Saga liên quan loyalty/voucher. |
| `tests/` | Tests tier rules/vouchers và file request HTTP. |
| `Aero_SOA_Loyalty_Voucher.postman_collection.json` | Bộ request Postman riêng. |

## Luồng xử lý

`app/main.py → app/api/v1 → app/controllers → app/services → app/repositories`.

Nhánh bất đồng bộ có handlers tại `app/messaging/saga_handlers.py`; tham khảo đặc tả Saga cho hợp đồng forward/compensation.

## Ghi chú hiện trạng

Service có cấu hình, database lifecycle, middleware xác minh Bearer qua Identity và RabbitMQ consumer. Không dùng header `X-User-*` để cấp quyền. RabbitMQ bind chủ động vào `aero.saga.commands`/`aero.saga.events`; vẫn nhận `flight.completed` từ exchange domain hiện có của Flight.

`AwardPointsCommand` lưu receipt cùng thay đổi số dư trong một transaction PostgreSQL; retry đồng bộ lại audit MongoDB và phát cùng kết quả, không cộng lại điểm. `FlightCompleted` chỉ có flightId/completedAt nên được lưu bền vững ở `loyalty_flight_events`, chờ dữ liệu vé/dặm/hạng ghế theo quyết định tích hợp hiện tại. Chưa tự tính điểm từ dữ liệu thiếu. Các thao tác voucher vẫn cần Outbox để bảo đảm toàn bộ khoảng commit PostgreSQL/MongoDB/broker khi process bị dừng.

Trước triển khai, chạy `scripts/migrations/001_command_receipts.sql` bằng tài khoản quản trị trên `loyalty_db` (điều chỉnh GRANT nếu đổi tên role). Cấu hình `INTERNAL_SERVICE_SECRET` riêng vào môi trường container; để trống thì xác thực bằng internal key bị vô hiệu hóa. Compose được giữ nguyên theo yêu cầu chủ dự án. `IDENTITY_VERIFY_URL` phải truy cập được Identity.

Voucher dùng một lần theo SRS. Chưa thêm minimum spend/usage_limit hoặc đổi response apply REST khi chưa có thay đổi hợp đồng nghiệp vụ. Số tiền giảm và cuối cùng của Saga được tính từ amountSnapshot Booking gửi.

## Kiểm thử trong image

Từ thư mục gốc repo, build target kiểm thử:

```powershell
docker build --target test -t aero/loyalty-voucher-service:review-test src/backend/loyalty-voucher
docker run --rm --network aero-network --env-file src/backend/loyalty-voucher/.env aero/loyalty-voucher-service:review-test
```

File env phải trỏ PostgreSQL, MongoDB, RabbitMQ tới hostname/cổng nội bộ Docker. Bộ unit test dùng mock để cô lập nghiệp vụ; `tests/test_concurrency_real.py` kiểm tra PostgreSQL thật, khóa và rollback. Đặt thêm `LOYALTY_REAL_INTEGRATION=1` và cung cấp MongoDB test-admin/RabbitMQ để chạy các ca Saga thật. Các ca này tạo database Mongo có tên UUID riêng, dọn dữ liệu test sau khi chạy; không chạy bằng credential production. Target production mặc định không chứa thư mục tests.

## Tài liệu liên quan

- [Saga flow](../../../shared/docs/Saga_Transaction_Flow.md)
- [SRS](../../../shared/docs/SRS.md), [Database Design](../../../shared/docs/Database_Design.md) và [API specification](../../../shared/docs/APIs.md).
- [Docker Compose](../../../docker-compose.yml).
