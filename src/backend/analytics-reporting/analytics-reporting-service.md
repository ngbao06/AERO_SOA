# Cấu trúc Analytics & Reporting Service

[← Tổng quan dự án](../../../shared/docs/Folder_Structure.md) · [Mã nguồn](./)

Service Python/FastAPI phục vụ báo cáo. HTTP đọc dữ liệu tổng hợp qua repository MongoDB; consumer RabbitMQ cập nhật read models. `app/main.py` là điểm khởi tạo ứng dụng.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/analytics-reporting/`. Cây rút gọn lược bỏ dependencies, build output, cache và các file quản lý Git.

```text
analytics-reporting/
├── app/
│   ├── api/v1/
│   │   └── reports.py
│   ├── controllers/
│   │   └── report_controller.py
│   ├── messaging/
│   │   ├── connection.py
│   │   └── consumer.py
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   └── dependencies.py
│   ├── middlewares/
│   │   └── auth_middleware.py
│   ├── repositories/
│   │   └── mongo/
│   │       └── report_repository.py
│   ├── schemas/
│   │   ├── envelope.py
│   │   └── report.py
│   ├── services/
│   │   └── report_service.py
│   └── main.py
├── tests/
│   ├── analytics_api.http
│   └── test_reports.py
├── Dockerfile
├── requirements.txt
└── Aero_SOA_Analytics_Reporting.postman_collection.json
```

## Vai trò các thành phần

| Đường dẫn | Trách nhiệm / nội dung hiện có |
| --- | --- |
| `app/main.py` | Khởi tạo FastAPI, router, middleware, exception handlers và lifecycle consumer. |
| `app/api/v1/reports.py` | Router báo cáo. |
| `app/controllers/report_controller.py` | Nhận request báo cáo, gọi service và ánh xạ kết quả. |
| `app/services/report_service.py` | Use case báo cáo và phối hợp truy vấn. |
| `app/repositories/mongo/report_repository.py` | Truy vấn/cập nhật dữ liệu tổng hợp và snapshots trong MongoDB của service. |
| `app/schemas/envelope.py`, `app/schemas/report.py` | Response envelope và schemas báo cáo. |
| `app/messaging/consumer.py` | Thẩm định event, gọi service và chạy worker rebuild/reconcile. |
| `tests/analytics_api.http` | Các request HTTP kiểm thử báo cáo. |
| `Aero_SOA_Analytics_Reporting.postman_collection.json` | Bộ request Postman riêng. |

## Luồng xử lý

Nhánh HTTP: `app/main.py → app/api/v1/reports.py → app/controllers → app/services → app/repositories/mongo`.

Nhánh event: `app/messaging/consumer.py → app/services/report_service.py → app/repositories/mongo/report_repository.py`. Dữ liệu báo cáo được đọc từ persistence của Analytics, không truy vấn database của service khác. Metadata chuyến bay thiếu được đọc qua REST public của Flight Catalog.

## Ghi chú hiện trạng

Service có lifecycle MongoDB/RabbitMQ, middleware xác minh Bearer qua Identity và worker xử lý thật. `X-User-*` không cấp quyền. Các truy vấn/rebuild giới hạn tối đa 90 ngày; revenue/snapshots có `page`/`pageSize` và metadata phân trang. MongoDB tạo index khi khởi động, không tự xóa bản ghi trùng nếu unique index thất bại.

PaymentCompleted cập nhật doanh thu theo ngày UTC; BookingCreated liên kết TicketIssued để đếm ticketId riêng biệt theo chuyến. Journal `processed_events` lưu trước khi projection, có unique identity nghiệp vụ và version để worker cũ không ghi đè. Vé đến trước booking hoặc thiếu metadata được lưu pending rồi xử lý lại. Journal không có TTL vì còn là nguồn tính lại tổng và chống replay; cần checkpoint trước khi archive. Mỗi projection tính lại journal liên quan, chưa được đo kiểm tải lớn.

API rebuild publish job persistent có broker confirm; worker aggregate read models và upsert snapshot thật. Báo cáo theo hãng/tuyến có khoảng ngày trả `503` khi thiếu chiều dữ liệu, không sinh dữ liệu giả. Cấu hình `IDENTITY_VERIFY_URL`, `FLIGHT_CATALOG_URL` và `QUERY_TIMEOUT_MS` theo môi trường triển khai.

## Kiểm thử trong image

Từ thư mục gốc repo, build target kiểm thử:

```powershell
docker build --target test -t aero/analytics-reporting-service:review-test src/backend/analytics-reporting
docker run --rm --network aero-network --env-file src/backend/analytics-reporting/.env --env ANALYTICS_TEST_MONGO_URI --env ANALYTICS_TEST_RABBITMQ_URL --env ANALYTICS_TEST_ADMIN_TOKEN --env ANALYTICS_TEST_PASSENGER_TOKEN aero/analytics-reporting-service:review-test
```

Các biến test phải được cấu hình trong môi trường trước khi chạy: Mongo URI test-admin có quyền tạo/xóa database test, RabbitMQ URI nội bộ và access token ADMIN/PASSENGER thật do Identity cấp. Không ghi token vào file tracked/log. `.env` phải dùng hostname/cổng nội bộ Docker. Tests dùng MongoDB/RabbitMQ/Identity thật, database và queue có tên UUID riêng rồi được dọn; không mock database hoặc transport. Thiếu cấu hình sẽ skip các ca phụ thuộc, cần kiểm tra số skipped. Target production mặc định không chứa thư mục tests.

## Tài liệu liên quan

- [Reports API](../../../shared/docs/APIs.md)
- [Event contracts](../../../shared/contracts/events/saga-messages.json)
- [SRS](../../../shared/docs/SRS.md), [Database Design](../../../shared/docs/Database_Design.md) và [API specification](../../../shared/docs/APIs.md).
- [Docker Compose](../../../docker-compose.yml).
