# Cấu trúc Flight & Catalog Service

[← Tổng quan dự án](../Folder_Structure.md) · [Mã nguồn](../../../src/backend/flight-catalog-service/)

Service Go/Gin quản lý sân bay, hãng bay, tàu bay và chuyến bay. Điểm khởi động là `cmd/server/main.go`; dependencies được khai báo trong `go.mod`.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/flight-catalog-service/`. Cây lược bỏ dependencies, build output, cache và các file quản lý Git; giữ `.gitkeep` ở những nhánh chỉ là khung.

```text
flight-catalog-service/
├── cmd/
│   └── server/
│       └── main.go
├── internal/
│   ├── config/
│   │   ├── db.go
│   │   └── redis.go
│   ├── controller/
│   │   ├── airline/
│   │   │   └── controller.go
│   │   ├── airport/
│   │   │   └── controller.go
│   │   ├── flight/
│   │   │   └── controller.go
│   │   └── plane/
│   │       └── controller.go
│   ├── dto/
│   │   ├── request/
│   │   │   ├── airline.go
│   │   │   ├── airport.go
│   │   │   ├── flight.go
│   │   │   └── plane.go
│   │   └── response/
│   │       ├── envelope.go
│   │       └── flight.go
│   ├── events/
│   │   ├── consumer/
│   │   │   └── .gitkeep
│   │   └── publisher/
│   │       └── .gitkeep
│   ├── grpc/
│   │   ├── pb/
│   │   │   └── .gitkeep
│   │   └── server/
│   │       └── .gitkeep
│   ├── middleware/
│   │   ├── auth.go
│   │   ├── error_handler.go
│   │   └── request_id.go
│   ├── model/
│   │   └── model.go
│   ├── repository/
│   │   ├── postgres/
│   │   │   ├── airline.go
│   │   │   ├── airport.go
│   │   │   ├── flight.go
│   │   │   └── plane.go
│   │   └── redis/
│   │       └── cache.go
│   ├── router/
│   │   └── router.go
│   └── service/
│       ├── airline/
│       │   └── service.go
│       ├── airport/
│       │   └── service.go
│       ├── flight/
│       │   └── service.go
│       └── plane/
│           └── service.go
├── pkg/
│   └── .gitkeep
├── seeds/
│   └── seed.sql
├── test/
│   ├── airline_service_test.go
│   ├── airport_service_test.go
│   ├── auth_middleware_test.go
│   ├── cache_test.go
│   ├── flight_catalog_api_postman.json
│   ├── flight_catalog_api.http
│   ├── flight_service_test.go
│   ├── plane_service_test.go
│   └── TEST_RESULTS.md
├── go.mod
└── go.sum
```

## Vai trò các thành phần

| Đường dẫn | Trách nhiệm / nội dung hiện có |
| --- | --- |
| `cmd/server/main.go` | Khởi tạo kết nối và ghép repository, service, controller, router; chạy HTTP server. |
| `internal/router/` | Khai báo route Gin và gắn controller/middleware. |
| `internal/middleware/` | JWT/RBAC, request ID và xử lý lỗi HTTP. |
| `internal/controller/{airline,airport,plane,flight}/` | Nhận request cho từng nhóm tài nguyên, gọi service và trả response. |
| `internal/service/{airline,airport,plane,flight}/` | Nghiệp vụ theo nhóm tài nguyên; phối hợp persistence/cache. |
| `internal/repository/postgres/` | Truy cập dữ liệu danh mục và chuyến bay. |
| `internal/repository/redis/cache.go` | Adapter cache Redis. |
| `internal/model/model.go` | Mô hình dữ liệu của service. |
| `internal/dto/request/`, `internal/dto/response/` | DTO đầu vào, dữ liệu chuyến bay và response envelope. |
| `internal/config/` | Khởi tạo PostgreSQL và Redis. |
| `internal/grpc/`, `internal/events/` | Khung adapter gRPC và RabbitMQ; hiện chỉ chứa `.gitkeep`. |
| `pkg/` | Thư mục helper hiện chỉ chứa `.gitkeep`. |
| `seeds/seed.sql` | Dữ liệu mẫu riêng của service. |
| `test/` | Go tests cho service/middleware/cache, HTTP requests, Postman và kết quả kiểm thử. |

## Luồng xử lý

`cmd/server/main.go → internal/router → internal/middleware + internal/controller → internal/service → internal/repository/postgres hoặc redis`.

## Ghi chú hiện trạng

Các thư mục `internal/grpc/pb/`, `internal/grpc/server/`, `internal/events/publisher/` và `internal/events/consumer/` hiện chưa có mã triển khai. Không xem chúng là gRPC server hoặc event pipeline đã hoạt động. Trong cây hiện tại chưa có Dockerfile hay thư mục migrations riêng của service.

Tài liệu phản ánh cấu trúc mã nguồn hiện có; quy tắc nghiệp vụ và hợp đồng tiếp tục theo đặc tả. Khi bổ sung hoặc di chuyển module, cập nhật cây và bảng vai trò tương ứng.

## Tài liệu liên quan

- [Flight API](../../../shared/contracts/flight_contract.yaml)
- [Flight gRPC](../../../shared/contracts/flight_contract.proto)
- [SRS](../../../shared/docs/SRS.md), [Database Design](../../../shared/docs/Database_Design.md) và [API specification](../../../shared/docs/APIs.md).
- [Hạ tầng local](../../../infrastructure/docker-compose.yml) và [kiểm thử hệ thống](../../../test/README.md).
