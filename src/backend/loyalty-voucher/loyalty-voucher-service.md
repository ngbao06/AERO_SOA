# Cấu trúc Loyalty & Voucher Service

[← Tổng quan dự án](../Folder_Structure.md) · [Mã nguồn](../../../src/backend/loyalty-voucher-service/)

Service Python/FastAPI quản lý thành viên, điểm thưởng, hạng thành viên và voucher. `app/main.py` đăng ký routers, middleware và lifecycle kết nối.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/loyalty-voucher-service/`. Cây lược bỏ dependencies, build output, cache và các file quản lý Git; giữ `.gitkeep` ở những nhánh chỉ là khung.

```text
loyalty-voucher-service/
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
│   │   └── dependencies.py
│   ├── messaging/
│   │   └── saga_handlers.py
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
│   ├── test_tier_rules.py
│   └── test_vouchers.py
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

Hiện chưa có `requirements.txt`, Dockerfile, `app/core/config.py`, `app/core/database.py`, `app/middlewares/`, `app/messaging/connection.py` và `app/messaging/consumer.py`, dù một số module này được mã nguồn tham chiếu. Không xem cây hiện tại là bộ khởi động service đầy đủ. Không thêm các thư mục/mô-đun còn thiếu vào cây như thể đã tồn tại.

Tài liệu phản ánh cấu trúc mã nguồn hiện có; quy tắc nghiệp vụ và hợp đồng tiếp tục theo đặc tả. Khi bổ sung hoặc di chuyển module, cập nhật cây và bảng vai trò tương ứng.

## Tài liệu liên quan

- [Loyalty API](../../contracts/loyalty_contract.yaml)
- [Saga flow](../Saga_Transaction_Flow.md)
- [SRS](../SRS.md), [Database Design](../Database_Design.md) và [API specification](../APIs.md).
- [Hạ tầng local](../../../infrastructure/docker-compose.yml) và [kiểm thử hệ thống](../../../test/README.md).
