# AERO_SOA — Đặc tả Database

**Phiên bản:** 2.0  
**Nguồn nghiệp vụ:** `shared/docs/SRS.md`  
**Mô hình:** Database per Service, PostgreSQL cho giao dịch, MongoDB cho document/audit, Redis cho cache/lock/session.

## 1. Quy ước chung

- Mỗi service chỉ đọc/ghi database của mình. UUID trỏ sang service khác là **external reference**, không tạo foreign key chéo database.
- Tất cả thời gian dùng `TIMESTAMPTZ`/UTC. Tiền dùng `NUMERIC(12,2)` và không dùng floating point.
- Các bảng nghiệp vụ mutable dùng `deleted_at TIMESTAMPTZ NULL`; truy vấn thông thường luôn thêm `deleted_at IS NULL`. Xóa dữ liệu là cập nhật `deleted_at`, không dùng `DELETE` trong nghiệp vụ.
- `loyalty_transaction_history`, `activity_logs`, `flight_status_updates`, `notification_logs` và `saga_instance_states` là audit/recovery data: append-only hoặc cập nhật có kiểm soát theo đặc tả, không soft delete.
- Mọi cột `status` đều dùng PostgreSQL enum tương ứng. Enum là allow-list ở tầng database; chuyển trạng thái hợp lệ vẫn phải được kiểm tra ở service layer.
- `updated_at` phải được cập nhật trong cùng transaction với thay đổi dữ liệu. Các index nghiệp vụ thường dùng partial index `WHERE deleted_at IS NULL`.

## 2. Ownership và ánh xạ lưu trữ

| Database/service | PostgreSQL | MongoDB | Redis |
| --- | --- | --- | --- |
| `identity_db` | `users` | `notification_logs`, `notification_campaigns`, `activity_logs` | refresh token, JWT blacklist, gate session |
| `flight_db` | `airports`, `airlines`, `planes`, `flights` | `flight_status_updates` | flight search cache |
| `booking_db` | `seats`, `bookings`, `tickets` | `saga_instance_states`, `activity_logs` | seat locks |
| `payment_db` | `payments`, `payment_transactions`, `refunds` | - | payment idempotency |
| `loyalty_db` | `loyalty_members`, `vouchers`, `vouchers_members`, `tier_rules`, `loyalty_command_receipts` | `loyalty_transaction_history`, `processed_commands`, `voucher_audit_trail`, `loyalty_flight_events` | - |
| `reporting_db` | - | `daily_revenue`, `flight_occupancy`, `flight_dimensions`, `route_popularity`, `processed_events`, `report_snapshots` | - |

## 3. PostgreSQL enum catalog

Các enum dưới đây là toàn bộ enum được dùng trong DDL. Không dùng giá trị ngoài danh sách.

```sql
CREATE TYPE user_role AS ENUM ('PASSENGER', 'ADMIN');
CREATE TYPE user_status AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE');
CREATE TYPE airport_status AS ENUM ('ACTIVE', 'UNDER_MAINTENANCE', 'INACTIVE');
CREATE TYPE airline_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE plane_status AS ENUM ('ACTIVE', 'MAINTENANCE', 'RETIRED', 'INACTIVE');
CREATE TYPE flight_status AS ENUM ('SCHEDULED', 'DELAYED', 'BOARDING', 'DEPARTED', 'COMPLETED', 'CANCELLED');
CREATE TYPE cabin_class AS ENUM ('ECONOMY', 'BUSINESS');
CREATE TYPE seat_status AS ENUM ('AVAILABLE', 'LOCKED', 'SOLD', 'BLOCKED');
CREATE TYPE booking_status AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED');
CREATE TYPE ticket_status AS ENUM ('LOCKED', 'ISSUED', 'VOIDED', 'USED');
CREATE TYPE payment_method AS ENUM ('MOMO', 'STRIPE');
CREATE TYPE payment_status AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED');
CREATE TYPE transaction_type AS ENUM ('PAYMENT', 'REFUND');
CREATE TYPE transaction_status AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
CREATE TYPE refund_status AS ENUM ('PENDING', 'COMPLETED', 'FAILED');
CREATE TYPE discount_type AS ENUM ('PERCENT', 'FIXED');
CREATE TYPE voucher_status AS ENUM ('AVAILABLE', 'USED', 'EXPIRED', 'CANCELLED');
CREATE TYPE loyalty_tier AS ENUM ('SILVER', 'GOLD', 'DIAMOND');
CREATE TYPE tier_rule_status AS ENUM ('ACTIVE', 'INACTIVE');
```

MongoDB không dùng PostgreSQL `ENUM`, nhưng các field enum trong document vẫn là allow-list bắt buộc ở schema validation/application layer:

```text
saga_current_step: STARTED | SEATS_LOCKED | VOUCHER_APPLIED | PAYMENT_PROCESSING | PAYMENT_COMPLETED | TICKET_ISSUED | CONFIRMED | POINTS_CREDITED | NOTIFIED | COMPLETED
saga_status: IN_PROGRESS | COMPLETED | COMPENSATING | FAILED | REFUND_PENDING | MANUAL_REVIEW | CANCELLED | EXPIRED
saga_step_result: SUCCESS | FAILED | COMPENSATED
```

## 4. DDL PostgreSQL

**Quy ước bắt buộc được cập nhật:** Các giá trị có vòng đời nghiệp vụ sử dụng PostgreSQL `ENUM`, không dùng `VARCHAR` kèm `CHECK`. `users.role` dùng `user_role`, `seats.cabin_class` và `tickets.cabin_class` dùng `cabin_class`. Các bảng nghiệp vụ có thể vô hiệu hóa bản ghi dùng `deleted_at TIMESTAMPTZ NULL` để soft delete; bản ghi audit immutable, lịch sử điểm và trạng thái Saga không được soft delete hoặc cập nhật/xóa. Chi tiết type, DDL, Mongoose schema và Redis contract nằm trong `shared/docs/Database_Design.md`. Do mô hình Database per Service, khóa ngoại chỉ tồn tại trong cùng database; UUID tham chiếu service khác là external reference và phải được kiểm tra qua API/event.

PostgreSQL lưu trữ dữ liệu nghiệp vụ lõi, đòi hỏi tính toàn vẹn tham chiếu và giao dịch ACID nghiêm ngặt.

**Bảng `users`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| password_hash | VARCHAR(255) | NULL (nếu chỉ đăng nhập Google) |
| full_name | VARCHAR(255) | NOT NULL |
| role | `user_role` | NOT NULL, DEFAULT 'PASSENGER' |
| status | `user_status` | NOT NULL, DEFAULT 'PENDING_VERIFICATION' |
| google_id | VARCHAR(255) | UNIQUE, NULL |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `idx_users_email` (UNIQUE), `idx_users_role` |

**Bảng `airports`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| iata_code | CHAR(3) | UNIQUE, NOT NULL |
| icao_code | CHAR(4) | UNIQUE, NOT NULL |
| name | VARCHAR(255) | NOT NULL |
| city | VARCHAR(100) | NOT NULL |
| country | VARCHAR(100) | NOT NULL |
| status | `airport_status` | NOT NULL, DEFAULT 'ACTIVE' |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |

**Bảng `airlines`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| code | VARCHAR(10) | UNIQUE, NOT NULL |
| name | VARCHAR(255) | NOT NULL |
| country | VARCHAR(100) | NOT NULL |
| status | `airline_status` | NOT NULL, DEFAULT 'ACTIVE' |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |

