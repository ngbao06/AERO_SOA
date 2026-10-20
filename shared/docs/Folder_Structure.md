# AERO_SOA — Cấu trúc thư mục dự án

Tài liệu mô tả cấu trúc hiện có trong workspace. Mã nguồn ứng dụng nằm trong `src/`; hạ tầng, hợp đồng và tài liệu nằm ở các thư mục riêng tại gốc monorepo. Chi tiết nội bộ từng backend service được tách thành [tài liệu riêng](#tài-liệu-cấu-trúc-backend).

Cây dưới đây lược bỏ dependencies, build output, cache và cấu hình môi trường cục bộ.

## Cấu trúc tổng quan

```text
AERO_SOA/
├── .agents/skills/                     # Skills coding, backend-service, saga, ui-ux
├── .github/                            # Workflow và công cụ hỗ trợ nâng cấp Java
├── AGENTS.md                           # Quy tắc làm việc trong repository
├── README.md
├── .env.example                        # Mẫu cấu hình môi trường
├── .gitattributes
├── .gitignore
├── docker-compose.yml                  # File Compose tại gốc
├── src/                                # Mã nguồn ứng dụng
│   ├── frontend/
│   │   ├── web-client/                 # React/Vite: giao diện khách hàng
│   │   └── web-admin/                  # React/Vite: giao diện quản trị Admin
│   ├── gateway/
│   │   └── api-gateway/                # nginx.conf
│   └── backend/
│       ├── flight-catalog-service/     # Go/Gin
│       ├── booking-seat-service/       # Java/Spring Boot
│       ├── payment-service/            # PHP/Laravel
│       ├── loyalty-voucher-service/    # Python/FastAPI
│       ├── identity-notification-service/ # Node.js/Express
│       └── analytics-reporting-service/   # Python/FastAPI
├── shared/
│   ├── contracts/                     # OpenAPI, Protobuf, JSON Schema
│   │   ├── README.md
│   │   ├── flight_contract.yaml
│   │   ├── flight_contract.proto
│   │   ├── booking_contract.yaml
│   │   ├── payment_contract.yaml
│   │   ├── loyalty_contract.yaml
│   │   ├── identity_contract.yaml
│   │   └── events/                    # Envelope và hợp đồng Saga/events
│   └── docs/
│       ├── SRS.md
│       ├── APIs.md
│       ├── Database_Design.md
│       ├── Saga_Transaction_Flow.md
│       ├── PROJECT_PLAN.md
│       ├── Git_Commit_Convention.md
│       ├── Folder_Structure.md         # Tổng quan này
│       └── services/                   # Một tài liệu cho mỗi backend service
├── infrastructure/
│   ├── docker-compose.yml             # Gateway, PostgreSQL, MongoDB, Redis, RabbitMQ
│   ├── nginx/default.conf             # Cấu hình gateway được Compose hạ tầng mount
│   ├── message-broker/                # rabbitmq.conf, definitions.json
│   ├── init-db/                       # Schema, roles, quyền và runner seed
│   └── seed-data/                     # Dữ liệu mẫu PostgreSQL/MongoDB
└── test/                              # Bộ kiểm thử API xuyên hệ thống
    ├── 1-isolated-service/            # Postman collections cho từng service
    ├── 2-contract/                    # Kiểm tra schema/hợp đồng
    ├── 3-end-to-end/                  # Luồng Saga liên service
    ├── scripts/                       # Sinh/validate Postman và mock payment provider
    ├── AERO_SOA.postman_environment.json
    ├── TEST_MATRIX.md
    └── README.md
```

## Vai trò các khu vực

| Đường dẫn | Nội dung |
| --- | --- |
| `src/frontend/web-client/` | `src/api/`, `components/`, `pages/`, `stores/`, assets và cấu hình Vite. |
| `src/frontend/web-admin/` | React/Vite: giao diện quản trị (Dashboard, Lịch bay, Sân bay, Hãng bay, Máy bay, Saga Bookings, Vouchers, Tier rules, Phân quyền RBAC, Báo cáo). |
| `src/gateway/api-gateway/` | Cấu hình Nginx trong khu vực mã nguồn gateway. |
| `src/backend/` | Sáu bounded context; mỗi service quản lý dữ liệu của mình. |
| `shared/contracts/` | Hợp đồng API/event/gRPC dùng chung; không chứa business logic riêng của service. |
| `shared/docs/` | Đặc tả nghiệp vụ, API, dữ liệu, Saga và tài liệu cấu trúc. |
| `infrastructure/` | Hạ tầng local, cấu hình broker/gateway, khởi tạo database và dữ liệu mẫu. |
| `test/` | Kiểm thử API theo ba cấp; unit/integration tests nội bộ vẫn nằm trong từng service. |

Repository hiện có hai file Compose: [tại gốc](../../docker-compose.yml) và [trong infrastructure](../../infrastructure/docker-compose.yml). File trong `infrastructure/` cấu hình hạ tầng và mount `infrastructure/nginx/default.conf`; `src/gateway/api-gateway/nginx.conf` là một file cấu hình riêng. Khi chạy local, cần xác định file Compose đang dùng vì các đường dẫn mount được viết tương đối.

## Tài liệu cấu trúc backend

Mỗi tài liệu có cây thư mục, vai trò từng lớp, luồng xử lý và ghi chú về các phần còn thiếu hoặc chỉ là khung.

| Service | Mã nguồn | Tài liệu chi tiết |
| --- | --- | --- |
| Flight & Catalog | [flight-catalog-service](../../src/backend/flight-catalog-service/) | [Cấu trúc Flight](services/flight-catalog-service.md) |
| Booking & Seat | [booking-seat-service](../../src/backend/booking-seat-service/) | [Cấu trúc Booking](services/booking-seat-service.md) |
| Payment | [payment-service](../../src/backend/payment-service/) | [Cấu trúc Payment](services/payment-service.md) |
| Loyalty & Voucher | [loyalty-voucher-service](../../src/backend/loyalty-voucher-service/) | [Cấu trúc Loyalty](services/loyalty-voucher-service.md) |
| Identity & Notification | [identity-notification-service](../../src/backend/identity-notification-service/) | [Cấu trúc Identity](services/identity-notification-service.md) |
| Analytics & Reporting | [analytics-reporting-service](../../src/backend/analytics-reporting-service/) | [Cấu trúc Analytics](services/analytics-reporting-service.md) |

## Quy ước kiến trúc

Luồng phân lớp: `Transport/Controller/Handler → Application/Service → Repository → Database/External Infrastructure`. Tên thư mục thực tế khác nhau theo framework; xem bảng vai trò trong từng tài liệu service.

- Route/controller nhận request, xác thực và kiểm tra dữ liệu đầu vào, gọi service và ánh xạ response.
- Service xử lý nghiệp vụ, transaction và điều phối; Booking & Seat sở hữu Saga orchestration.
- Repository truy cập database/cache thuộc service; không truy vấn dữ liệu của service khác trực tiếp.
- DTO/schema mô tả dữ liệu giao tiếp; model/entity mô tả dữ liệu persistence.
- REST/gRPC phục vụ giao tiếp đồng bộ; RabbitMQ phục vụ giao tiếp bất đồng bộ.
- Cấu trúc hiện tại không đồng nghĩa mọi tích hợp đã hoàn thành. Các thư mục khung và file được tham chiếu nhưng chưa có được ghi trong tài liệu từng service.

Quy tắc nghiệp vụ, API, persistence và Saga vẫn theo [SRS](SRS.md), [APIs](APIs.md), [Database Design](Database_Design.md), [Saga Transaction Flow](Saga_Transaction_Flow.md) và [shared contracts](../contracts/README.md).
