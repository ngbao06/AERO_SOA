# Cấu trúc Analytics & Reporting Service

[← Tổng quan dự án](../Folder_Structure.md) · [Mã nguồn](../../../src/backend/analytics-reporting-service/)

Service Python/FastAPI phục vụ báo cáo. HTTP đọc dữ liệu tổng hợp qua repository MongoDB; consumer RabbitMQ cập nhật read models. `app/main.py` là điểm khởi tạo ứng dụng.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/analytics-reporting-service/`. Cây lược bỏ dependencies, build output, cache và các file quản lý Git; giữ `.gitkeep` ở những nhánh chỉ là khung.

```text
analytics-reporting-service/
├── app/
│   ├── api/v1/
│   │   └── reports.py
│   ├── controllers/
│   │   └── report_controller.py
│   ├── messaging/
│   │   └── consumer.py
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
│   └── analytics_api.http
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
| `app/messaging/consumer.py` | Nhận event và gọi repository cập nhật read models. |
| `tests/analytics_api.http` | Các request HTTP kiểm thử báo cáo. |
| `Aero_SOA_Analytics_Reporting.postman_collection.json` | Bộ request Postman riêng. |

## Luồng xử lý

Nhánh HTTP: `app/main.py → app/api/v1/reports.py → app/controllers → app/services → app/repositories/mongo`.

Nhánh event hiện tại: `app/messaging/consumer.py → app/repositories/mongo/report_repository.py`. Dữ liệu báo cáo được đọc từ persistence của Analytics, theo nguyên tắc không truy vấn database của service khác.

## Ghi chú hiện trạng

Trong cây hiện tại chưa có `requirements.txt`, Dockerfile, `app/core/`, `app/middlewares/` hoặc `app/messaging/connection.py`, dù `app/main.py` và các module khác có import những thành phần này. `tests/` hiện có request HTTP, chưa có Python test tự động. Consumer có các ghi chú FIXME về deduplication/read models; không coi toàn bộ pipeline báo cáo là đã hoàn thiện.

Tài liệu phản ánh cấu trúc mã nguồn hiện có; quy tắc nghiệp vụ và hợp đồng tiếp tục theo đặc tả. Khi bổ sung hoặc di chuyển module, cập nhật cây và bảng vai trò tương ứng.

## Tài liệu liên quan

- [Reports API](../../../shared/docs/APIs.md)
- [Event contracts](../../../shared/contracts/events/saga-messages.json)
- [SRS](../../../shared/docs/SRS.md), [Database Design](../../../shared/docs/Database_Design.md) và [API specification](../../../shared/docs/APIs.md).
- [Hạ tầng local](../../../infrastructure/docker-compose.yml) và [kiểm thử hệ thống](../../../test/README.md).