**Bảng `planes`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| airline_id | UUID | FK → airlines(id), NOT NULL |
| registration_code | VARCHAR(20) | UNIQUE, NOT NULL |
| max_seats | INTEGER | NOT NULL, CHECK (max_seats > 0) |
| cabin_layout | JSONB | NOT NULL — sơ đồ hàng/cột theo hạng ghế |
| status | `plane_status` | NOT NULL, DEFAULT 'ACTIVE' |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `idx_planes_airline_id` |

**Bảng `flights`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| flight_number | VARCHAR(10) | NOT NULL |
| airline_id | UUID | FK → airlines(id), NOT NULL |
| plane_id | UUID | FK → planes(id), NOT NULL |
| departure_airport_id | UUID | FK → airports(id), NOT NULL |
| arrival_airport_id | UUID | FK → airports(id), NOT NULL |
| departure_time | TIMESTAMPTZ | NOT NULL |
| arrival_time | TIMESTAMPTZ | NOT NULL, CHECK (arrival_time > departure_time) |
| status | `flight_status` | NOT NULL, DEFAULT 'SCHEDULED' |
| base_price_economy | NUMERIC(12,2) | NOT NULL |
| base_price_business | NUMERIC(12,2) | NOT NULL |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `idx_flights_departure_airport_time` (composite: departure_airport_id, departure_time), `idx_flights_status` |

**Bảng `seats`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| flight_id | UUID | External reference tới `flight_db.flights(id)`, NOT NULL |
| seat_number | VARCHAR(5) | NOT NULL |
| cabin_class | `cabin_class` | NOT NULL |
| status | `seat_status` | NOT NULL, DEFAULT 'AVAILABLE' |
| lock_token | UUID | Nullable; ownership/fencing token của Redis lock |
| locked_until | TIMESTAMPTZ | Nullable; thời điểm hết hạn được DB xác nhận |
| version | BIGINT | NOT NULL, DEFAULT 0; optimistic-lock version |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Constraint:** | | UNIQUE (flight_id, seat_number) |
| **Index:** | | `idx_seats_flight_status` (composite: flight_id, status) — tối ưu truy vấn sơ đồ ghế trống |

**Bảng `bookings`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| user_id | UUID | External reference tới `identity_db.users(id)`, NOT NULL |
| flight_id | UUID | External reference tới `flight_db.flights(id)`, NOT NULL |
| voucher_id | UUID | External reference tới `loyalty_db.vouchers(id)`, NULL |
| status | `booking_status` | NOT NULL, DEFAULT 'PENDING_PAYMENT' |
| total_amount | NUMERIC(12,2) | NOT NULL |
| saga_id | UUID | NOT NULL — tham chiếu instance Saga tương ứng |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `idx_bookings_user_id`, `idx_bookings_status` |

**Bảng `tickets`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| booking_id | UUID | FK → bookings(id), NOT NULL |
| seat_id | UUID | FK → seats(id), NOT NULL — tối đa 1 vé chưa VOIDED và chưa soft-delete cho mỗi ghế; giữ vé VOIDED để audit |
| pnr_code | VARCHAR(10) | UNIQUE, NOT NULL |
| status | `ticket_status` | NOT NULL, DEFAULT 'LOCKED' |
| cabin_class | `cabin_class` | NOT NULL |
| passenger_full_name | VARCHAR(255) | NOT NULL; tên hành khách tại thời điểm đặt vé |
| passenger_identity_document | VARCHAR(2048) | NULL; giấy tờ tại thời điểm đặt vé |
| upgrade_payment_reference | VARCHAR(120) | NULL; idempotency reference cho nâng hạng, unique khi có giá trị |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `idx_tickets_pnr` (UNIQUE), `idx_tickets_booking_id` |

**Bảng `payments`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| booking_id | UUID | External reference tới `booking_db.bookings(id)`, NOT NULL |
| idempotency_key | VARCHAR(100) | UNIQUE, NOT NULL |
| amount | NUMERIC(12,2) | NOT NULL, CHECK (amount >= 0) |
| method | `payment_method` | NOT NULL |
| status | `payment_status` | NOT NULL, DEFAULT 'PROCESSING' |
| provider_transaction_id | VARCHAR(255) | Mã giao dịch từ cổng thanh toán (MoMo/Stripe) |
| expires_at | TIMESTAMPTZ | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `uq_payments_idempotency_active` (UNIQUE), `idx_payments_booking_status` |

**Bảng `payment_transactions`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| payment_id | UUID | FK → payments(id), NOT NULL |
| type | `transaction_type` | NOT NULL ('PAYMENT', 'REFUND') |
| amount | NUMERIC(12,2) | NOT NULL, CHECK (amount >= 0) |
| status | `transaction_status` | NOT NULL, DEFAULT 'PENDING' |
| provider_transaction_id | VARCHAR(255) | Mã giao dịch đối soát từ cổng |
| raw_response | JSONB | Payload phản hồi từ cổng thanh toán (IPN/webhook) |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() — append-only audit trail |
| **Index:** | | `idx_payment_transactions_payment_id`, `idx_payment_transactions_provider_tx` |

**Bảng `refunds`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK (tương ứng `refundReference` trong API response) |
| payment_id | UUID | FK → payments(id), NOT NULL, UNIQUE (1 payment chỉ refund 1 lần duy nhất) |
| amount | NUMERIC(12,2) | NOT NULL, CHECK (amount > 0) — hoàn toàn bộ số tiền |
| reason | VARCHAR(255) | NOT NULL — lý do hoàn tiền (FR-PAY-05) |
| status | `refund_status` | NOT NULL, DEFAULT 'PENDING' |
| provider_refund_id | VARCHAR(255) | Mã giao dịch hoàn tiền từ cổng đối tác |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |
| **Index:** | | `uq_refunds_payment_id_active` (UNIQUE), `idx_refunds_status` |

**Bảng `vouchers`** (Catalog voucher & số điểm cần để đổi — không lưu trạng thái sử dụng hay người sở hữu)

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| code | VARCHAR(30) | UNIQUE (active), NOT NULL |
| discount_type | `discount_type` | NOT NULL |
| discount_value | NUMERIC(12,2) | NOT NULL |
| points_cost | INTEGER | NOT NULL, DEFAULT 0, CHECK (points_cost >= 0) |
| expires_at | TIMESTAMPTZ | NOT NULL |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |

**Bảng `vouchers_members`** (Ví voucher sở hữu riêng của từng hội viên)

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| voucher_id | UUID | FK → `vouchers(id)`, NOT NULL |
| code | VARCHAR(30) | NOT NULL |
| discount_type | `discount_type` | NOT NULL |
| discount_value | NUMERIC(12,2) | NOT NULL |
| status | `voucher_status` | NOT NULL, DEFAULT 'AVAILABLE' |
| expires_at | TIMESTAMPTZ | NOT NULL |
| owner_user_id | UUID | External reference tới `identity_db.users(id)`, NOT NULL |
| used_by_booking_id | UUID | External reference tới `booking_db.bookings(id)`, NULL |
| used_at | TIMESTAMPTZ | NULL |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |

**Bảng `loyalty_members`**

| Cột | Kiểu dữ liệu | Ràng buộc |
| --- | --- | --- |
| id | UUID | PK |
| user_id | UUID | External reference tới `identity_db.users(id)`, UNIQUE, NOT NULL |
| tier | `loyalty_tier` | NOT NULL, DEFAULT 'SILVER' |
| points_balance | INTEGER | NOT NULL, DEFAULT 0, CHECK (points_balance >= 0) — ràng buộc điểm không âm ngay ở tầng DB |
| flight_miles | INTEGER | NOT NULL, DEFAULT 0, CHECK (flight_miles >= 0) — tổng dặm bay tích lũy để xét hạng |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() |
| deleted_at | TIMESTAMPTZ | NULL — soft delete |

