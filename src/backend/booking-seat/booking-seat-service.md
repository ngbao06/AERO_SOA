# Cấu trúc Booking & Seat Service

[← Tổng quan dự án](../Folder_Structure.md) · [Mã nguồn](../../../src/backend/booking-seat-service/)

Service Java/Spring Boot quản lý booking, ghế và vé. Maven dùng `pom.xml` và wrapper `mvnw`/`mvnw.cmd`. Package gốc là `com.aerosoa.booking`.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/booking-seat-service/`. Cây lược bỏ dependencies, build output, cache và các file quản lý Git; giữ `.gitkeep` ở những nhánh chỉ là khung.

```text
booking-seat-service/
├── .mvn/
│   └── wrapper/
│       └── maven-wrapper.properties
├── src/
│   ├── main/
│   │   ├── java/com/aerosoa/booking/
│   │   │   ├── config/
│   │   │   │   ├── RedissonConfig.java
│   │   │   │   ├── SensitiveDataEncryptionService.java
│   │   │   │   └── TicketQrCodeService.java
│   │   │   ├── controller/
│   │   │   │   ├── ApiExceptionHandler.java
│   │   │   │   ├── BookingController.java
│   │   │   │   ├── SeatController.java
│   │   │   │   └── TicketController.java
│   │   │   ├── dto/
│   │   │   │   ├── request/
│   │   │   │   │   ├── BookingCancelRequest.java
│   │   │   │   │   ├── BookingCreateRequest.java
│   │   │   │   │   ├── BookingInitiateRequest.java
│   │   │   │   │   ├── LockSeatsRequest.java
│   │   │   │   │   ├── PassengerRequest.java
│   │   │   │   │   ├── TicketUpgradeRequest.java
│   │   │   │   │   └── TicketVerifyRequest.java
│   │   │   │   └── response/
│   │   │   │       ├── ApiResponse.java
│   │   │   │       ├── BookingInitiateResponse.java
│   │   │   │       ├── BookingPaymentResponse.java
│   │   │   │       ├── BookingResponse.java
│   │   │   │       ├── BookingStatusResponse.java
│   │   │   │       ├── PageResponse.java
│   │   │   │       ├── PnrTicketResponse.java
│   │   │   │       ├── SeatLockResponse.java
│   │   │   │       ├── SeatMapResponse.java
│   │   │   │       ├── SeatResponse.java
│   │   │   │       └── TicketResponse.java
│   │   │   ├── middleware/
│   │   │   │   └── RequestIdFilter.java
│   │   │   ├── model/
│   │   │   │   ├── entity/
│   │   │   │   │   ├── Booking.java
│   │   │   │   │   ├── SagaInstanceState.java
│   │   │   │   │   ├── Seat.java
│   │   │   │   │   └── Ticket.java
│   │   │   │   ├── enums/
│   │   │   │   │   ├── BookingStatus.java
│   │   │   │   │   ├── CabinClass.java
│   │   │   │   │   ├── SeatStatus.java
│   │   │   │   │   └── TicketStatus.java
│   │   │   │   └── repository/
│   │   │   │       ├── BookingRepository.java
│   │   │   │       ├── SagaInstanceStateRepository.java
│   │   │   │       ├── SeatRepository.java
│   │   │   │       └── TicketRepository.java
│   │   │   ├── service/
│   │   │   │   ├── BookingService.java
│   │   │   │   ├── SeatLockManager.java
│   │   │   │   ├── SeatService.java
│   │   │   │   └── TicketService.java
│   │   │   └── BookingSeatServiceApplication.java
│   │   └── resources/
│   │       ├── db/
│   │       │   └── migration/
│   │       │       └── seeder_data_booking_db.sql
│   │       └── application.yml
│   └── test/java/com/aerosoa/booking/
│       └── BookingSeatServiceApplicationTests.java
├── booking-seat-service.postman_collection.json
├── mvnw
├── mvnw.cmd
└── pom.xml
```

## Vai trò các thành phần

| Đường dẫn | Trách nhiệm / nội dung hiện có |
| --- | --- |
| `BookingSeatServiceApplication.java` | Điểm khởi động Spring Boot, dưới `src/main/java/com/aerosoa/booking/`. |
| `controller/` | Booking, Seat, Ticket REST controllers và `ApiExceptionHandler`. |
| `middleware/RequestIdFilter.java` | Filter gắn request ID. |
| `service/BookingService.java` | Use case booking và thao tác trạng thái Saga hiện có. |
| `service/SeatService.java`, `service/SeatLockManager.java` | Nghiệp vụ ghế và quản lý khóa. |
| `service/TicketService.java` | Use case vé, xác minh và nâng hạng. |
| `model/entity/` | Booking, Seat, Ticket và SagaInstanceState. |
| `model/enums/` | Trạng thái booking/ghế/vé và hạng khoang. |
| `model/repository/` | Repositories cho booking, ghế, vé và trạng thái Saga; hiện nằm dưới `model/`. |
| `dto/request/`, `dto/response/` | DTO input/output, phân trang và response envelope. |
| `config/` | Redisson cùng các lớp hỗ trợ mã hóa dữ liệu nhạy cảm và QR vé đang đặt tại đây. |
| `src/main/resources/application.yml` | Cấu hình runtime Spring Boot. |
| `src/main/resources/db/migration/seeder_data_booking_db.sql` | SQL seed đang đặt trong thư mục `db/migration/`. |
| `src/test/java/com/aerosoa/booking/` | Test Spring Boot hiện có. |
| `booking-seat-service.postman_collection.json` | Bộ request Postman riêng. |

## Luồng xử lý

`Spring Boot → middleware/RequestIdFilter → controller → service → model/repository → persistence/Redis`.

Các đường dẫn package trong bảng trên tương đối với `src/main/java/com/aerosoa/booking/`, trừ khi ghi rõ `src/` hoặc tên file ở gốc service.

## Ghi chú hiện trạng

Service có entity/repository trạng thái Saga và logic liên quan trong `BookingService`, nhưng chưa có các package riêng `service/saga/`, `events/` hoặc `grpc/client/` như cây kiến trúc cũ. Vai trò Saga orchestrator thuộc Booking theo đặc tả; sự hiện diện của model trạng thái không chứng minh toàn bộ luồng Saga đã được triển khai. Chưa có Dockerfile trong service.

Tài liệu phản ánh cấu trúc mã nguồn hiện có; quy tắc nghiệp vụ và hợp đồng tiếp tục theo đặc tả. Khi bổ sung hoặc di chuyển module, cập nhật cây và bảng vai trò tương ứng.

## Tài liệu liên quan

- [Booking API](../../../shared/contracts/booking_contract.yaml)
- [Saga flow](../../../shared/docs/Saga_Transaction_Flow.md)
- [SRS](../../../shared/docs/SRS.md), [Database Design](../../../shared/docs/Database_Design.md) và [API specification](../../../shared/docs/APIs.md).
- [Hạ tầng local](../../../infrastructure/docker-compose.yml) và [kiểm thử hệ thống](../../../test/README.md).
