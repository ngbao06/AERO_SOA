# AERO_SOA — Postman API Test Suite

Bộ kiểm thử được tổ chức theo chiến lược 3 tầng và bám theo:

- `shared/docs/SRS.md`
- `shared/docs/APIs.md`
- `shared/docs/Saga_Transaction_Flow.md`
- schema và seed trong `infrastructure/init-db/`, `infrastructure/seed-data/`

Danh sách đầy đủ 172 kịch bản nằm trong [TEST_MATRIX.md](./TEST_MATRIX.md).

## Cấu trúc

```text
test/
├── AERO_SOA.postman_environment.json
├── TEST_MATRIX.md
├── 1-isolated-service/        # 6 collection theo service/domain
├── 2-contract/                # JSON Schema contract tests
├── 3-end-to-end/              # Saga happy path và compensation
└── scripts/                   # Generator và static validator
```

## Dữ liệu và biến môi trường

- `baseUrl`: API Gateway, mặc định `http://localhost`.
- `token`: tự động cập nhật ở mọi request đăng nhập thành công.
- `adminToken`, `passengerToken`, `gateToken`: token RBAC theo user seed.
- `mockServerUrl`: mock payment provider, mặc định `http://localhost:1080`.
- UUID cố định lấy trực tiếp từ seed DB. Email, phone, citizen ID, password test, idempotency key, session ID và mã unique được sinh trong Pre-request Script.
- Resource động được lưu vào environment/collection variables; flow CRUD có bước soft-delete/cancel cleanup.
- Mọi API response có body được kiểm tra top-level envelope chính xác, `Content-Type`, ISO-8601 timestamp và UUID `requestId`. Ca lỗi còn kiểm tra `error.code` theo bảng mã lỗi của `APIs.md`; response `204` bắt buộc rỗng.
- Tầng contract dùng JSON Schema strict (`additionalProperties: false`) cho các payload đại diện của từng bounded context, gồm enum và kiểu dữ liệu tài liệu quy định.

Tài khoản seed dùng chung mật khẩu `AdminSecret!123`:

| Vai trò | Email |
| --- | --- |
| Admin | `admin@aero.test` |
| Gate Agent | `gateagent@aero.test` |
| Passenger | `passenger1@aero.test` |
| Passenger VIP | `passenger2@aero.test` |

## Chạy bằng Postman

1. Khởi động infrastructure, Gateway và toàn bộ backend services.
2. Import `AERO_SOA.postman_environment.json` và chọn `AERO_SOA_Environment`.
3. Import 8 collection theo thứ tự Tầng 1 → Tầng 2 → Tầng 3.
4. Chạy cả collection bằng Collection Runner; mỗi collection tự đăng nhập nên không phụ thuộc token của collection trước.

## Chạy bằng Newman

```powershell
$envFile = "test/AERO_SOA.postman_environment.json"

newman run test/1-isolated-service/01_Identity_Auth_Notification.postman_collection.json -e $envFile
newman run test/1-isolated-service/02_Flight_Catalog.postman_collection.json -e $envFile
newman run test/1-isolated-service/03_Booking_Seat_Ticket.postman_collection.json -e $envFile
newman run test/1-isolated-service/04_Payment.postman_collection.json -e $envFile
newman run test/1-isolated-service/05_Loyalty_Voucher_Tier.postman_collection.json -e $envFile
newman run test/1-isolated-service/06_Analytics_Reporting.postman_collection.json -e $envFile
newman run test/2-contract/01_Contract_Schema_Validation.postman_collection.json -e $envFile
newman run test/3-end-to-end/01_Saga_Cross_Service_Flows.postman_collection.json -e $envFile
```

## Saga và mock provider

Tầng 3 không giả mạo domain event trực tiếp. Hai request tới `mockServerUrl` mô phỏng provider trả payment success và insufficient funds. Mock cần chuyển tiếp callback có chữ ký hợp lệ vào Payment Service; nếu chưa cấu hình mock, hai request này sẽ fail thay vì tạo kết quả Saga giả.

Repo có sẵn mock provider tối giản, không cần cài package:

```powershell
node test/scripts/mock-payment-provider.js
```

Có thể đổi port bằng `MOCK_PROVIDER_PORT` và chữ ký local bằng `MOCK_PROVIDER_SIGNATURE`. Mock chỉ cho phép callback về host local đã whitelist.

Polling đọc `/api/v1/bookings/{bookingId}/status`, lặp tối đa 4 lần, cách nhau khoảng 1000 ms. Happy path phải đạt `CONFIRMED`; compensation phải đạt `PAYMENT_FAILED` hoặc `CANCELLED`, đồng thời ghế trở lại `AVAILABLE`.

## Sinh lại và kiểm tra tĩnh

```powershell
node test/scripts/generate-postman.js
node test/scripts/validate-postman.js
```

Generator là nguồn duy nhất cho collection, environment và test matrix. Không sửa tay JSON sinh ra nếu muốn thay đổi bền vững.

Validator còn kiểm tra request GET/DELETE không có body, payment creation luôn có `Idempotency-Key` (trừ đúng ca negative), toàn bộ biến `{{...}}` có nguồn khai báo, polling Saga đủ 4 retry và mọi request đều có response contract assertion.

## Contract gap

Assertion lấy `APIs.md` làm chuẩn. Test sẽ đỏ khi implementation khác đặc tả, ví dụ `requestId` không phải UUID, readiness thiếu ba check bắt buộc, endpoint availability chưa tồn tại, Gateway chưa forward identity headers cho Flight Catalog, Payment chưa enforce idempotency/signature, hoặc Analytics trả status/schema khác tài liệu. Đây là lỗi contract cần sửa ở service/gateway, không nên nới assertion để che đi.