Các block sau chạy trong database tương ứng. `CREATE EXTENSION` cần quyền quản trị hoặc được chuẩn bị trong migration bootstrap.

### 4.1 `identity_db`

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE user_role AS ENUM ('PASSENGER', 'ADMIN');
CREATE TYPE user_status AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE');

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255),
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    date_of_birth DATE,
    identity_document_encrypted TEXT,
    role user_role NOT NULL DEFAULT 'PASSENGER',
    status user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
    google_id VARCHAR(255),
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT users_email_lower_chk CHECK (email = lower(email))
);
CREATE UNIQUE INDEX uq_users_email_active ON users (email) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_google_id_active ON users (google_id) WHERE google_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_users_role_status ON users (role, status) WHERE deleted_at IS NULL;
```

### 4.2 `flight_db`

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE airport_status AS ENUM ('ACTIVE', 'UNDER_MAINTENANCE', 'INACTIVE');
CREATE TYPE airline_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE plane_status AS ENUM ('ACTIVE', 'MAINTENANCE', 'RETIRED', 'INACTIVE');
CREATE TYPE flight_status AS ENUM ('SCHEDULED', 'DELAYED', 'BOARDING', 'DEPARTED', 'COMPLETED', 'CANCELLED');

CREATE TABLE airports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  iata_code CHAR(3) NOT NULL,
  icao_code CHAR(4) NOT NULL,
  name VARCHAR(255) NOT NULL,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,
  timezone VARCHAR(64) NOT NULL,
  status airport_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
    CONSTRAINT airports_iata_chk CHECK (iata_code = upper(iata_code)),
    CONSTRAINT airports_icao_chk CHECK (icao_code = upper(icao_code))
);
CREATE UNIQUE INDEX uq_airports_iata_active ON airports (iata_code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_airports_icao_active ON airports (icao_code) WHERE deleted_at IS NULL;

CREATE TABLE airlines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(10) NOT NULL,
  name VARCHAR(255) NOT NULL,
  country VARCHAR(100) NOT NULL,
  status airline_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_airlines_code_active ON airlines (code) WHERE deleted_at IS NULL;

CREATE TABLE planes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  airline_id UUID NOT NULL REFERENCES airlines(id),
  registration_code VARCHAR(20) NOT NULL,
  max_seats INTEGER NOT NULL CHECK (max_seats > 0),
  cabin_layout JSONB NOT NULL,
  status plane_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_planes_registration_active ON planes (registration_code) WHERE deleted_at IS NULL;
CREATE INDEX idx_planes_airline_status ON planes (airline_id, status) WHERE deleted_at IS NULL;

CREATE TABLE flights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_number VARCHAR(10) NOT NULL,
  airline_id UUID NOT NULL REFERENCES airlines(id),
  plane_id UUID NOT NULL REFERENCES planes(id),
  departure_airport_id UUID NOT NULL REFERENCES airports(id),
  arrival_airport_id UUID NOT NULL REFERENCES airports(id),
  departure_time TIMESTAMPTZ NOT NULL,
  arrival_time TIMESTAMPTZ NOT NULL,
  status flight_status NOT NULL DEFAULT 'SCHEDULED',
  base_price_economy NUMERIC(12,2) NOT NULL CHECK (base_price_economy >= 0),
  base_price_business NUMERIC(12,2) NOT NULL CHECK (base_price_business >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
    CONSTRAINT flights_route_chk CHECK (departure_airport_id <> arrival_airport_id),
    CONSTRAINT flights_time_chk CHECK (arrival_time > departure_time)
);
CREATE INDEX idx_flights_search ON flights (departure_airport_id, arrival_airport_id, departure_time) WHERE deleted_at IS NULL;
CREATE INDEX idx_flights_status ON flights (status, departure_time) WHERE deleted_at IS NULL;

CREATE TABLE flight_outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  routing_key VARCHAR(128) NOT NULL,
  payload JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claim_token UUID,
  claimed_by VARCHAR(100),
  lease_expires_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ
);
CREATE INDEX idx_flight_outbox_status_created ON flight_outbox_events (status, next_attempt_at, created_at);
CREATE INDEX idx_flight_outbox_lease ON flight_outbox_events (status, lease_expires_at);

CREATE TABLE flight_inbox_events (
  message_id UUID PRIMARY KEY,
  event_type VARCHAR(64) NOT NULL,
  producer VARCHAR(64),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 4.3 `booking_db`

`user_id`, `voucher_id` và `saga_id` là UUID external reference; không tạo FK tới database khác.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE cabin_class AS ENUM ('ECONOMY', 'BUSINESS');
CREATE TYPE seat_status AS ENUM ('AVAILABLE', 'LOCKED', 'SOLD', 'BLOCKED');
CREATE TYPE booking_status AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED');
CREATE TYPE ticket_status AS ENUM ('LOCKED', 'ISSUED', 'VOIDED', 'USED');

CREATE TABLE seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id UUID NOT NULL,
  seat_number VARCHAR(5) NOT NULL,
  cabin_class cabin_class NOT NULL,
  status seat_status NOT NULL DEFAULT 'AVAILABLE',
  lock_token UUID,
  locked_until TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_seats_flight_number_active ON seats (flight_id, seat_number) WHERE deleted_at IS NULL;
CREATE INDEX idx_seats_flight_status ON seats (flight_id, status) WHERE deleted_at IS NULL;

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  flight_id UUID NOT NULL,
  voucher_id UUID,
  status booking_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  subtotal_amount NUMERIC(12,2) NOT NULL CHECK (subtotal_amount >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  saga_id UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_bookings_user_status ON bookings (user_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_bookings_expiry ON bookings (status, expires_at) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_bookings_saga_active ON bookings (saga_id) WHERE deleted_at IS NULL;

CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  seat_id UUID NOT NULL REFERENCES seats(id),
  pnr_code VARCHAR(10) NOT NULL,
  status ticket_status NOT NULL DEFAULT 'LOCKED',
  cabin_class cabin_class NOT NULL,
  passenger_full_name VARCHAR(255) NOT NULL,
  passenger_identity_document VARCHAR(2048),
  upgrade_payment_reference VARCHAR(120),
  issued_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_tickets_seat_active ON tickets (seat_id) WHERE deleted_at IS NULL AND status <> 'VOIDED';
CREATE UNIQUE INDEX uq_tickets_pnr_active ON tickets (pnr_code) WHERE deleted_at IS NULL;
CREATE INDEX idx_tickets_booking_status ON tickets (booking_id, status) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_tickets_upgrade_payment_ref ON tickets (upgrade_payment_reference)
  WHERE upgrade_payment_reference IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE booking_outbox_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL UNIQUE,
  saga_id UUID NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  exchange_name VARCHAR(120) NOT NULL,
  routing_key VARCHAR(120) NOT NULL,
  payload TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claim_token UUID,
  claimed_by VARCHAR(100),
  lease_expires_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ
);
CREATE INDEX idx_booking_outbox_pending ON booking_outbox_messages (status, next_attempt_at, created_at);
CREATE INDEX idx_booking_outbox_lease ON booking_outbox_messages (status, lease_expires_at);
CREATE INDEX idx_booking_outbox_saga ON booking_outbox_messages (saga_id, created_at);

CREATE TABLE booking_inbox_messages (
  event_id UUID PRIMARY KEY,
  saga_id UUID NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_booking_inbox_saga ON booking_inbox_messages (saga_id, received_at);
```

