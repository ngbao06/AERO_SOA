# Báo cáo Giữa kỳ — Hệ thống RESTful API, CRUD, Swagger UI & Cơ sở dữ liệu

Thư mục riêng cho **Báo cáo Giữa kỳ**, tách biệt khỏi `report/` (báo cáo cuối kỳ toàn hệ thống).

## Phạm vi nội dung

Tập trung vào:
- Danh sách từng **RESTful API / CRUD** của 6 microservice trên mã nguồn hiện tại (`main`), giải thích chức năng và **các mã lỗi thường gặp** của từng API.
- **Swagger UI / OpenAPI** (`shared/contracts/*.yaml` và `/docs` trên FastAPI) để tài liệu hóa và kiểm thử Happy Case / Error Case.
- **Thiết kế Cơ sở dữ liệu chi tiết (Database-per-Service):** bảng/collection, cột chính, kiểu dữ liệu, khóa chính/ngoại, ràng buộc (`CHECK`/`UNIQUE`), index và sơ đồ ERD cho `identity_db`, `flight_db`, `booking_db`, `payment_db`, `loyalty_db` (PostgreSQL) và `reporting_mongo` (MongoDB).

Không bao gồm trong phạm vi này: API Gateway (Nginx), gRPC, RabbitMQ Saga, CQRS và hệ thống giám sát.

## Cấu trúc thư mục

- `REPORT2.md` — Nội dung báo cáo chi tiết (API + Lỗi + Swagger UI + Database/ERD).
- `images/` — Lưu ảnh chụp màn hình Swagger UI / Postman / Database khi bổ sung minh chứng.
