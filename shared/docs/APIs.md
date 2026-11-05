# AERO_SOA — API Specification

**Phiên bản:** 1.0  
**Ngày:** 2026-09-10  
**Phạm vi:** Chỉ đặc tả API contract; tài liệu này không chứa code implementation, controller, repository hoặc migration.  
**Nguồn nghiệp vụ:** `shared/docs/SRS.md` và `shared/docs/Database_Design.md`

## 1. Quy ước API Gateway & Nền tảng FastAPI

### 1.1 Public entry point và cấu trúc tiến trình

- Client chỉ gọi API qua `http://localhost:8080/api/v1` (hoặc `https://{gateway-host}/api/v1` trên production).
- Client không truy cập trực tiếp hostname hoặc port nội bộ của các microservice.
- API Gateway được hiện thực hóa bằng **Python/FastAPI** (tiến trình độc lập, lắng nghe tại cổng `8080`), sử dụng `httpx.AsyncClient` để chuyển tiếp (reverse proxy) bất đồng bộ tới các backend service tương ứng.
- Gateway định tuyến theo bảng route ở mục 1.6 và giữ nguyên HTTP method, path parameters, query parameters và request body.
- Gateway không thực hiện business logic, không truy vấn database service và không tự tính tiền.
- Service-to-service synchronous calls dùng private REST endpoints (mạng nội bộ/localhost) thông qua thư viện `httpx` và không được public qua Gateway.

### 1.2 Request processing pipeline và FastAPI Dependencies

Gateway và các microservice xử lý request theo thứ tự chuẩn hóa qua **FastAPI Middleware & Dependencies**:

1. **Correlation ID & Tracing:** FastAPI Middleware tự động gán hoặc giữ lại `X-Request-Id`; nếu client gửi giá trị không hợp lệ hoặc thiếu, Gateway tạo mã ngắn REQ-xxxxxxxx mới.
2. **Security & Transport:** Middleware kiểm tra HTTPS/TLS, CORS (cho phép Web Client `:3000` và Web Admin `:3001`), giới hạn kích thước request payload và kiểm tra header `Content-Type: application/json`.
3. **Rate Limiting:** Áp dụng rate limiting bất đồng bộ qua Redis (`redis-py` asyncio) theo IP, user ID và route group.
4. **JWT Verification Dependency (`Depends(get_current_user)`):** Với các route protected, dependency xác minh chữ ký RSA public key (RS256), `iss`, `aud`, `exp`, `nbf` và kiểm tra blacklist token trên Redis (`jti`).
5. **Internal Header Forwarding:** Gateway đưa claims đã xác thực vào các header nội bộ trước khi proxy request qua HTTPX: `X-User-Id`, `X-User-Roles`, `X-Token-Jti`, `X-Request-Id`. Gateway bắt buộc xóa hoặc ghi đè mọi header này nếu client tự gửi lên.
6. **Role Authorization Dependency (`Depends(require_role(...))`):** Kiểm tra role người dùng theo từng route (`PASSENGER`, `GATE_AGENT`, `ADMIN`); tuyệt đối không tin `userId`, `role` hoặc permission từ body/query do client gửi.
7. **Reverse Proxy Routing:** Proxy request tới service sở hữu bounded context thông qua pool `httpx.AsyncClient`.
8. **Exception Handler & Response Standardization:** Centralized exception handlers (`@app.exception_handler(RequestValidationError)`, `@app.exception_handler(HTTPException)`, `@app.exception_handler(Exception)`) chuẩn hóa mọi phản hồi về định dạng chuẩn Response Envelope ở Mục 2.

### 1.3 Authentication và authorization

| Loại route | Header bắt buộc | Quyền |
| --- | --- | --- |
| Public | Không có `Authorization` | Đăng ký, đăng nhập, tìm kiếm chuyến bay, xem catalog public |
| Passenger | `Authorization: Bearer <access_token>` | Dữ liệu và thao tác của chính user |
| Gate Agent | Bearer token với role `GATE_AGENT` | Quét vé, xử lý upgrade tại gate |
| Admin | Bearer token với role `ADMIN` | Quản trị catalog, user, voucher, tier rule, reports |
| Internal | Service secret / `X-Internal-Service` header | Chỉ service được cấp quyền gọi nội bộ, không qua public Gateway |

Access token có thời hạn 15 phút; refresh token có thời hạn 7 ngày. Gateway trả `401` khi token thiếu, sai chữ ký, hết hạn hoặc bị blacklist; trả `403` khi token hợp lệ nhưng không đủ role.

### 1.4 Headers và correlation

| Header | Bắt buộc | Quy tắc |
| --- | --- | --- |
| `Authorization` | Route protected | `Bearer <JWT>` (RS256) |
| `Content-Type` | Request có body | `application/json` |
| `Accept` | Khuyến nghị | `application/json` |
| `X-Request-Id` | Gateway tự tạo nếu thiếu | Mã ngắn REQ-xxxxxxxx, dùng để trace một HTTP request |
| `X-Correlation-Id` | Khuyến nghị | ID xuyên Saga/request chain |
| `Idempotency-Key` | API payment | 16–100 ký tự, duy nhất trong phạm vi thao tác |
| `If-Match` | Update có optimistic locking nếu service yêu cầu | ETag/version của resource hiện tại |
| `X-Internal-Service` | Internal API | Gateway không nhận header này từ public client |

Response thành công và lỗi phải trả `X-Request-Id`; service không được expose stack trace, SQL error, token hoặc thông tin bảo mật cổng thanh toán.

### 1.5 URL, versioning và pagination

- Base URL public: `/api/v1`.
- Resource dùng danh từ số nhiều, chữ thường, kebab-case khi cần: `/flight-search`, `/tier-rules`.
- Khóa chính nội bộ của thực thể nghiệp vụ là số nguyên tự tăng. API nhận và trả mã có prefix theo loại thực thể để tránh nhầm lẫn: `USR-0001`, `APT-0001`, `AIR-0001`, `PLN-0001`, `FLT-0001`, `SEA-0001`, `BKG-0001`, `TKT-0001`, `PAY-0001`, `VCH-0001`, `TIR-0001`.
- ID kỹ thuật phân tán (`requestId`, `eventId`, `messageId`, `sagaId`, `lockId`/`lockToken`) dùng mã định danh ngắn có prefix + 8 ký tự hex ngẫu nhiên (`SGA-A1B2C3D4`, `EVT-E5F6A7B8`, `LCK-1A2B3C4D`, `MSG-1A2B3C4D`, `REQ-1A2B3C4D`), loại bỏ hoàn toàn UUID 36 ký tự nhưng vẫn đảm bảo tính duy nhất phân tán.
- Thời gian dùng ISO-8601 UTC, ví dụ `2026-09-10T08:30:00Z`.
- Tiền dùng số thập phân dạng chuỗi hoặc number theo schema cụ thể; API không nhận `amount` từ client cho payment.
- List endpoint dùng `page` bắt đầu từ 1, `pageSize` mặc định 20, tối đa 100, `sort` và `order` nếu endpoint cho phép.
- Không xóa field hoặc đổi semantics trong cùng major version. Breaking change tạo `/api/v2`.

### 1.6 Gateway route map & Port phân bổ

| Public prefix | Owner service | Host nội bộ (Local) | Ghi chú |
| --- | --- | --- | --- |
| `/api/v1/auth`, `/api/v1/users` | Identity & Notification | `http://127.0.0.1:8085` | Auth và hồ sơ user |
| `/api/v1/airports`, `/api/v1/airlines`, `/api/v1/planes`, `/api/v1/flights` | Flight Catalog | `http://127.0.0.1:8081` | Catalog và tìm kiếm chuyến bay |
| `/api/v1/seats`, `/api/v1/bookings`, `/api/v1/tickets` | Booking & Seat | `http://127.0.0.1:8082` | Lock ghế, booking, ticket, gate upgrade |
| `/api/v1/payments` | Payment | `http://127.0.0.1:8083` | Payment, callback IPN và refund |
| `/api/v1/loyalty`, `/api/v1/vouchers`, `/api/v1/tier-rules` | Loyalty & Voucher | `http://127.0.0.1:8084` | Điểm, hạng thành viên, voucher |
| `/api/v1/notifications` | Identity & Notification | `http://127.0.0.1:8085` | Notification history và campaign admin |
| `/api/v1/reports` | Analytics & Reporting | `http://127.0.0.1:8086` | Admin dashboard/read model |
| `/health`, `/ready` | Gateway/platform | `http://127.0.0.1:8080` | Kiểm tra sức khỏe Gateway và upstreams |

Gateway không public các route `/internal/*`, tài liệu nội bộ, database admin, RabbitMQ management hoặc MongoDB endpoint.

### 1.7 Điểm tài liệu tự động (OpenAPI / Swagger UI / ReDoc)

Toàn bộ các tiến trình FastAPI đều tự động tạo tài liệu OpenAPI v3 chuẩn hóa:

| Tiến trình | Cổng | Swagger UI (`/docs`) | ReDoc (`/redoc`) | OpenAPI Spec (`/openapi.json`) |
| --- | :---: | --- | --- | --- |
| **API Gateway** | 8080 | `http://127.0.0.1:8080/docs` | `http://127.0.0.1:8080/redoc` | `http://127.0.0.1:8080/openapi.json` |
| **Flight Catalog** | 8081 | `http://127.0.0.1:8081/docs` | `http://127.0.0.1:8081/redoc` | `http://127.0.0.1:8081/openapi.json` |
| **Booking & Seat** | 8082 | `http://127.0.0.1:8082/docs` | `http://127.0.0.1:8082/redoc` | `http://127.0.0.1:8082/openapi.json` |
| **Payment Service** | 8083 | `http://127.0.0.1:8083/docs` | `http://127.0.0.1:8083/redoc` | `http://127.0.0.1:8083/openapi.json` |
| **Loyalty & Voucher** | 8084 | `http://127.0.0.1:8084/docs` | `http://127.0.0.1:8084/redoc` | `http://127.0.0.1:8084/openapi.json` |
| **Identity & Notification** | 8085 | `http://127.0.0.1:8085/docs` | `http://127.0.0.1:8085/redoc` | `http://127.0.0.1:8085/openapi.json` |
| **Analytics & Reporting** | 8086 | `http://127.0.0.1:8086/docs` | `http://127.0.0.1:8086/redoc` | `http://127.0.0.1:8086/openapi.json` |

### 1.8 Gateway health endpoints

**GET `/health`** — Public, không yêu cầu JWT

Mục đích: kiểm tra process Gateway còn hoạt động. Endpoint này không kiểm tra dependency và không trả thông tin phiên bản, environment hoặc secret.

Request không có body.

Response `200`:

```json
{
  "success": true,
  "message": "Gateway is healthy",
  "data": {
    "status": "UP"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Response `503` nếu process đang graceful shutdown hoặc không đáp ứng:

```json
{
  "success": false,
  "message": "Gateway is unavailable",
  "data": {
    "status": "DOWN"
  },
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "details": []
  },
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**GET `/ready`** — Public, không yêu cầu JWT

Mục đích: kiểm tra Gateway có thể nhận traffic. Readiness phải kiểm tra các dependency bắt buộc của Gateway như route configuration, service discovery/upstream connectivity và message broker connection nếu Gateway sử dụng broker.

Request không có body.

Response `200`:

```json
{
  "success": true,
  "message": "Gateway is ready",
  "data": {
    "status": "READY",
    "checks": {
      "routing": "UP",
      "upstreams": "UP",
      "messageBroker": "UP"
    }
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Response `503` nếu một dependency bắt buộc chưa sẵn sàng. Không trả credential, host nội bộ hoặc stack trace trong `checks`.

## 2. Response envelope và mã lỗi

### 2.1 Success response

```json
{
  "success": true,
  "message": "Booking created successfully",
  "data": {},
  "error": null,
  "timestamp": "2026-09-10T08:30:00Z",
  "requestId": "8d2a4aaf-8a6c-4b77-a1dc-4a2e978f0142"
}
```

### 2.2 Error response

```json
{
  "success": false,
  "message": "Seat already locked by another passenger",
  "data": null,
  "error": {
    "code": "SEAT_ALREADY_LOCKED",
    "details": [
      {
        "field": "seatNumber",
        "issue": "Seat 12A is temporarily unavailable"
      }
    ]
  },
  "timestamp": "2026-09-10T08:30:00Z",
  "requestId": "8d2a4aaf-8a6c-4b77-a1dc-4a2e978f0142"
}
```

### 2.3 HTTP status và error code tối thiểu

| HTTP | Code | Ý nghĩa |
| ---: | --- | --- |
| 400 | `VALIDATION_ERROR` | Body/query/path sai định dạng hoặc thiếu field |
| 401 | `AUTHENTICATION_REQUIRED`, `TOKEN_EXPIRED`, `TOKEN_REVOKED` | Chưa xác thực hoặc token không dùng được |
| 403 | `FORBIDDEN`, `ROLE_REQUIRED` | Không đủ quyền |
| 404 | `RESOURCE_NOT_FOUND` | Không tìm thấy resource hoặc không thuộc quyền user |
| 409 | `RESOURCE_CONFLICT`, `SEAT_ALREADY_LOCKED`, `IDEMPOTENCY_CONFLICT`, `INVALID_STATUS_TRANSITION` | Xung đột trạng thái hoặc request trùng |
| 422 | `BUSINESS_RULE_VIOLATION` | Dữ liệu đúng format nhưng vi phạm nghiệp vụ |
| 429 | `RATE_LIMIT_EXCEEDED` | Vượt rate limit |
| 500 | `INTERNAL_ERROR` | Lỗi không dự kiến; không trả chi tiết nội bộ |
| 502/503 | `UPSTREAM_UNAVAILABLE`, `SERVICE_UNAVAILABLE` | Service phụ thuộc hoặc hệ thống tạm thời không sẵn sàng |

## 3. Authentication và User API

### 3.1 Đăng ký local

`POST /api/v1/auth/register` — Public

Request:

```json
{
  "email": "passenger@example.com",
  "password": "StrongPassword!123",
  "fullName": "Nguyen Van A",
  "phone": "+84901234567",
  "dateOfBirth": "2000-01-01"
}
```

Rules: email unique, password tối thiểu 8 ký tự gồm chữ hoa, số và ký tự đặc biệt; role luôn là `PASSENGER`; không nhận `userId`, `role`, `status` từ client.

Response `201`:

```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "userId": "USR-0001",
    "email": "passenger@example.com",
    "status": "PENDING_VERIFICATION"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

### 3.2 Xác thực email

`POST /api/v1/auth/verify-email`

Request:

```json
{
  "token": "verification-token"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Email verified successfully",
  "data": {
    "userId": "USR-0001",
    "status": "ACTIVE",
    "emailVerifiedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

### 3.3 Đăng nhập local

`POST /api/v1/auth/login` — Public

Request:

```json
{
  "email": "passenger@example.com",
  "password": "StrongPassword!123"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "accessToken": "JWT",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "refreshToken": "opaque-or-JWT-refresh-token",
    "refreshExpiresIn": 604800,
    "user": {
      "id": "USR-0001",
      "email": "passenger@example.com",
      "fullName": "Nguyen Van A",
      "role": "PASSENGER",
      "status": "ACTIVE"
    }
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

### 3.4 Google OAuth2

`POST /api/v1/auth/google` — Public  
Request:

```json
{
  "authorizationCode": "google-authorization-code"
}
```

Response `200`: dùng đúng token response ở mục 3.3. Google user mới được tạo `ACTIVE`; lỗi Google credential trả `401 AUTHENTICATION_REQUIRED`.

### 3.5 Refresh, logout và profile

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/refresh` | Public | `200`, token pair mới |
| `POST` | `/api/v1/auth/logout` | Bearer | `204`, blacklist access token và revoke refresh token |
| `GET` | `/api/v1/users/me` | Bearer | `200`, profile của JWT subject |
| `PATCH` | `/api/v1/users/me` | Bearer | `200`, profile đã cập nhật |
| `POST` | `/api/v1/users/me/change-password` | Bearer | `204` |
| `POST` | `/api/v1/users/me/change-email` | Bearer | `202`, gửi OTP xác thực email mới |
| `POST` | `/api/v1/users/me/verify-email-change` | Bearer | `200`, email mới đã xác thực |

`PATCH /users/me` chỉ nhận `fullName`, `phone`, `dateOfBirth`, `identityDocument`; không nhận `id`, `role`, `status`, `email` hoặc `deletedAt`.

### 3.6 Admin user management

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/users` | `ADMIN` | List/filter user theo email, role, status |
| `GET` | `/api/v1/users/{userId}` | `ADMIN` | Xem user |
| `PATCH` | `/api/v1/users/{userId}/role` | `ADMIN` | Gán `PASSENGER`, `GATE_AGENT` hoặc `ADMIN` theo policy |
| `PATCH` | `/api/v1/users/{userId}/status` | `ADMIN` | Suspend/activate/inactivate |
| `DELETE` | `/api/v1/users/{userId}` | `ADMIN` | Soft delete user |

## 4. Flight Catalog API

### 4.1 Flight search và detail

`GET /api/v1/flights/search` — Public

Query bắt buộc: `departureAirport`, `arrivalAirport`, `departureDate`.  
Query tùy chọn: `passengers`, `cabinClass`, `page`, `pageSize`, `sort`.

Rules: chỉ trả flight `SCHEDULED` hoặc `DELAYED`, airport/airline/plane chưa soft delete; cache Redis có TTL 60–120 giây.

Response `200` data:

```json
{
  "items": [
    {
      "id": "FLT-0001",
      "flightNumber": "VN123",
      "airline": { "id": "AIR-0001", "code": "VN", "name": "Example Airlines" },
      "departure": { "airportId": "APT-0001", "iataCode": "HAN", "time": "ISO-8601" },
      "arrival": { "airportId": "APT-0002", "iataCode": "SGN", "time": "ISO-8601" },
      "status": "SCHEDULED",
      "prices": { "economy": "1200000.00", "business": "3500000.00" }
    }
  ],
  "page": 1,
  "pageSize": 20,
  "totalItems": 1,
  "totalPages": 1
}
```

`GET /api/v1/flights/{flightId}` — Public  
`GET /api/v1/flights/{flightId}/availability` — Public, trả trạng thái ghế tổng hợp từ Flight/Booking service.

### 4.2 Catalog administration

Tất cả endpoint quản trị catalog yêu cầu role `ADMIN`, ngoại trừ danh sách sân bay `GET /api/v1/airports` phục vụ luồng tìm và đặt chuyến bay. Các field `id`, `createdAt`, `updatedAt`, `deletedAt` do server quản lý và không được nhận từ client. `DELETE` luôn là soft delete.

#### 4.2.1 Airports

**GET `/api/v1/airports`** — Public (JWT không bắt buộc)

Query: `page`, `pageSize`, `keyword`, `city`, `country`, `status`, `includeDeleted`. `includeDeleted=true` chỉ có hiệu lực khi request mang JWT có role `ADMIN`; với caller public hoặc role khác, server luôn coi giá trị này là `false`.

Response `200`:

```json
{
  "success": true,
  "message": "Airports retrieved successfully",
  "data": {
    "items": [
      {
        "id": "APT-0001",
        "iataCode": "HAN",
        "icaoCode": "VVNB",
        "name": "Noi Bai International Airport",
        "city": "Ha Noi",
        "country": "Vietnam",
        "timezone": "Asia/Ho_Chi_Minh",
        "status": "ACTIVE",
        "createdAt": "ISO-8601",
        "updatedAt": "ISO-8601"
      }
    ],
    "page": 1,
    "pageSize": 20,
    "totalItems": 1,
    "totalPages": 1
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Errors: `400 VALIDATION_ERROR` nếu query sai.

**GET `/api/v1/airports/{airportId}`** — `ADMIN`

Path: `airportId` dạng `APT-0001`. Response `200`:

```json
{
  "success": true,
  "message": "Airport retrieved successfully",
  "data": {
    "id": "APT-0001",
    "iataCode": "HAN",
    "icaoCode": "VVNB",
    "name": "Noi Bai International Airport",
    "city": "Ha Noi",
    "country": "Vietnam",
    "timezone": "Asia/Ho_Chi_Minh",
    "status": "ACTIVE",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Trả `404 RESOURCE_NOT_FOUND` nếu không tồn tại.

**POST `/api/v1/airports`** — `ADMIN`

Request:

```json
{
  "iataCode": "HAN",
  "icaoCode": "VVNB",
  "name": "Noi Bai International Airport",
  "city": "Ha Noi",
  "country": "Vietnam",
  "timezone": "Asia/Ho_Chi_Minh"
}
```

Server đặt `status = ACTIVE`. Response `201`:

```json
{
  "success": true,
  "message": "Airport created successfully",
  "data": {
    "id": "APT-0001",
    "iataCode": "HAN",
    "icaoCode": "VVNB",
    "name": "Noi Bai International Airport",
    "city": "Ha Noi",
    "country": "Vietnam",
    "timezone": "Asia/Ho_Chi_Minh",
    "status": "ACTIVE",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Mã IATA/ICAO trùng trả `409 RESOURCE_CONFLICT`; mã không đúng độ dài/chữ hoa trả `400 VALIDATION_ERROR`.

**PATCH `/api/v1/airports/{airportId}`** — `ADMIN`

Request chỉ nhận field được phép cập nhật:

```json
{
  "name": "Noi Bai International Airport",
  "city": "Ha Noi",
  "country": "Vietnam",
  "timezone": "Asia/Ho_Chi_Minh"
}
```

Không cho đổi `id`, `iataCode`, `icaoCode`, `status`, `createdAt`, `updatedAt`, `deletedAt` ở endpoint này. Response `200`; `404` nếu không tồn tại; `409` nếu resource đã bị soft delete.

**PATCH `/api/v1/airports/{airportId}/status`** — `ADMIN`

Request:

```json
{
  "status": "UNDER_MAINTENANCE",
  "reason": "Runway maintenance"
}
```

Giá trị status: `ACTIVE`, `UNDER_MAINTENANCE`, `INACTIVE`. Khi `UNDER_MAINTENANCE` hoặc `INACTIVE`, hệ thống chặn tạo flight mới qua airport đó. Response `200` dùng payload airport fenced ở `GET /api/v1/airports/{airportId}` với status mới.

**DELETE `/api/v1/airports/{airportId}`** — `ADMIN`

Không có request body. Response `204`; server set `deletedAt` và không xóa vật lý. Không cho soft delete airport đang được tham chiếu bởi flight active, trả `409 RESOURCE_CONFLICT`.

#### 4.2.2 Airlines

**GET `/api/v1/airlines`** — `ADMIN`

Query: `page`, `pageSize`, `keyword`, `country`, `status`, `includeDeleted`. Response `200` dùng envelope phân trang với item:

```json
{
  "id": "AIR-0001",
  "code": "VN",
  "name": "Example Airlines",
  "country": "Vietnam",
  "status": "ACTIVE",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

**GET `/api/v1/airlines/{airlineId}`** — `ADMIN`

Path: `airlineId` dạng `AIR-0001`. Response `200`:

```json
{
  "success": true,
  "message": "Airline retrieved successfully",
  "data": {
    "id": "AIR-0001",
    "code": "VN",
    "name": "Example Airlines",
    "country": "Vietnam",
    "status": "ACTIVE",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

`404 RESOURCE_NOT_FOUND` nếu không có.

**POST `/api/v1/airlines`** — `ADMIN`

Request:

```json
{
  "code": "VN",
  "name": "Example Airlines",
  "country": "Vietnam"
}
```

Server đặt `status = ACTIVE`. Response `201`; code trùng trả `409 RESOURCE_CONFLICT`.

**PATCH `/api/v1/airlines/{airlineId}`** — `ADMIN`

Request:

```json
{
  "name": "Example Airlines",
  "country": "Vietnam"
}
```

Response `200`. Không nhận `code`, `status`, `id` hoặc timestamp trong body.

**PATCH `/api/v1/airlines/{airlineId}/status`** — `ADMIN`

Request:

```json
{
  "status": "INACTIVE",
  "reason": "Airline no longer operates"
}
```

Giá trị status: `ACTIVE`, `INACTIVE`. Hãng `INACTIVE` không được gán cho plane/flight mới. Response `200`.

**DELETE `/api/v1/airlines/{airlineId}`** — `ADMIN`

Không có request body. Response `204`; soft delete. Nếu còn plane/flight active tham chiếu, trả `409 RESOURCE_CONFLICT`.

#### 4.2.3 Planes

**GET `/api/v1/planes`** — `ADMIN`

Query: `page`, `pageSize`, `airlineId`, `status`, `keyword`, `includeDeleted`. Response `200` trả danh sách plane trong payload fenced:

```json
{
  "id": "PLN-0001",
  "airlineId": "AIR-0001",
  "registrationCode": "VN-A123",
  "maxSeats": 180,
  "cabinLayout": {
    "rows": [
      { "row": 1, "seats": [{ "number": "1A", "cabinClass": "BUSINESS" }] }
    ]
  },
  "status": "ACTIVE",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

**GET `/api/v1/planes/{planeId}`** — `ADMIN`

Path: `planeId` dạng `PLN-0001`. Response `200`:

```json
{
  "success": true,
  "message": "Plane retrieved successfully",
  "data": {
    "id": "PLN-0001",
    "airlineId": "AIR-0001",
    "registrationCode": "VN-A123",
    "maxSeats": 180,
    "cabinLayout": {},
    "status": "ACTIVE",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

`404 RESOURCE_NOT_FOUND` nếu không có.

**POST `/api/v1/planes`** — `ADMIN`

Request:

```json
{
  "airlineId": "AIR-0001",
  "registrationCode": "VN-A123",
  "maxSeats": 180,
  "cabinLayout": {
    "rows": [
      { "row": 1, "seats": [{ "number": "1A", "cabinClass": "BUSINESS" }] }
    ]
  }
}
```

`cabinLayout` phải chỉ dùng `ECONOMY`/`BUSINESS`, seat number không trùng và tổng seat đúng bằng `maxSeats`. Response `201`; airline không tồn tại/inactive trả `422 BUSINESS_RULE_VIOLATION`; registration trùng trả `409`.

**PATCH `/api/v1/planes/{planeId}`** — `ADMIN`

Request:

```json
{
  "airlineId": "AIR-0001",
  "registrationCode": "VN-A123",
  "maxSeats": 180,
  "cabinLayout": {
    "rows": [
      { "row": 1, "seats": [{ "number": "1A", "cabinClass": "BUSINESS" }] }
    ]
  }
}
```

Chỉ cho sửa plane chưa được dùng bởi flight đã bán vé; nếu đã phát sinh flight/ticket, thay đổi layout trả `409 RESOURCE_CONFLICT`. Response `200`.

**PATCH `/api/v1/planes/{planeId}/status`** — `ADMIN`

Request:

```json
{
  "status": "MAINTENANCE",
  "reason": "Scheduled maintenance"
}
```

Giá trị status: `ACTIVE`, `MAINTENANCE`, `RETIRED`, `INACTIVE`. Plane không `ACTIVE` không được gán cho flight mới. Response `200`.

**DELETE `/api/v1/planes/{planeId}`** — `ADMIN`

Không có request body. Response `204`; soft delete. Plane đang được flight active tham chiếu trả `409 RESOURCE_CONFLICT`.

#### 4.2.4 Flights

**GET `/api/v1/flights`** — `ADMIN`

Query: `page`, `pageSize`, `flightNumber`, `airlineId`, `planeId`, `departureAirportId`, `arrivalAirportId`, `status`, `from`, `to`, `includeDeleted`. Response `200`:

```json
{
  "success": true,
  "message": "Flights retrieved successfully",
  "data": {
    "items": [
      {
        "id": "FLT-0001",
        "flightNumber": "VN123",
        "airlineId": "AIR-0001",
        "planeId": "PLN-0001",
        "departureAirportId": "APT-0001",
        "arrivalAirportId": "APT-0002",
        "departureTime": "ISO-8601",
        "arrivalTime": "ISO-8601",
        "status": "SCHEDULED",
        "basePriceEconomy": "1200000.00",
        "basePriceBusiness": "3500000.00"
      }
    ],
    "page": 1,
    "pageSize": 20,
    "totalItems": 1,
    "totalPages": 1
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**POST `/api/v1/flights`** — `ADMIN`

Request:

```json
{
  "flightNumber": "VN123",
  "airlineId": "AIR-0001",
  "planeId": "PLN-0001",
  "departureAirportId": "APT-0001",
  "arrivalAirportId": "APT-0002",
  "departureTime": "2026-10-01T08:00:00Z",
  "arrivalTime": "2026-10-01T10:15:00Z",
  "basePriceEconomy": "1200000.00",
  "basePriceBusiness": "3500000.00"
}
```

Server đặt `status = SCHEDULED`, sinh flight ID và phát event tạo seat ở Booking Service. Kiểm tra: airport đi khác airport đến, arrival sau departure, airport/airline/plane active, giá không âm. Response `201`:

```json
{
  "success": true,
  "message": "Flight created successfully",
  "data": {
    "id": "FLT-0001",
    "flightNumber": "VN123",
    "status": "SCHEDULED",
    "departureTime": "ISO-8601",
    "arrivalTime": "ISO-8601",
    "basePriceEconomy": "1200000.00",
    "basePriceBusiness": "3500000.00"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Vi phạm trả `422 BUSINESS_RULE_VIOLATION`.

**PATCH `/api/v1/flights/{flightId}`** — `ADMIN`

Request:

```json
{
  "departureTime": "2026-10-01T08:30:00Z",
  "arrivalTime": "2026-10-01T10:45:00Z",
  "basePriceEconomy": "1250000.00",
  "basePriceBusiness": "3500000.00"
}
```

Không cho đổi route, plane hoặc airline sau khi flight đã có booking. Response `200` trả flight resource đã cập nhật trong payload fenced cùng schema với `GET /api/v1/flights/{flightId}`. Flight đã `DEPARTED` không được sửa, trả `409 INVALID_STATUS_TRANSITION`.

**PATCH `/api/v1/flights/{flightId}/status`** — `ADMIN`

Request:

```json
{
  "status": "DELAYED",
  "reason": "Weather conditions"
}
```

Allowed transitions: `SCHEDULED -> DELAYED/BOARDING/CANCELLED`, `DELAYED -> BOARDING/CANCELLED`, `BOARDING -> DEPARTED/CANCELLED`. Khi chuyển `DEPARTED`, phát `FlightDeparted`; Booking khóa dữ liệu chưa sử dụng. Response `200` trả flight resource với status mới trong payload fenced cùng schema với `GET /api/v1/flights/{flightId}`; transition sai trả `409 INVALID_STATUS_TRANSITION`.

**DELETE `/api/v1/flights/{flightId}`** — `ADMIN`

Không có request body. Chỉ soft delete flight chưa `DEPARTED` và chưa có booking confirmed; response `204`. Nếu không đủ điều kiện trả `409 RESOURCE_CONFLICT`.

## 5. Booking, Seat và Ticket API

### 5.1 Seat map

`GET /api/v1/flights/{flightId}/seats` — Public hoặc Bearer

Query tùy chọn: `cabinClass`, `includeTemporaryLocks`.  
Response data:

```json
{
  "flightId": "FLT-0001",
  "items": [
    {
      "id": "SEA-0001",
      "seatNumber": "12A",
      "cabinClass": "ECONOMY",
      "status": "AVAILABLE",
      "temporarilyLocked": false
    }
  ]
}
```

### 5.2 Lock và release ghế

`POST /api/v1/seats/locks` — Bearer, Passenger

Request:

```json
{
  "flightId": "FLT-0001",
  "seatNumbers": ["12A", "12B"],
  "sessionId": "SES-A1B2C3D4"
}
```

Server tạo Redis lock `lock:seat:{flight_id}:{seat_number}` với TTL chính xác 300 giây. `sessionId` chỉ là session client; ownership token Redis do server sinh.

Response `201`:

```json
{
  "success": true,
  "message": "Seats locked successfully",
  "data": {
    "lockId": "LCK-A1B2C3D4",
    "flightId": "FLT-0001",
    "seatNumbers": ["12A", "12B"],
    "expiresAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Lỗi `409 SEAT_ALREADY_LOCKED` nếu Redis lock không lấy được, hoặc `409 SEAT_LOCK_CONFLICT` nếu optimistic update tại PostgreSQL không cập nhật đúng số dòng. Thao tác nhiều ghế phải atomic theo request: nếu một ghế thất bại, release các Redis lock đã lấy bằng Lua và rollback toàn bộ thay đổi DB. `expiresAt` là mốc hết hạn do PostgreSQL xác nhận; client không được tự gia hạn lock.

`DELETE /api/v1/seats/locks/{lockId}` — Bearer, Passenger  
Không có request body và không có response body. Response `204`; server release bằng Lua ownership check. `404 RESOURCE_NOT_FOUND` nếu lock không tồn tại hoặc không thuộc user.

### 5.3 Create/cancel booking

`POST /api/v1/bookings` — Bearer, Passenger

Request:

```json
{
  "flightId": "FLT-0001",
  "seatLockId": "LCK-A1B2C3D4",
  "passengers": [
    {
      "fullName": "Nguyen Van A",
      "identityDocument": "encrypted-at-service-boundary"
    }
  ],
  "voucherCode": "WELCOME10"
}
```

Server lấy user ID từ JWT, lấy giá từ Flight/Booking snapshot, không nhận `totalAmount`, `price`, `userId` hoặc `status` từ client.  
Response `201`:

```json
{
  "success": true,
  "message": "Booking created successfully",
  "data": {
    "id": "BKG-0001",
    "userId": "USR-0001",
    "flightId": "FLT-0001",
    "status": "PENDING_PAYMENT",
    "subtotalAmount": "1200000.00",
    "discountAmount": "100000.00",
    "totalAmount": "1100000.00",
    "sagaId": "SGA-A1B2C3D4",
    "expiresAt": "ISO-8601",
    "paymentDeadline": "ISO-8601",
    "tickets": []
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

| Method | Path | Auth | Rules |
| --- | --- | --- | --- |
| `GET` | `/api/v1/bookings` | Bearer | Passenger chỉ thấy booking của mình; Admin có filter |
| `GET` | `/api/v1/bookings/{bookingId}` | Owner/Admin | Không lộ booking của user khác |
| `POST` | `/api/v1/bookings/{bookingId}/cancel` | Owner/Admin | Chỉ trước `DEPARTED`; kích hoạt compensation |
| `GET` | `/api/v1/bookings/{bookingId}/status` | Owner/Admin | Trạng thái Saga/booking đã chuẩn hóa |

### 5.4 Ticket và gate upgrade

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/tickets` | Bearer | Ticket của passenger hiện tại |
| `GET` | `/api/v1/tickets/{ticketId}` | Owner/Gate/Admin | Chi tiết e-ticket |
| `GET` | `/api/v1/tickets/pnr/{pnrCode}` | `GATE_AGENT`/`ADMIN` | Tra cứu để làm thủ tục |
| `POST` | `/api/v1/tickets/verify` | `GATE_AGENT`/`ADMIN` | Verify PNR/QR, flight và boarding cutoff |
| `POST` | `/api/v1/tickets/{ticketId}/upgrade` | `GATE_AGENT`/`ADMIN` | Upgrade Economy -> Business |
| `POST` | `/api/v1/tickets/{ticketId}/use` | `GATE_AGENT`/`ADMIN` | Đánh dấu ticket `USED` sau boarding |

Upgrade request:

```json
{
  "targetCabinClass": "BUSINESS",
  "paymentReference": "provider-reference-or-null",
  "reason": "LOYALTY_BENEFIT"
}
```

`paymentReference` không thay thế payment API; giá phụ phí được server tính hoặc xác minh. Không cho upgrade sau `DEPARTED`; ghế Business phải được lock atomically.

## 6. Payment API

### 6.1 Create payment

`POST /api/v1/payments` — Bearer, Passenger

Header bắt buộc: `Idempotency-Key`.  
Request:

```json
{
  "bookingId": "BKG-0001",
  "method": "VNPAY"
}
```

Không nhận `amount`. Payment Service lấy fixed price từ booking snapshot/service contract, kiểm tra booking là `PENDING_PAYMENT`, tạo transaction `PROCESSING` với TTL 300 giây.

Response `201`:

```json
{
  "paymentId": "PAY-0001",
  "bookingId": "BKG-0001",
  "amount": "1200000.00",
  "method": "VNPAY",
  "status": "PROCESSING",
  "checkoutUrl": "https://provider.example/checkout",
  "expiresAt": "ISO-8601"
}
```

Repeated request với cùng key và cùng fingerprint trả lại kết quả gốc; cùng key nhưng khác booking/method trả `409 IDEMPOTENCY_CONFLICT`.

### 6.2 Payment status, callback và refund

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/payments/{paymentId}` | Owner/Admin | Xem payment status |
| `GET` | `/api/v1/bookings/{bookingId}/payment` | Owner/Admin | Payment hiện tại của booking |
| `POST` | `/api/v1/payments/{paymentId}/cancel` | Owner/Admin/Saga internal | Hủy payment `PROCESSING` |
| `POST` | `/api/v1/payments/{paymentId}/refund` | `ADMIN` hoặc Saga internal | Refund payment `COMPLETED` |
| `POST` | `/api/v1/payments/providers/{provider}/callback` | Provider signature | Webhook/IPN, không dùng user JWT |

Callback phải verify chữ ký provider, deduplicate theo provider transaction ID và phát `PaymentCompleted` hoặc `PaymentFailed`. Client không được gọi callback giả lập.

Refund request:

```json
{
  "reason": "TICKET_ISSUANCE_FAILED",
  "amount": "1200000.00"
}
```

`amount` chỉ được dùng làm đối chiếu server-side; số tiền refund thực tế không vượt payment đã completed.

## 7. Loyalty, Voucher và Tier API

Service Loyalty chỉ nhận danh tính từ Bearer
token được Identity xác minh qua `GET /api/v1/auth/verify` (chữ ký, hạn dùng,
thu hồi token và role hiện tại). Header `X-User-Id`/`X-User-Roles` do caller tự
gửi không cấp quyền. Token không hợp lệ trả `401`; Identity chưa sẵn sàng trả
`503`, không chuyển sang tin header. REST nội bộ Loyalty dùng secret môi trường
`INTERNAL_SERVICE_SECRET` hoặc ADMIN/SYSTEM đã xác minh kèm marker nội bộ; không
còn secret mặc định trong code.

### 7.1 Loyalty member

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/loyalty/me` | Bearer | Tier và points balance hiện tại |
| `GET` | `/api/v1/loyalty/me/history` | Bearer | Lịch sử EARN/REDEEM/REFUND, read-only |
| `GET` | `/api/v1/loyalty/users/{userId}` | `ADMIN` | Xem member |
| `POST` | `/api/v1/loyalty/users/{userId}/adjustments` | `ADMIN`/internal event | Điều chỉnh có audit reason |

Adjustment request:

```json
{
  "type": "EARN",
  "points": 100,
  "reason": "MANUAL_CORRECTION",
  "referenceId": "REF-A1B2C3D4"
}
```

Balance không được âm; lịch sử MongoDB append-only, không có update/delete public API.

### 7.2 Voucher

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/vouchers` | Bearer | Voucher public hoặc owner hiện tại |
| `GET` | `/api/v1/vouchers/{voucherId}` | Owner/Admin | Chi tiết voucher |
| `POST` | `/api/v1/vouchers/validate` | Bearer | Validate trước khi tạo booking |
| `POST` | `/api/v1/vouchers/{voucherId}/redeem` | Bearer | Đổi điểm lấy voucher |
| `POST` | `/api/v1/vouchers/{voucherId}/restore` | Internal Saga | Compensation, không public client |
| `POST` | `/api/v1/vouchers` | `ADMIN` | Tạo voucher |
| `POST` | `/api/v1/vouchers/bulk` | `ADMIN` | Phát hành hàng loạt |
| `PATCH` | `/api/v1/vouchers/{voucherId}/status` | `ADMIN` | Activate/cancel theo policy |
| `DELETE` | `/api/v1/vouchers/{voucherId}` | `ADMIN` | Soft delete |

Validate request:

```json
{
  "code": "WELCOME10",
  "bookingId": "BKG-0001"
}
```

Voucher chuyển `USED` khi booking vào `PENDING_PAYMENT`; nếu booking fail/expire, Saga restore về `AVAILABLE` nếu còn hạn.

### 7.3 Tier rules

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/tier-rules` | Public | Xem policy tier đang active |
| `POST` | `/api/v1/tier-rules` | `ADMIN` | Tạo rule |
| `PATCH` | `/api/v1/tier-rules/{ruleId}` | `ADMIN` | Cập nhật ngưỡng |
| `PATCH` | `/api/v1/tier-rules/{ruleId}/status` | `ADMIN` | Activate/inactivate |
| `DELETE` | `/api/v1/tier-rules/{ruleId}` | `ADMIN` | Soft delete |

Tier rule gồm `tier`, `minimumPoints`, `minimumFlightMiles`, `status`; không nhận hoặc trả dữ liệu database nội bộ không cần thiết.

## 8. Notification API

Notification chủ yếu chạy asynchronous qua RabbitMQ. Public API chỉ phục vụ Admin và truy vấn trạng thái gửi.

| Method | Path | Auth | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/notifications` | Bearer | Lịch sử notification của user |
| `GET` | `/api/v1/notifications/{notificationId}` | Owner/Admin | Chi tiết log gửi |
| `POST` | `/api/v1/notifications/campaigns` | `ADMIN` | Tạo campaign cá nhân hóa |
| `POST` | `/api/v1/notifications/campaigns/{campaignId}/send` | `ADMIN` | Lên lịch/gửi campaign |

Event consumer nội bộ nhận `UserRegistered`, `TicketIssued`, `PaymentStarted` và các event campaign; không expose endpoint public để giả mạo domain event.

## 9. Analytics và Reporting API

Tất cả route reports yêu cầu `ADMIN` và đọc từ MongoDB read model, không query trực tiếp database giao dịch.

Service Analytics chỉ nhận danh tính từ Bearer
token được Identity xác minh qua `GET /api/v1/auth/verify` (chữ ký, hạn dùng,
thu hồi token và role hiện tại). Header `X-User-Id`/`X-User-Roles` do caller tự
gửi không cấp quyền. Token không hợp lệ trả `401`; Identity chưa sẵn sàng trả
`503`, không chuyển sang tin header.

Các khoảng ngày báo cáo và rebuild được chuẩn hóa UTC, phải có `from <= to` và
không vượt quá 90 ngày; vi phạm trả `400`. Hai API `revenue` và `snapshots` nhận
`page` (mặc định 1), `pageSize` (mặc định 50, tối đa 100). Giữ nguyên `data.items`
và các field nghiệp vụ; bổ sung `data.pagination`:

```json
{"page": 1, "pageSize": 50, "total": 120, "totalPages": 3}
```

`total` là số dòng sau lọc/group, không phải số event. Trang vượt cuối trả
`items: []` cùng metadata. Query có giới hạn thời gian; timeout/lỗi MongoDB trả
`503`. Báo cáo hãng/tuyến theo ngày vẫn trả `503` khi read model chưa có đủ chiều
dữ liệu, không trả `200` rỗng để giả lập đã hỗ trợ.

| Method | Path | Query | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/api/v1/reports/dashboard` | `from`, `to`, `preset` | Tổng doanh thu, booking thành công, load factor |
| `GET` | `/api/v1/reports/revenue` | `from`, `to`, `groupBy=airline\|route\|day` | Phân bổ doanh thu |
| `GET` | `/api/v1/reports/load-factor` | `from`, `to`, `flightId` | Tỷ lệ lấp đầy |
| `GET` | `/api/v1/reports/snapshots` | `snapshotType`, `from`, `to` | Read model snapshots |
| `POST` | `/api/v1/reports/snapshots/rebuild` | - | Admin yêu cầu rebuild read model |

Response metric example:

```json
{
  "period": {
    "from": "2026-09-01T00:00:00Z",
    "to": "2026-09-10T23:59:59Z"
  },
  "metrics": {
    "totalRevenue": "125000000.00",
    "successfulBookings": 120,
    "soldSeats": 180,
    "totalSeats": 240,
    "loadFactor": 0.75
  }
}
```

## 10. Internal service contracts

Các contract này chỉ dùng qua private network hoặc RabbitMQ; không public qua API Gateway.

### 10.1 Synchronous internal calls (REST via HTTPX)

Toàn bộ giao tiếp đồng bộ liên service được thực hiện trực tiếp qua REST API nội bộ bằng `httpx.AsyncClient` (kèm timeout tối đa 3 giây, connection pooling và retry logic), không thông qua Gateway công khai:

| Caller | Callee | Endpoint / Phương thức | Payload / Params | Mục đích |
| --- | --- | --- | --- | --- |
| Booking (`:8082`) | Flight Catalog (`:8081`) | `GET /internal/flights/{flightId}/verify` | Path: `flightId` | Xác minh chuyến bay tồn tại, trạng thái `SCHEDULED`/`DELAYED`, lấy snapshot giá vé gốc |
| Booking (`:8082`) | Flight Catalog (`:8081`) | `GET /internal/flights/{flightId}/seats-source` | Path: `flightId` | Lấy sơ đồ cấu hình ghế gốc từ máy bay để khởi tạo ghế |
| Booking (`:8082`) | Identity (`:8085`) | `GET /internal/users/{userId}` | Path: `userId` | Xác minh thông tin user khi tạo booking |
| Booking (`:8082`) | Loyalty (`:8084`) | `POST /internal/vouchers/apply` | Body: `voucherCode`, `bookingId`, `userId`, `amount` | Xác thực và áp dụng voucher trong luồng đặt vé |
| Booking (`:8082`) | Loyalty (`:8084`) | `POST /internal/vouchers/restore` | Body: `voucherId`, `bookingId`, `sagaId`, `reason` | Khôi phục voucher khi Saga bồi hoàn; `bookingId` phải khớp booking đã dùng voucher |
| Booking (`:8082`) | Payment (`:8083`) | `POST /internal/payments/create` | Body: `bookingId`, `amount`, `idempotencyKey` | Khởi tạo phiên thanh toán từ Saga Orchestrator |
| Payment (`:8083`) | Booking (`:8082`) | `GET /internal/bookings/{bookingId}/price` | Path: `bookingId` | Xác thực số tiền cố định (Fixed Price) trước khi cho phép thanh toán |
| Booking (`:8082`) | Identity & Notification (`:8085`) | `POST /internal/notifications/ticket` | Body: thông tin e-ticket, `eventId`, `userId`; headers nội bộ | Gửi e-ticket qua SMTP và ghi notification log idempotent |

`POST /internal/notifications/ticket` trả `202` với `data.accepted=true` và `eventId` sau khi xếp tác vụ nền. Kết quả SMTP cuối cùng được ghi `SENT` hoặc `FAILED` trong `notification_logs`; phản hồi `202` không được hiểu là SMTP đã gửi thành công.

Internal response luôn dùng chuẩn Response Envelope chuẩn (`success`, `data`, `error`, `requestId`), kèm header `X-Correlation-Id`, timeout và xử lý ngoại lệ chặt chẽ.

### 10.2 Domain events

| Event | Publisher | Consumers | Required identifiers |
| --- | --- | --- | --- |
| `UserRegistered` | Identity | Loyalty, Notification | Envelope v1: `eventId`, `eventType`, `eventVersion`, `occurredAt`, `producer`, `correlationId`, `causationId`; payload: `userId`; routing key: `identity.user.registered` |
| `FlightStatusChanged` | Flight | Booking, Analytics | `eventId`, `flightId`, `previousStatus`, `newStatus` |
| `FlightDeparted` | Flight | Booking, Loyalty, Analytics | `eventId`, `flightId`, `occurredAt` |
| `BookingCreated` | Booking | Payment, Analytics | `eventId`, `bookingId`, `sagaId` |
| `PaymentCompleted` | Payment | Booking, Analytics | `eventId`, `paymentId`, `bookingId`, `amount` |
| `PaymentFailed` | Payment | Booking, Notification | `eventId`, `paymentId`, `bookingId`, `reason` |
| `TicketIssued` | Booking | Notification, Analytics | `eventId`, `ticketId`, `bookingId`, `pnrCode` |
| `FlightCompleted` | Flight/operations | Loyalty, Analytics | `eventId`, `flightId`, `occurredAt` |

Mỗi event phải có `eventId` duy nhất, `eventType`, `eventVersion`, `occurredAt`, `correlationId`, `causationId` và `producer`. Consumer phải idempotent; retry dùng exponential backoff và DLQ theo quy định hệ thống.

## 11. Common resource fields

Các resource mutable có thể trả:

```json
{
  "id": "USR-0001",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601",
  "status": "ENUM"
}
```

`deletedAt` không được trả cho public client mặc định. API admin có thể trả `deletedAt` khi dùng query audit riêng. Enum và status transition phải khớp `Database_Design.md`; API không được nhận giá trị status tùy ý từ client ngoài endpoint status transition đã được phân quyền.

## 12. Detailed endpoint contract audit

Phần này làm rõ các endpoint trước đó được liệt kê trong bảng. Mỗi endpoint dưới đây phải tuân thủ response envelope ở mục 2. Với endpoint không có body, request được xác định rõ là không có body; mọi response mẫu đều dùng fenced JSON để preview thống nhất.

### 12.1 Auth và profile

**POST `/api/v1/auth/refresh`** — Public

Request:

```json
{
  "refreshToken": "opaque-or-JWT-refresh-token"
}
```

Response `200` dùng payload token đầy đủ:

```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "accessToken": "JWT",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "refreshToken": "opaque-or-JWT-refresh-token",
    "refreshExpiresIn": 604800
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

`401 TOKEN_EXPIRED` hoặc `TOKEN_REVOKED` nếu refresh token không còn hợp lệ.

**POST `/api/v1/auth/logout`** — Bearer

Request không có body. Response `204` không có body; Gateway blacklist access token theo `jti`, Identity revoke refresh token. Token thiếu/sai trả `401`.

**GET `/api/v1/users/me`** — Bearer

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Profile retrieved successfully",
  "data": {
    "id": "USR-0001",
    "email": "passenger@example.com",
    "fullName": "Nguyen Van A",
    "phone": "+84901234567",
    "dateOfBirth": "2000-01-01",
    "role": "PASSENGER",
    "status": "ACTIVE",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**PATCH `/api/v1/users/me`** — Bearer

Request chỉ nhận:

```json
{
  "fullName": "Nguyen Van A",
  "phone": "+84901234567",
  "dateOfBirth": "2000-01-01",
  "identityDocument": "encrypted-at-service-boundary"
}
```

Response `200` dùng payload profile ở `GET /users/me`. `400` nếu field sai; `409` nếu email/phone conflict.

**POST `/api/v1/users/me/change-password`** — Bearer

Request:

```json
{
  "currentPassword": "OldPassword!123",
  "newPassword": "NewPassword!123"
}
```

Response `204` không có body. Mật khẩu cũ sai trả `422 BUSINESS_RULE_VIOLATION`; mật khẩu mới không đạt policy trả `400 VALIDATION_ERROR`.

**POST `/api/v1/users/me/change-email`** — Bearer

Request:

```json
{
  "newEmail": "new@example.com",
  "currentPassword": "StrongPassword!123"
}
```

Response `202`:

```json
{
  "success": true,
  "message": "Email verification code sent",
  "data": {
    "maskedEmail": "n***@example.com",
    "expiresIn": 300
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**POST `/api/v1/users/me/verify-email-change`** — Bearer

Request:

```json
{
  "otp": "123456"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Email changed successfully",
  "data": {
    "email": "new@example.com",
    "emailVerifiedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

OTP sai/hết hạn trả `422 BUSINESS_RULE_VIOLATION`.

**GET `/api/v1/users`** — `ADMIN`

Query: `page`, `pageSize`, `email`, `role`, `status`, `includeDeleted`. Request không có body. Response `200` là envelope phân trang user; `403` nếu không phải Admin.

**GET `/api/v1/users/{userId}`** — `ADMIN`

Request không có body. Response `200` là user detail; `404 RESOURCE_NOT_FOUND` nếu không tồn tại.

**PATCH `/api/v1/users/{userId}/role`** — `ADMIN`

Request:

```json
{
  "role": "GATE_AGENT",
  "reason": "Assign gate duty"
}
```

Giá trị role trong endpoint này: `PASSENGER` hoặc `GATE_AGENT`; `PASSENGER` là thao tác thu hồi quyền Gate Agent. Không cho endpoint này tự gán `ADMIN`. Response `200`:

```json
{
  "success": true,
  "message": "User role updated successfully",
  "data": {
    "userId": "USR-0001",
    "role": "GATE_AGENT",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không được tự đổi role của request từ body thành quyền cao hơn nếu policy Admin không cho phép.

**PATCH `/api/v1/users/{userId}/status`** — `ADMIN`

Request:

```json
{
  "status": "SUSPENDED",
  "reason": "Security review"
}
```

Giá trị status: `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `INACTIVE`. Response `200`; transition sai trả `409 INVALID_STATUS_TRANSITION`.

**DELETE `/api/v1/users/{userId}`** — `ADMIN`

Request không có body. Response `204` không có body; server soft delete và revoke toàn bộ refresh token của user.

### 12.2 Booking và ticket

**GET `/api/v1/bookings`** — Bearer

Query: `page`, `pageSize`, `status`, `from`, `to`, `sort`. Passenger luôn bị giới hạn bởi `sub` trong JWT; Admin được filter user. Request không có body. Response `200` là danh sách booking, không trả booking user khác.

**GET `/api/v1/bookings/{bookingId}`** — Owner/Admin

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Booking retrieved successfully",
  "data": {
    "id": "BKG-0001",
    "flightId": "FLT-0001",
    "status": "PENDING_PAYMENT",
    "subtotalAmount": "1200000.00",
    "discountAmount": "100000.00",
    "totalAmount": "1100000.00",
    "expiresAt": "ISO-8601",
    "sagaId": "SGA-A1B2C3D4",
    "tickets": []
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**POST `/api/v1/bookings/{bookingId}/cancel`** — Owner/Admin

Request:

```json
{
  "reason": "Passenger requested cancellation"
}
```

Response `202`:

```json
{
  "success": true,
  "message": "Booking cancellation started",
  "data": {
    "bookingId": "BKG-0001",
    "bookingStatus": "PENDING_PAYMENT",
    "operationStatus": "COMPENSATING",
    "compensationStarted": true
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không được cancel sau `DEPARTED`; booking `CONFIRMED` có thể cần refund Saga và trả `202` khi xử lý bất đồng bộ.

**GET `/api/v1/bookings/{bookingId}/status`** — Owner/Admin

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Booking status retrieved successfully",
  "data": {
    "bookingId": "BKG-0001",
    "bookingStatus": "PENDING_PAYMENT",
    "sagaId": "SGA-A1B2C3D4",
    "sagaStatus": "IN_PROGRESS",
    "currentStep": "PAYMENT_PROCESSING",
    "expiresAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**GET `/api/v1/tickets`** — Bearer

Query: `page`, `pageSize`, `status`, `flightId`. Request không có body. Response `200` là danh sách ticket của JWT subject.

**GET `/api/v1/tickets/{ticketId}`** — Owner/Gate/Admin

Request không có body. Response `200` là ticket detail gồm `id`, `bookingId`, `seatNumber`, `cabinClass`, `pnrCode`, `status`, `qrCode`, `issuedAt`; `404` nếu không thuộc quyền truy cập.

**GET `/api/v1/tickets/pnr/{pnrCode}`** — Gate/Admin

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Ticket retrieved successfully",
  "data": {
    "ticketId": "TKT-0001",
    "pnrCode": "ABC123XYZ",
    "flightId": "FLT-0001",
    "passenger": {
      "fullName": "Nguyen Van A"
    },
    "cabinClass": "ECONOMY",
    "seatNumber": "12A",
    "status": "ISSUED"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không trả password, identity document plaintext hoặc payment data.

**POST `/api/v1/tickets/verify`** — Gate/Admin

Request:

```json
{
  "pnrCode": "ABC123XYZ",
  "qrCode": "signed-qr-payload",
  "flightId": "FLT-0001"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Ticket verification completed",
  "data": {
    "valid": true,
    "ticketId": "TKT-0001",
    "pnrCode": "ABC123XYZ",
    "ticketStatus": "ISSUED",
    "passengerName": "Nguyen Van A",
    "cabinClass": "ECONOMY",
    "loyaltyTier": "GOLD"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Vé không `ISSUED`, sai flight hoặc quá boarding cutoff trả `422 BUSINESS_RULE_VIOLATION`.

**POST `/api/v1/tickets/{ticketId}/upgrade`** — Gate/Admin

Request:

```json
{
  "targetCabinClass": "BUSINESS",
  "reason": "LOYALTY_BENEFIT",
  "paymentReference": "provider-reference-or-null"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Ticket upgraded successfully",
  "data": {
    "ticketId": "TKT-0001",
    "oldSeatNumber": "12A",
    "seatNumber": "2A",
    "cabinClass": "BUSINESS",
    "status": "ISSUED"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Ghế Business phải được lock atomically; không còn ghế trả `409 SEAT_ALREADY_LOCKED` hoặc `422 BUSINESS_RULE_VIOLATION`. Không upgrade sau `DEPARTED`.

**POST `/api/v1/tickets/{ticketId}/use`** — Gate/Admin

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Ticket marked as used",
  "data": {
    "ticketId": "TKT-0001",
    "status": "USED",
    "usedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

### 12.3 Payment

**GET `/api/v1/payments/{paymentId}`** — Owner/Admin

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Payment retrieved successfully",
  "data": {
    "paymentId": "PAY-0001",
    "bookingId": "BKG-0001",
    "amount": "1200000.00",
    "method": "VNPAY",
    "status": "PROCESSING",
    "providerTransactionId": "provider-reference",
    "expiresAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không trả provider secret.

**GET `/api/v1/bookings/{bookingId}/payment`** — Owner/Admin

Request không có body. Response `200` trả payment summary trong payload fenced:

```json
{
  "success": true,
  "message": "Booking payment retrieved successfully",
  "data": {
    "paymentId": "PAY-0001",
    "bookingId": "BKG-0001",
    "amount": "1200000.00",
    "status": "PROCESSING",
    "expiresAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

`404 RESOURCE_NOT_FOUND` nếu chưa tạo payment.

**POST `/api/v1/payments/{paymentId}/cancel`** — Owner/Admin hoặc internal Saga

Request:

```json
{
  "reason": "Payment timeout"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Payment cancelled successfully",
  "data": {
    "paymentId": "PAY-0001",
    "status": "CANCELLED",
    "cancelledAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Chỉ cancel `PROCESSING`; trạng thái khác trả `409 INVALID_STATUS_TRANSITION`.

**POST `/api/v1/payments/{paymentId}/refund`** — Admin hoặc internal Saga

Request:

```json
{
  "reason": "TICKET_ISSUANCE_FAILED"
}
```

Response `202`:

```json
{
  "success": true,
  "message": "Refund request accepted",
  "data": {
    "paymentId": "PAY-0001",
    "status": "REFUNDED",
    "refundReference": "REF-A1B2C3D4"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Số tiền lấy từ payment completed, không tin amount client.

**POST `/api/v1/payments/providers/{provider}/callback`** — Provider signature

Request body phụ thuộc provider; bắt buộc chữ ký provider và provider transaction ID. Response `200`:

```json
{
  "success": true,
  "message": "Callback accepted",
  "data": {
    "accepted": true,
    "duplicate": false
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Sai chữ ký trả `401`; callback trùng phải idempotent và không tạo payment/event thứ hai.

### 12.4 Loyalty, voucher và notification

**GET `/api/v1/loyalty/me`**, **GET `/api/v1/loyalty/me/history`**, **GET `/api/v1/loyalty/users/{userId}`**

Các GET này không có request body. Response loyalty summary:

```json
{
  "success": true,
  "message": "Loyalty member retrieved successfully",
  "data": {
    "userId": "USR-0001",
    "tier": "SILVER",
    "pointsBalance": 1200,
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

History dùng response `200` với `items` gồm `type`, `points`, `balanceAfter`, `referenceBookingId`, `timestamp`; không có API update/delete.

**POST `/api/v1/loyalty/users/{userId}/adjustments`** — Admin/internal

Request dùng schema adjustment ở mục 7.1. Response `201`:

```json
{
  "success": true,
  "message": "Loyalty adjustment recorded",
  "data": {
    "userId": "USR-0001",
    "type": "EARN",
    "points": 100,
    "balanceAfter": 1300,
    "referenceId": "REF-A1B2C3D4",
    "timestamp": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Điểm âm hoặc làm balance âm trả `422`.

**GET `/api/v1/vouchers`**, **GET `/api/v1/vouchers/{voucherId}`**

Không có request body. Response `200`:

```json
{
  "success": true,
  "message": "Voucher retrieved successfully",
  "data": {
    "id": "VCH-0001",
    "code": "WELCOME10",
    "discountType": "PERCENT",
    "discountValue": "10.00",
    "status": "AVAILABLE",
    "expiresAt": "ISO-8601",
    "ownerUserId": "USR-0001"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

`ownerUserId` chỉ trả khi caller có quyền.

**POST `/api/v1/vouchers/validate`** — Bearer

Request dùng schema validate ở mục 7.2. Response `200`:

```json
{
  "success": true,
  "message": "Voucher is valid",
  "data": {
    "voucherId": "VCH-0001",
    "code": "WELCOME10",
    "discountType": "PERCENT",
    "discountValue": "10.00",
    "expiresAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Voucher hết hạn/đã dùng trả `422 BUSINESS_RULE_VIOLATION`.

**POST `/api/v1/vouchers/{voucherId}/redeem`** — Bearer

Request:

```json
{
  "points": 500
}
```

Response `201`:

```json
{
  "success": true,
  "message": "Voucher redeemed successfully",
  "data": {
    "voucherId": "VCH-0001",
    "code": "REWARD500",
    "pointsSpent": 500,
    "remainingPoints": 700,
    "status": "AVAILABLE",
    "expiresAt": "ISO-8601",
    "ledgerReference": "LED-A1B2C3D4"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không đủ điểm trả `422`; thao tác phải atomic.

**POST `/api/v1/vouchers`** — Admin

Request:

```json
{
  "code": "WELCOME10",
  "discountType": "PERCENT",
  "discountValue": "10.00",
  "ownerUserId": "USR-0001",
  "expiresAt": "2026-12-31T23:59:59Z"
}
```

Response `201` trả voucher đầy đủ trong payload fenced:

```json
{
  "success": true,
  "message": "Voucher created successfully",
  "data": {
    "id": "VCH-0001",
    "code": "WELCOME10",
    "discountType": "PERCENT",
    "discountValue": "10.00",
    "status": "AVAILABLE",
    "expiresAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Code trùng trả `409 RESOURCE_CONFLICT`.

**POST `/api/v1/vouchers/bulk`** — Admin

Request:

```json
{
  "quantity": 100,
  "prefix": "SEASON",
  "discountType": "FIXED",
  "discountValue": "100000.00",
  "ownerUserId": null,
  "expiresAt": "2026-12-31T23:59:59Z"
}
```

Response `202`:

```json
{
  "success": true,
  "message": "Bulk voucher issuance queued",
  "data": {
    "campaignId": "CMP-A1B2C3D4",
    "quantity": 100,
    "status": "PROCESSING"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Việc phát hành hàng loạt chạy async.

**PATCH `/api/v1/vouchers/{voucherId}/status`** — Admin

Request:

```json
{
  "status": "CANCELLED",
  "reason": "Campaign withdrawn"
}
```

Response `200`:

```json
{
  "success": true,
  "message": "Voucher status updated successfully",
  "data": {
    "voucherId": "VCH-0001",
    "status": "CANCELLED",
    "updatedAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không chuyển `USED` ngược bằng endpoint này.

**DELETE `/api/v1/vouchers/{voucherId}`** — Admin

Request không có body. Response `204`; soft delete và không xóa ledger history.

**GET `/api/v1/tier-rules`** — Public

Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Tier rules retrieved successfully",
  "data": {
    "items": [
      {
        "id": "TIR-0001",
        "tier": "GOLD",
        "minimumPoints": 10000,
        "minimumFlightMiles": 5000,
        "status": "ACTIVE"
      }
    ]
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**POST `/api/v1/tier-rules`** — Admin

Request:

```json
{
  "tier": "GOLD",
  "minimumPoints": 10000,
  "minimumFlightMiles": 5000
}
```

Response `201`:

```json
{
  "success": true,
  "message": "Tier rule created successfully",
  "data": {
    "id": "TIR-0001",
    "tier": "GOLD",
    "minimumPoints": 10000,
    "minimumFlightMiles": 5000,
    "status": "ACTIVE"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Mỗi tier chỉ có một rule active.

**PATCH `/api/v1/tier-rules/{ruleId}`** — Admin

Request:

```json
{
  "minimumPoints": 12000,
  "minimumFlightMiles": 6000
}
```

Response `200`; không nhận `id`, `tier`, `status`, timestamps.

**PATCH `/api/v1/tier-rules/{ruleId}/status`** — Admin

Request:

```json
{
  "status": "INACTIVE",
  "reason": "Policy revision"
}
```

Response `200`; không được inactivate rule nếu hệ thống không còn rule active thay thế.

**DELETE `/api/v1/tier-rules/{ruleId}`** — Admin

Request không có body. Response `204`; soft delete.

**GET `/api/v1/notifications`** và **GET `/api/v1/notifications/{notificationId}`**

Không có request body. Response `200`:

```json
{
  "success": true,
  "message": "Notification retrieved successfully",
  "data": {
    "id": "NTF-0001",
    "channel": "EMAIL",
    "template": "TICKET_ISSUED",
    "status": "SENT",
    "timestamp": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

`providerResponse` chỉ trả cho Admin và phải được redact.

**POST `/api/v1/notifications/campaigns`** — Admin

Request:

```json
{
  "template": "SUMMER_PROMOTION",
  "channels": ["EMAIL"],
  "audience": {
    "tiers": ["GOLD", "DIAMOND"]
  },
  "scheduledAt": "2026-09-15T08:00:00Z"
}
```

Response `201`:

```json
{
  "success": true,
  "message": "Notification campaign created",
  "data": {
    "campaignId": "CMP-A1B2C3D4",
    "status": "SCHEDULED",
    "scheduledAt": "ISO-8601"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**POST `/api/v1/notifications/campaigns/{campaignId}/send`** — Admin

Request không có body. Response `202`:

```json
{
  "success": true,
  "message": "Notification campaign queued",
  "data": {
    "campaignId": "CMP-A1B2C3D4",
    "status": "QUEUED"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Gửi thực tế qua RabbitMQ.

### 12.5 Reports

**GET `/api/v1/reports/dashboard`** — Admin

Query bắt buộc `from`, `to` hoặc `preset` (`TODAY`, `YESTERDAY`, `LAST_WEEK`). Request không có body. Response `200` dùng metric schema mục 9.

**GET `/api/v1/reports/revenue`** — Admin

Query bắt buộc `from`, `to`, tùy chọn `groupBy` (`airline`, `route`, `day`), `page`, `pageSize`. Giới hạn khoảng ngày và metadata `pagination` theo mục 9. Request không có body. Schema response thành công (chiều hãng/tuyến hiện trả `503` nếu thiếu dữ liệu):

```json
{
  "success": true,
  "message": "Revenue report retrieved successfully",
  "data": {
    "groupBy": "day",
    "items": [
      {
        "key": "2026-10-01",
        "revenue": "125000000.00",
        "bookingCount": 120
      }
    ],
    "from": "ISO-8601",
    "to": "ISO-8601",
    "pagination": {"page": 1, "pageSize": 50, "total": 1, "totalPages": 1}
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**GET `/api/v1/reports/load-factor`** — Admin

Query `from`, `to`, optional `flightId`. Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Load factor report retrieved successfully",
  "data": {
    "soldSeats": 180,
    "totalSeats": 240,
    "loadFactor": 0.75,
    "from": "ISO-8601",
    "to": "ISO-8601",
    "flightId": "FLT-0001"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

**GET `/api/v1/reports/snapshots`** — Admin

Query `snapshotType`, `from`, `to`, `page`, `pageSize`. Giới hạn khoảng ngày và metadata `pagination` theo mục 9. Request không có body. Response `200`:

```json
{
  "success": true,
  "message": "Report snapshots retrieved successfully",
  "data": {
    "items": [
      {
        "snapshotType": "DAILY",
        "periodStart": "ISO-8601",
        "periodEnd": "ISO-8601",
        "generatedAt": "ISO-8601",
        "metrics": {}
      }
    ],
    "pagination": {"page": 1, "pageSize": 50, "total": 1, "totalPages": 1}
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

Không trả dữ liệu giao dịch raw.

**POST `/api/v1/reports/snapshots/rebuild`** — Admin

Request:

```json
{
  "snapshotType": "DAILY",
  "from": "2026-09-01T00:00:00Z",
  "to": "2026-09-10T23:59:59Z"
}
```

Response `202`:

```json
{
  "success": true,
  "message": "Report rebuild queued",
  "data": {
    "jobId": "JOB-A1B2C3D4",
    "status": "QUEUED"
  },
  "error": null,
  "timestamp": "ISO-8601",
  "requestId": "REQ-A1B2C3D4"
}
```

## 13. API security and operational requirements

- Mọi mutation phải ghi audit event phù hợp với bounded context.
- API payment bắt buộc `Idempotency-Key`; request retry không được tạo giao dịch thứ hai.
- Body, query và path phải validate trước khi gọi service; lỗi validation trả `400 VALIDATION_ERROR`.
- Không log password, access token, refresh token, identity document plaintext, payment credential hoặc provider secret.
- Gateway và service đặt timeout; timeout không được tự động retry mutation nếu request không có idempotency guarantee.
- OpenAPI/contract tests phải kiểm tra status code, response envelope, enum, authorization và error code theo tài liệu này.
- API không expose database schema, foreign key nội bộ hoặc MongoDB document raw nếu không cần cho contract.