### 4.4 `payment_db`

`booking_id` là external reference tới `booking_db`; số tiền luôn lấy từ booking snapshot do Payment Service xác minh, không lấy từ request client. Bảng `payment_transactions` lưu vết lịch sử giao dịch (audit log), bảng `refunds` quản lý hoàn tiền (chỉ cho phép refund 1 lần toàn bộ tiền theo ràng buộc UNIQUE trên `payment_id`).

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE payment_method AS ENUM ('MOMO', 'STRIPE');
CREATE TYPE payment_status AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED');
CREATE TYPE transaction_type AS ENUM ('PAYMENT', 'REFUND');
CREATE TYPE transaction_status AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
CREATE TYPE refund_status AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL,
  idempotency_key VARCHAR(100) NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  method payment_method NOT NULL,
  status payment_status NOT NULL DEFAULT 'PROCESSING',
  provider_transaction_id VARCHAR(255),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_payments_idempotency_active ON payments (idempotency_key) WHERE deleted_at IS NULL;
CREATE INDEX idx_payments_booking_status ON payments (booking_id, status) WHERE deleted_at IS NULL;

CREATE TABLE payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id),
  type transaction_type NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  status transaction_status NOT NULL DEFAULT 'PENDING',
  provider_transaction_id VARCHAR(255),
  raw_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_transactions_payment_id ON payment_transactions (payment_id);
CREATE INDEX idx_payment_transactions_provider_tx ON payment_transactions (provider_transaction_id);

CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason VARCHAR(255) NOT NULL,
  status refund_status NOT NULL DEFAULT 'PENDING',
  provider_refund_id VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_refunds_payment_id_active ON refunds (payment_id) WHERE deleted_at IS NULL;

CREATE TABLE outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type VARCHAR(100) NOT NULL,
  aggregate_id UUID NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  event_version INT NOT NULL DEFAULT 1,
  payload JSONB NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
  retry_count INT NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ
);
CREATE INDEX idx_outbox_events_status ON outbox_events (status, created_at);
CREATE INDEX idx_refunds_status ON refunds (status) WHERE deleted_at IS NULL;
```

### 4.5 `loyalty_db`

`user_id` là external reference tới `identity_db`. `tier_rules` được bổ sung để đáp ứng yêu cầu Admin cấu hình ngưỡng hạng, không hard-code trong service.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE discount_type AS ENUM ('PERCENT', 'FIXED');
CREATE TYPE voucher_status AS ENUM ('AVAILABLE', 'USED', 'EXPIRED', 'CANCELLED');
CREATE TYPE loyalty_tier AS ENUM ('SILVER', 'GOLD', 'DIAMOND');
CREATE TYPE tier_rule_status AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE loyalty_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tier loyalty_tier NOT NULL DEFAULT 'SILVER',
  points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  flight_miles INTEGER NOT NULL DEFAULT 0 CHECK (flight_miles >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_loyalty_members_user_active ON loyalty_members (user_id) WHERE deleted_at IS NULL;

CREATE TABLE tier_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tier loyalty_tier NOT NULL,
  minimum_points INTEGER NOT NULL CHECK (minimum_points >= 0),
  minimum_flight_miles INTEGER NOT NULL DEFAULT 0 CHECK (minimum_flight_miles >= 0),
  status tier_rule_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_tier_rules_active ON tier_rules (tier) WHERE deleted_at IS NULL;

CREATE TABLE vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(30) NOT NULL,
  discount_type discount_type NOT NULL,
  discount_value NUMERIC(12,2) NOT NULL CHECK (discount_value > 0),
  points_cost INTEGER NOT NULL DEFAULT 0 CHECK (points_cost >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT vouchers_percent_chk CHECK (discount_type <> 'PERCENT' OR discount_value <= 100)
);
CREATE UNIQUE INDEX uq_vouchers_code_active ON vouchers (code) WHERE deleted_at IS NULL;

CREATE TABLE vouchers_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id UUID NOT NULL REFERENCES vouchers(id),
  code VARCHAR(30) NOT NULL,
  discount_type discount_type NOT NULL,
  discount_value NUMERIC(12,2) NOT NULL CHECK (discount_value > 0),
  status voucher_status NOT NULL DEFAULT 'AVAILABLE',
  expires_at TIMESTAMPTZ NOT NULL,
  owner_user_id UUID NOT NULL,
  used_by_booking_id UUID,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT vouchers_members_percent_chk CHECK (discount_type <> 'PERCENT' OR discount_value <= 100)
);
CREATE INDEX idx_vouchers_members_owner_status ON vouchers_members (owner_user_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_vouchers_members_code_owner ON vouchers_members (code, owner_user_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_vouchers_members_welcome_once ON vouchers_members (owner_user_id, code) WHERE code = 'WELCOME10' AND deleted_at IS NULL;

CREATE TABLE loyalty_command_receipts (
  command_id UUID PRIMARY KEY,
  operation_key VARCHAR(100) NOT NULL UNIQUE,
  request_hash VARCHAR(64) NOT NULL,
  result_event JSONB NOT NULL,
  audit_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## 5. MongoDB schemas

MongoDB lưu trữ dữ liệu có lược đồ linh hoạt, tần suất ghi cao, hoặc mang tính lịch sử/audit — không đòi hỏi ràng buộc quan hệ chặt như PostgreSQL.

**Collection `flight_status_updates`**

``` json
{
  "_id": "ObjectId",
  "flight_id": "UUID (ref PostgreSQL)",
  "previous_status": "SCHEDULED",
  "new_status": "DELAYED",
  "old_data": "object",
  "new_data": "object",
  "reason": "string",
  "changed_by": "UUID | SYSTEM",
  "timestamp": "ISODate"
}
```

Chỉ mục: `{flight_id: 1, timestamp: -1}` phục vụ truy vấn lịch sử trạng thái theo chuyến bay.

**Collection `activity_logs`**

```json
{
  "_id": "ObjectId",
  "actor_id": "UUID",
  "actor_role": "ADMIN | PASSENGER",
  "action": "string (ví dụ: SEAT_UPGRADE, VOUCHER_ISSUED)",
  "target_entity": "string",
  "target_id": "UUID",
  "metadata": "object (linh hoạt theo loại hành động)",
  "timestamp": "ISODate"
}
```

**Collection `saga_instance_states`**

```json
{
  "_id": "saga_id (UUID)",
  "booking_id": "UUID",
  "user_id": "UUID",
  "flight_id": "UUID",
  "current_step": "STARTED | SEATS_LOCKED | VOUCHER_APPLIED | PAYMENT_PROCESSING | PAYMENT_COMPLETED | TICKET_ISSUED | CONFIRMED | POINTS_CREDITED | NOTIFIED | COMPLETED",
  "status": "IN_PROGRESS | COMPLETED | COMPENSATING | FAILED | REFUND_PENDING | MANUAL_REVIEW | CANCELLED | EXPIRED",
  "step_history": [
    { "step": "SEAT_LOCKED", "timestamp": "ISODate", "result": "SUCCESS" }
  ],
  "compensation_log": [],
  "seat_lock_owner": "UUID | null",
  "payment_id": "UUID | null",
  "voucher_id": "UUID | null",
  "amount_snapshot": "decimal string",
  "last_command_id": "UUID | null",
  "last_event_id": "UUID | null",
  "attempts": 0,
  "next_retry_at": "ISODate | null",
  "version": 1,
  "created_at": "ISODate",
  "updated_at": "ISODate"
}
```

Đây là collection then chốt phục vụ khả năng phục hồi (recovery) sau sự cố của Saga Orchestrator.

**Collection `loyalty_transaction_history`**

```json
{
  "_id": "ObjectId",
  "user_id": "UUID",
  "type": "EARN | REDEEM | REFUND",
  "points": "integer",
  "balance_after": "integer",
  "reference_booking_id": "UUID | null",
  "timestamp": "ISODate"
}
```

**Collection `notification_logs`**

```json
{
  "_id": "ObjectId",
  "event_id": "UUID",
  "user_id": "UUID",
  "channel": "EMAIL | SMS | PUSH",
  "template": "string",
  "status": "SENT | FAILED | RETRYING",
  "provider_response": "object",
  "timestamp": "ISODate"
}
```

Chỉ mục unique `{event_id: 1, channel: 1}` bảo đảm idempotency độc lập theo từng kênh. Index dùng partial filter cho phép đọc dữ liệu lịch sử được tạo trước khi `event_id` trở thành bắt buộc; mọi bản ghi mới qua service phải có `event_id`.

**Collection `notification_campaigns`**

```json
{
  "_id": "ObjectId",
  "campaign_id": "UUID (unique)",
  "template": "string",
  "channels": ["EMAIL | SMS | PUSH"],
  "audience": "object",
  "title": "string | null",
  "data": "object | null",
  "status": "SCHEDULED | QUEUED",
  "scheduled_at": "ISODate",
  "last_enqueue_error": {
    "message": "internal error summary",
    "occurred_at": "ISODate"
  },
  "created_at": "ISODate",
  "updated_at": "ISODate"
}
```

Campaign được tạo ở trạng thái `SCHEDULED`. Chỉ cập nhật thành `QUEUED` sau khi RabbitMQ publisher confirm thành công. Khi publish thất bại, campaign giữ nguyên `SCHEDULED` và chỉ lưu thông tin lỗi nội bộ đã giới hạn độ dài; API không expose trường lỗi này.

Chỉ mục: `{campaign_id: 1}` unique và `{status: 1, scheduled_at: 1}`.

Các schema dưới đây dùng Mongoose 8+. Các field lõi là required/enumerated; `metadata`, `old_data`, `new_data`, `provider_response` linh hoạt theo nghiệp vụ. Các collection audit bật `immutable` cho thời điểm tạo và không expose `findOneAndUpdate/delete` trong repository.

### 5.1 `flight_status_updates`

```javascript
const { Schema, model } = require('mongoose');

const stepSchema = new Schema({
  step: {
    type: String,
    enum: ['SEAT_LOCKED', 'VOUCHER_APPLIED', 'PAYMENT_PROCESSING', 'TICKET_ISSUED', 'POINTS_CREDITED', 'NOTIFIED'],
    required: true
  },
  timestamp: {
    type: Date,
    required: true
  },
  result: {
    type: String,
    enum: ['SUCCESS', 'FAILED', 'COMPENSATED'],
    required: true
  }
}, {
  _id: false
});

const flightStatusUpdateSchema = new Schema({
  flight_id: {
    type: String,
    required: true,
    index: true
  },
  previous_status: {
    type: String,
    enum: ['SCHEDULED', 'DELAYED', 'BOARDING', 'DEPARTED', 'CANCELLED'],
    required: true
  },
  new_status: {
    type: String,
    enum: ['SCHEDULED', 'DELAYED', 'BOARDING', 'DEPARTED', 'CANCELLED'],
    required: true
  },
  old_data: {
    type: Schema.Types.Mixed
  },
  new_data: {
    type: Schema.Types.Mixed
  },
  reason: String,
  changed_by: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, {
  collection: 'flight_status_updates',
  versionKey: false
});
flightStatusUpdateSchema.index({ flight_id: 1, timestamp: -1 });
```

### 5.2 `activity_logs`

``` javascript
const activityLogSchema = new Schema({
  actor_id: {
    type: String,
    required: true
  },
  actor_role: {
    type: String,
    enum: ['ADMIN', 'PASSENGER', 'SYSTEM'],
    required: true
  },
  action: {
    type: String,
    required: true
  },
  target_entity: {
    type: String,
    required: true
  },
  target_id: String,
  metadata: {
    type: Schema.Types.Mixed
  },
  timestamp: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, {
  collection: 'activity_logs',
  versionKey: false
});
activityLogSchema.index({ actor_id: 1, timestamp: -1 });
activityLogSchema.index({ target_entity: 1, target_id: 1, timestamp: -1 });
```

### 5.3 `saga_instance_states`

Booking lưu collection này bằng Spring Data MongoDB, model `SagaInstanceState` (không dùng Mongoose). `_id` là `sagaId` kiểu UUID; các trường chính gồm `bookingId`, `userId`, `flightId`, `state`, `completedSteps`, `compensationState`, `compensationReason`, `seatLockOwner`, `paymentId`, `voucherId`, `voucherCode`, `amountSnapshot` (decimal), `paymentMethod`, `lastCommandId`, `lastEventId`, `stepHistory`, `attempts`, `nextRetryAt`, `version`, `createdAt`, `updatedAt`. `version` dùng optimistic locking. Init Mongo tạo index trên `bookingId` và `(state, updatedAt)`; dữ liệu Mongo đã khởi tạo trước thay đổi này cần tạo thêm hai index tương ứng, không xóa index legacy khi chưa kiểm tra truy vấn vận hành.
Booking lưu collection này bằng Spring Data MongoDB, model `SagaInstanceState` (không dùng Mongoose). `_id` là `sagaId` kiểu UUID; các trường chính gồm `bookingId`, `userId`, `flightId`, `state`, `completedSteps`, `compensationState`, `compensationReason`, `seatLockOwner`, `paymentId`, `voucherId`, `voucherCode`, `amountSnapshot` (decimal), `paymentMethod`, `lastCommandId`, `lastEventId`, `stepHistory`, `attempts`, `nextRetryAt`, `version`, `createdAt`, `updatedAt`. `version` dùng optimistic locking. Init Mongo tạo index trên `bookingId` và `(state, updatedAt)`; volume Mongo cũ áp dụng migration cộng dồn `infrastructure/init-db/migrations/004_booking_saga_mongo_indexes.js` bằng `mongosh` với quyền admin, không xóa index legacy hoặc dữ liệu runtime.

### 5.4 `loyalty_transaction_history`

``` javascript
const loyaltyHistorySchema = new Schema({
  user_id: {
    type: String,
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['EARN', 'REDEEM', 'REFUND'],
    required: true
  },
  points: {
    type: Number,
    required: true,
    validate: Number.isInteger
  },
  balance_after: {
    type: Number,
    required: true,
    min: 0
  },
  reference_booking_id: String,
  timestamp: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, {
  collection: 'loyalty_transaction_history',
  versionKey: false
});
loyaltyHistorySchema.index({ user_id: 1, timestamp: -1 });
```

### 5.5 `notification_logs`

``` javascript
const notificationLogSchema = new Schema({
  event_id: {
    type: String,
    required: true
  },
  user_id: {
    type: String,
    required: true,
    index: true
  },
  channel: {
    type: String,
    enum: ['EMAIL', 'SMS', 'PUSH'],
    required: true
  },
  template: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['SENT', 'FAILED', 'RETRYING'],
    required: true
  },
  provider_response: {
    type: Schema.Types.Mixed
  },
  timestamp: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, {
  collection: 'notification_logs',
  versionKey: false
});
notificationLogSchema.index({ user_id: 1, timestamp: -1 });
notificationLogSchema.index(
  { event_id: 1, channel: 1 },
  { unique: true, partialFilterExpression: { event_id: { $type: 'string' } } }
);
```

### 5.5a `report_snapshots` (Analytics)

Collection `report_snapshots` thuộc MongoDB của Analytics, không export chung model với MongoDB Flight/Booking/Identity/Loyalty. Mỗi document có `snapshot_type`, `period_start`, `period_end`, `data`, `created_at`. Analytics upsert theo bộ `(snapshot_type, period_start, period_end)`; index tương ứng được tạo khi service khởi động. Đây là read model, không phải nguồn sự thật cho booking hoặc payment.

Analytics lưu thêm `flight_dimensions` (unique `flight_id`, `route_key` dạng `SGN-HAN`, `airline_code`) từ `FlightCreated`; chuyến cũ được bổ sung qua REST Flight. `processed_events` là journal có unique `event_id` và `business_key`; payment/refund giữ `date` UTC, `route_key`, `airline_code` và `route_state`. Reconciler nhận lại cả payment/refund cũ đã `route_state=done` nhưng thiếu chiều; không xóa journal hoặc sửa tổng tiền cũ. Index `(event_type,date,route_key)` và `(event_type,date,airline_code)` phục vụ báo cáo doanh thu theo ba chiều, có bộ lọc ngày và tính refund âm. `daily_revenue` có unique `date`; `route_popularity` có unique `route_key`; `flight_occupancy` có unique `flight_id`. Các read model này không thay thế dữ liệu giao dịch của Booking/Payment.

### 5.6 Loyalty Saga: `processed_commands` và `voucher_audit_trail`

Hai collection thuộc MongoDB của Loyalty (`MONGO_DB`), không nằm trong database
của Booking. Service khởi tạo các index khi kết nối MongoDB.

`processed_commands` lưu kết quả bất biến để gửi lại khi command được giao lặp:

```json
{
  "_id": "commandId UUID string; fallback operationKey khi không có commandId",
  "commandId": "UUID string (optional)",
  "operationKey": "sagaId:voucherId:APPLY hoặc operationKey của RestoreVoucherCommand (optional)",
  "eventType": "VoucherApplied | VoucherApplyFailed | VoucherRestored | VoucherRestoreFailed",
  "cachedEvent": "event envelope đầy đủ theo shared/contracts/events/envelope.json",
  "processedAt": "ISODate UTC"
}
```

- `_id` dùng unique index mặc định của MongoDB. Không insert lại một command có
  cùng identity; khi trùng phải đọc kết quả đã ghi và kiểm tra tính nhất quán.
- Index `{commandId: 1}` và `{operationKey: 1}` phục vụ lookup; hai index này không
  thay thế unique `_id` hoặc transaction PostgreSQL.
- Lookup ưu tiên `commandId`, sau đó mới dùng `operationKey`. Replay phải gửi lại
  đúng envelope đã lưu, gồm `eventId`, `sagaId`, `correlationId` và payload.
- Không cập nhật/xóa kết quả qua API. Không đặt TTL vì xóa guard có thể cho phép
  xử lý lại Saga đã hoàn thành.

`voucher_audit_trail` ghi append-only biến động áp dụng/hoàn voucher:

```json
{
  "_id": "UUIDv5(NAMESPACE_URL, sagaId:voucherId:bookingId:action)",
  "voucherId": "UUID string | null",
  "bookingId": "UUID string | null",
  "action": "APPLIED | RESTORED",
  "status": "USED | AVAILABLE | EXPIRED",
  "sagaId": "UUID string | null",
  "operationKey": "string | null",
  "details": {},
  "timestamp": "ISODate UTC"
}
```

- `_id` xác định một audit cho mỗi thao tác Saga; insert lặp không tạo thêm audit.
- Index `{voucherId: 1, timestamp: -1}` và `{sagaId: 1, timestamp: -1}` phục vụ
  truy vết. Audit không có TTL và không expose update/delete trong repository.
- `details` có thể chứa `discountAmount`, `finalAmount` dạng decimal string.
- PostgreSQL voucher, MongoDB audit/cache và RabbitMQ hiện là các bước commit
  riêng. Hai collection này chưa phải transactional Inbox/Outbox; không được
  dùng chúng để tuyên bố bảo đảm atomic delivery giữa ba hệ thống.

### 5.9 Loyalty: transaction cộng điểm và event chờ dữ liệu

Áp dụng migration trong service:
`src/backend/loyalty-voucher/scripts/migrations/001_command_receipts.sql` trước
khi chạy phiên bản mới. Bảng `loyalty_command_receipts` gồm:

| Field | Kiểu / ràng buộc |
| --- | --- |
| `command_id` | UUID primary key |
| `operation_key` | VARCHAR(100) unique, `AWARD:ticketId` |
| `request_hash` | VARCHAR(64), hash của sagaId và payload đã validate |
| `result_event` | JSONB, envelope PointsAwarded |
| `audit_payload` | JSONB, audit cần đồng bộ MongoDB sau commit |
| `created_at` | TIMESTAMPTZ UTC |

Reservation, thay đổi points_balance và kết quả command commit trong cùng
transaction PostgreSQL. Cùng ticket/command khác dữ liệu bị từ chối. Retry
sau lỗi MongoDB hoặc broker đọc lại receipt, ghi audit `_id: award:commandId`
bất biến rồi phát lại cùng event; không cộng điểm lần nữa. MongoDB
`processed_commands` cũng cache PointsAwarded. Đây là bảo đảm cho AwardPoints;
khoảng commit của các thao tác voucher khác chưa được thay bằng full Outbox.

Tạo member trong luồng giữ khóa dùng savepoint và flush, không commit/rollback
transaction ngoài. Get-or-create độc lập chỉ commit ở service sau khi tạo xong.
Mọi timestamp Python dùng UTC có timezone; datetime cũ không timezone được hiểu
là UTC, không strip timezone của giá trị đã có offset.

`FlightCompleted` giữ nguyên payload flightId/completedAt. Collection
`loyalty_flight_events` lưu `_id: eventId`, `flight_id`, `completed_at`,
`envelope`, `received_at`, `state: AWAITING_TICKET_DATA`; index theo
`(flight_id,completed_at)`, không TTL. Event hợp lệ được lưu rồi ACK, replay
không tạo thêm record. Chưa tự cộng điểm khi thiếu ticketId/dặm/hạng ghế;
AwardPointsCommand đầy đủ vẫn xử lý độc lập, không sinh UUID hoặc điểm giả.

## 6. Redis contract

Redis key/value conventions are part of the service contract. UUIDs, token IDs and hashes must be URL-safe; values containing JSON use UTF-8 JSON and should include a `schema_version`.

| Key | Type/value | TTL | Owner and rule |
| --- | --- | ---: | --- |
| `token:refresh:{user_id}:{token_id}` | String: hashed refresh token + metadata | 604800s | Identity; revoke by `DEL` or token rotation |
| `token:blacklist:{jti}` | String: `1` | remaining access-token lifetime | Identity; a hit rejects the JWT |
| `cache:flight_search:{query_hash}` | String JSON `{schema_version,data,cached_at}` | 60–120s | Flight; invalidate on relevant catalog change |
| `lock:seat:{flight_id}:{seat_number}` | String: random ownership token | **300s** | Booking; acquire with `SET ... NX PX 300000` |
| `idempotency:payment:{idempotency_key}` | String JSON `{status,payment_id,response}` | 86400s | Payment; same key returns original result |

### Seat lock commands

```text
SET lock:seat:{flight_id}:{seat_number} {ownership_token} NX PX 300000
```

Redis lock chỉ là lớp phân tán để tranh chấp nhanh; PostgreSQL `seats` là nguồn sự thật cuối cùng. `ownership_token` phải được lưu vào `seats.lock_token`, còn thời điểm hết hạn phải được lưu vào `seats.locked_until` theo cùng một mốc thời gian UTC. `seats.version` là optimistic-lock version và phải tăng đúng một lần cho mỗi transition trạng thái.

Sau khi acquire Redis lock, Booking Service phải cập nhật DB bằng điều kiện optimistic locking. Không được cập nhật chỉ theo `id`:

```sql
UPDATE seats
SET status = 'LOCKED',
    lock_token = :lock_token,
    locked_until = :locked_until,
    version = version + 1,
    updated_at = now()
WHERE id = :seat_id
  AND status = 'AVAILABLE'
  AND version = :expected_version
  AND :locked_until > clock_timestamp();
```

Nếu số dòng bị cập nhật khác `1`, request phải thất bại với `SEAT_LOCK_CONFLICT`, giải phóng Redis lock bằng Lua và không tạo Booking/Ticket. `clock_timestamp()` và `locked_until` dùng để từ chối transaction đến DB sau khi Redis TTL đã hết; mọi thao tác tiếp theo cũng phải kiểm tra `locked_until > clock_timestamp()`.

Release, expire và chuyển sang SOLD phải dùng token/version hiện tại:

```sql
UPDATE seats
SET status = :next_status,
    lock_token = NULL,
    locked_until = NULL,
    version = version + 1,
    updated_at = now()
WHERE id = :seat_id
  AND status = 'LOCKED'
  AND lock_token = :lock_token
  AND version = :expected_version;
```

Reconciliation phải claim row bằng cùng điều kiện `status = 'LOCKED' AND locked_until <= clock_timestamp()` và `version = :expected_version`; nếu update trả `0` thì bỏ qua để tránh ghi đè một transition mới. Có thể dùng `SELECT ... FOR UPDATE` trong reconciliation để giảm contention, nhưng correctness bắt buộc dựa trên điều kiện optimistic update.

Release must be atomic and ownership-protected:

```lua
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0
```

Call with `EVAL <script> 1 lock:seat:{flight_id}:{seat_number} <ownership_token>`. Never delete a seat lock without checking the ownership token. The reconciliation job treats an expired/missing key as eligible for transition from `LOCKED` to `AVAILABLE`, but only after verifying the booking is not already `CONFIRMED`.

### Payment idempotency

The first request writes the result with `SET key JSON NX EX 86400`. A repeated key must return the stored result, and a reused key with a different request fingerprint must be rejected as an idempotency conflict. Payment amount is never stored from an untrusted client field.

## 7. Status transition rules

| Aggregate | Allowed business transitions |
| --- | --- |
| User | `PENDING_VERIFICATION -> ACTIVE`, `ACTIVE -> SUSPENDED/INACTIVE`, `SUSPENDED -> ACTIVE` |
| Flight | `SCHEDULED -> DELAYED/BOARDING/CANCELLED`, `DELAYED -> BOARDING/CANCELLED`, `BOARDING -> DEPARTED/CANCELLED` |
| Seat | `AVAILABLE -> LOCKED/BLOCKED`, `LOCKED -> AVAILABLE/SOLD`, `SOLD -> AVAILABLE` only for a valid upgrade before departure |
| Booking | `PENDING_PAYMENT -> CONFIRMED/PAYMENT_FAILED/EXPIRED/CANCELLED` |
| Ticket | `LOCKED -> ISSUED/VOIDED`, `ISSUED -> USED/VOIDED`; after `DEPARTED`, no new booking/cancel/upgrade |
| Payment | `PROCESSING -> COMPLETED/FAILED/CANCELLED`, `COMPLETED -> REFUNDED` |
| Voucher | `AVAILABLE -> USED/EXPIRED/CANCELLED`, `USED -> AVAILABLE` only by Saga compensation if still valid |
| Tier rule | `ACTIVE <-> INACTIVE` |

## 8. Migration and integrity requirements

1. Chạy enum và table migration theo ownership database; không gom thành một transaction xuyên service.
2. Seed ba `tier_rules` (`SILVER`, `GOLD`, `DIAMOND`) trong migration Loyalty, với ngưỡng cụ thể do Admin/triển khai cấu hình, không hard-code trong application.
3. Tạo ghế từ `planes.cabin_layout` khi tạo flight; kiểm tra tổng ghế bằng `max_seats` trước khi commit.
4. Mọi repository phải lọc `deleted_at IS NULL`, ngoại trừ job phục hồi/đối soát được cấp quyền riêng.
5. Không update/delete `loyalty_transaction_history`; hoàn điểm là document mới có `type: REFUND`.

## 9. Mermaid ERD và MongoDB Collections

### 9.1 ERD PostgreSQL

```mermaid
erDiagram
  USERS {
    UUID id PK
    VARCHAR email UK
    VARCHAR password_hash
    VARCHAR full_name
    user_role role
    user_status status
    TIMESTAMPTZ created_at
    TIMESTAMPTZ deleted_at
  }

  AIRPORTS {
    UUID id PK
    CHAR iata_code UK
    CHAR icao_code UK
    VARCHAR name
    VARCHAR city
    VARCHAR country
    airport_status status
    TIMESTAMPTZ deleted_at
  }

  AIRLINES {
    UUID id PK
    VARCHAR code UK
    VARCHAR name
    VARCHAR country
    airline_status status
    TIMESTAMPTZ deleted_at
  }

  PLANES {
    UUID id PK
    UUID airline_id FK
    VARCHAR registration_code UK
    INTEGER max_seats
    JSONB cabin_layout
    plane_status status
    TIMESTAMPTZ deleted_at
  }

  FLIGHTS {
    UUID id PK
    VARCHAR flight_number
    UUID airline_id FK
    UUID plane_id FK
    UUID departure_airport_id FK
    UUID arrival_airport_id FK
    TIMESTAMPTZ departure_time
    TIMESTAMPTZ arrival_time
    flight_status status
    NUMERIC base_price_economy
    NUMERIC base_price_business
    TIMESTAMPTZ deleted_at
  }

  FLIGHT_OUTBOX_EVENTS {
    UUID id PK
    UUID event_id
    VARCHAR event_type
    VARCHAR routing_key
    VARCHAR status
    INTEGER retry_count
    UUID claim_token
    TIMESTAMPTZ lease_expires_at
  }

  SEATS {
    UUID id PK
    UUID flight_id
    VARCHAR seat_number
    cabin_class cabin_class
    seat_status status
    UUID lock_token
    TIMESTAMPTZ locked_until
    BIGINT version
    TIMESTAMPTZ deleted_at
  }

  BOOKINGS {
    UUID id PK
    UUID user_id
    UUID flight_id
    UUID voucher_id
    booking_status status
    NUMERIC subtotal_amount
    NUMERIC discount_amount
    NUMERIC total_amount
    UUID saga_id
    TIMESTAMPTZ expires_at
    TIMESTAMPTZ deleted_at
  }

  TICKETS {
    UUID id PK
    UUID booking_id FK
    UUID seat_id FK
    VARCHAR pnr_code UK
    ticket_status status
    cabin_class cabin_class
    VARCHAR passenger_full_name
    VARCHAR passenger_identity_document
    VARCHAR upgrade_payment_reference UK
    TIMESTAMPTZ issued_at
    TIMESTAMPTZ used_at
    TIMESTAMPTZ deleted_at
  }

  PAYMENTS {
    UUID id PK
    UUID booking_id
    VARCHAR idempotency_key UK
    NUMERIC amount
    payment_method method
    payment_status status
    VARCHAR provider_transaction_id
    TIMESTAMPTZ expires_at
    TIMESTAMPTZ deleted_at
  }

  PAYMENT_TRANSACTIONS {
    UUID id PK
    UUID payment_id FK
    transaction_type type
    NUMERIC amount
    transaction_status status
    VARCHAR provider_transaction_id
    JSONB raw_response
    TIMESTAMPTZ created_at
  }

  REFUNDS {
    UUID id PK
    UUID payment_id FK,UK
    NUMERIC amount
    VARCHAR reason
    refund_status status
    VARCHAR provider_refund_id
    TIMESTAMPTZ created_at
    TIMESTAMPTZ updated_at
    TIMESTAMPTZ deleted_at
  }

  BOOKING_OUTBOX_MESSAGES {
    UUID id PK
    UUID message_id UK
    UUID saga_id
    VARCHAR event_type
    VARCHAR status
    INTEGER attempt_count
    UUID claim_token
    TIMESTAMPTZ lease_expires_at
  }

  BOOKING_INBOX_MESSAGES {
    UUID event_id PK
    UUID saga_id
    VARCHAR event_type
    TIMESTAMPTZ received_at
  }

  PAYMENT_OUTBOX_EVENTS {
    UUID id PK
    UUID aggregate_id
    VARCHAR aggregate_type
    VARCHAR event_type
    VARCHAR status
    INTEGER retry_count
  }

  LOYALTY_MEMBERS {
    UUID id PK
    UUID user_id
    loyalty_tier tier
    INTEGER points_balance
    INTEGER flight_miles
    TIMESTAMPTZ updated_at
    TIMESTAMPTZ deleted_at
  }

  TIER_RULES {
    UUID id PK
    loyalty_tier tier
    INTEGER minimum_points
    INTEGER minimum_flight_miles
    tier_rule_status status
    TIMESTAMPTZ deleted_at
  }

  VOUCHERS {
    UUID id PK
    VARCHAR code UK
    discount_type discount_type
    NUMERIC discount_value
    INTEGER points_cost
    TIMESTAMPTZ expires_at
    TIMESTAMPTZ deleted_at
  }

  VOUCHERS_MEMBERS {
    UUID id PK
    UUID voucher_id FK
    VARCHAR code
    voucher_status status
    UUID owner_user_id
    UUID used_by_booking_id
    TIMESTAMPTZ used_at
    TIMESTAMPTZ deleted_at
  }

  LOYALTY_COMMAND_RECEIPTS {
    UUID command_id PK
    VARCHAR operation_key UK
    VARCHAR request_hash
    JSONB result_event
    JSONB audit_payload
    TIMESTAMPTZ created_at
  }

  AIRLINES ||--o{ PLANES : owns
  AIRLINES ||--o{ FLIGHTS : operates
  FLIGHTS ||--o{ FLIGHT_OUTBOX_EVENTS : "catalog events"
  PLANES ||--o{ FLIGHTS : assigned_to
  AIRPORTS ||--o{ FLIGHTS : departure
  AIRPORTS ||--o{ FLIGHTS : arrival
  FLIGHTS ||--o{ SEATS : contains
  BOOKINGS ||--o{ TICKETS : includes
  SEATS ||--o| TICKETS : assigned_to

  PAYMENTS ||--o{ PAYMENT_TRANSACTIONS : logs
  PAYMENTS ||--o| REFUNDS : "refunds (1-1)"
  BOOKINGS ||--o{ BOOKING_OUTBOX_MESSAGES : "saga messages"
  BOOKINGS ||--o{ BOOKING_INBOX_MESSAGES : "event receipts"
  PAYMENTS ||--o{ PAYMENT_OUTBOX_EVENTS : "payment events"
  VOUCHERS ||--o{ VOUCHERS_MEMBERS : "wallet copies"

  USERS ||..o{ BOOKINGS : "external user_id"
  FLIGHTS ||..o{ BOOKINGS : "external flight_id"
  VOUCHERS_MEMBERS ||..o{ BOOKINGS : "external voucher_id"
  BOOKINGS ||..o{ PAYMENTS : "external booking_id"
  USERS ||..o| LOYALTY_MEMBERS : "external user_id"
  USERS ||..o{ VOUCHERS_MEMBERS : "external owner_user_id"
```

Quan hệ nét đứt biểu diễn `external reference` giữa các service, không phải foreign key giữa các database.

### 9.2 MongoDB Collections

```mermaid
classDiagram
  class flight_status_updates {
    +ObjectId _id
    +UUID flight_id
    +String previous_status
    +String new_status
    +Object old_data
    +Object new_data
    +String reason
    +UUID changed_by
    +Date timestamp
    <<append-only>>
  }

  class activity_logs {
    +ObjectId _id
    +UUID actor_id
    +String actor_role
    +String action
    +String target_entity
    +UUID target_id
    +Object metadata
    +Date timestamp
    <<append-only>>
  }

  class saga_instance_states {
    +UUID _id
    +UUID bookingId
    +UUID userId
    +UUID flightId
    +String state
    +Array completedSteps
    +Array stepHistory
    +String compensationState
    +String compensationReason
    +UUID seatLockOwner
    +UUID paymentId
    +UUID voucherId
    +Decimal amountSnapshot
    +Integer attempts
    +Integer version
    +Date createdAt
    +Date updatedAt
  }

  class loyalty_transaction_history {
    +ObjectId _id
    +UUID user_id
    +String type
    +Integer points
    +Integer balance_after
    +UUID reference_booking_id
    +Date timestamp
    <<immutable>>
  }

  class notification_logs {
    +ObjectId _id
    +UUID user_id
    +String channel
    +String template
    +String status
    +Object provider_response
    +Date timestamp
    <<append-only>>
  }

  class report_snapshots {
    +ObjectId _id
    +String snapshot_type
    +Date period_start
    +Date period_end
    +Object data
    +Date created_at
    <<read-model>>
  }

  class flight_dimensions {
    +ObjectId _id
    +UUID flight_id
    +String route_key
    +String airline_code
    +Date updated_at
    <<read-model>>
  }

  class processed_events {
    +UUID event_id
    +String business_key
    +String event_type
    +String date
    +String route_key
    +String airline_code
    +String route_state
    +Object payload
    <<journal>>
  }

  class daily_revenue {
    +String date
    +Decimal total_revenue
    +Integer successful_bookings
    <<read-model>>
  }

  class route_popularity {
    +String route_key
    +Decimal total_revenue
    +Integer bookings_count
    <<read-model>>
  }

  class flight_occupancy {
    +UUID flight_id
    +Date departure_time
    +Integer total_seats
    +Integer sold_seats
    +String route_key
    <<read-model>>
  }

  saga_instance_states ..> flight_status_updates : "recovery reference"
  saga_instance_states ..> activity_logs : "audit reference"
  processed_events ..> flight_dimensions : "flight_id (external reference)"
  processed_events ..> daily_revenue : "UTC business date"
  processed_events ..> route_popularity : "route_key"
  processed_events ..> flight_occupancy : "booking flight_id"
```

Các UUID trong collection là external reference tới service sở hữu dữ liệu; MongoDB không tạo foreign key tới PostgreSQL.
