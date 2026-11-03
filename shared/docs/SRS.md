# ĐẶC TẢ YÊU CẦU PHẦN MỀM (SOFTWARE REQUIREMENTS SPECIFICATION)

## Hệ thống Đặt vé Máy bay và Khách hàng thân thiết — AERO_SOA (Flight Booking & Loyalty System)

**Phiên bản:** 1.0
**Chuẩn cấu trúc:** IEEE 830-1998
**Kiến trúc:** Microservices / Domain-Driven Design / Saga Pattern / CQRS / Polyglot Persistence

---

## MỤC LỤC

1. Giới thiệu
2. Kiến trúc hệ thống & Bounded Contexts (DDD)
3. Đặc tả yêu cầu chức năng (Functional Requirements)
4. Thiết kế giao dịch phân tán (Saga Pattern Workflow)
5. Đặc tả chi tiết cơ sở dữ liệu (Polyglot Persistence)
6. Yêu cầu phi chức năng (Non-Functional Requirements)

---

## 1. GIỚI THIỆU

### 1.1 Mục đích tài liệu

Tài liệu này đặc tả đầy đủ các yêu cầu chức năng và phi chức năng của hệ thống **AERO_SOA — Flight Booking & Loyalty System**, phục vụ làm cơ sở thống nhất giữa các bên liên quan (chủ đầu tư, đội phân tích nghiệp vụ, đội kiến trúc, đội phát triển và đội kiểm thử) trong suốt vòng đời phát triển sản phẩm. Tài liệu tuân theo cấu trúc chuẩn IEEE 830, được điều chỉnh phù hợp với đặc thù của kiến trúc microservices và các mẫu thiết kế giao dịch phân tán.

### 1.2 Phạm vi sản phẩm (Scope of Project)

AERO_SOA là một nền tảng thương mại điện tử chuyên biệt cho ngành hàng không, được xây dựng dưới dạng ứng dụng web đáp ứng đa thiết bị (Responsive Web — Desktop, Tablet, Mobile Web), cho phép:

- Hành khách tìm kiếm chuyến bay, đặt vé, thanh toán trực tuyến, quản lý vé điện tử và tích lũy/sử dụng điểm thưởng trong chương trình khách hàng thân thiết.
- Nhân viên cổng khởi hành (Gate Agent) thực hiện quét vé, xác minh hành khách và xử lý nâng hạng vé tại quầy trước giờ bay.
- Quản trị viên hệ thống quản lý toàn bộ danh mục hạ tầng hàng không (sân bay, hãng bay, máy bay, chuyến bay), cấu hình chương trình khách hàng thân thiết, phát hành voucher và theo dõi các báo cáo vận hành/kinh doanh theo thời gian thực.

Hệ thống được thiết kế theo kiến trúc **Microservices kết hợp Domain-Driven Design (DDD)**, đảm bảo khả năng mở rộng độc lập theo từng miền nghiệp vụ (bounded context), toàn vẹn dữ liệu trong các giao dịch phân tán thông qua **Saga Pattern**, và tối ưu hiệu năng đọc/ghi thông qua **CQRS** cùng chiến lược **Polyglot Persistence** (PostgreSQL, MongoDB, Redis).

Phạm vi tài liệu này **bao gồm**: đặc tả chức năng nghiệp vụ theo từng module, luồng giao dịch phân tán trung tâm (đặt vé), thiết kế lược đồ dữ liệu ở cả ba tầng lưu trữ, và các yêu cầu phi chức năng cốt lõi. Tài liệu **không bao gồm**: đặc tả giao diện người dùng chi tiết (wireframe/UI mockup), tài liệu triển khai hạ tầng (CI/CD, Kubernetes manifest), và hợp đồng API chi tiết (OpenAPI spec) — các nội dung này sẽ được trình bày trong các tài liệu kỹ thuật bổ trợ.

### 1.3 Định nghĩa, từ viết tắt và thuật ngữ

| Thuật ngữ | Giải thích |
| --- | --- |
| DDD | Domain-Driven Design — Thiết kế hướng miền |
| Bounded Context | Ranh giới nghiệp vụ trong đó một mô hình miền có ý nghĩa nhất quán |
| Saga Pattern | Mẫu quản lý giao dịch phân tán bằng chuỗi các giao dịch cục bộ và hành động bồi hoàn |
| CQRS | Command Query Responsibility Segregation — Tách biệt trách nhiệm đọc/ghi |
| TTL | Time To Live — thời gian sống của một khóa/dữ liệu tạm |
| RBAC | Role-Based Access Control — Kiểm soát truy cập theo vai trò |
| PNR | Passenger Name Record — Mã định danh đặt chỗ hành khách |
| IATA/ICAO | Mã chuẩn quốc tế định danh sân bay/hãng bay |
| DLQ | Dead Letter Queue — Hàng đợi chứa message xử lý thất bại |
| Distributed Lock | Cơ chế khóa tài nguyên dùng chung trong hệ thống phân tán (ở đây dùng Redis) |
| Idempotency Key | Khóa đảm bảo một thao tác chỉ được xử lý đúng một lần dù được gọi lặp lại |

### 1.4 Tổng quan tài liệu

Phần còn lại của tài liệu được tổ chức như sau: **Mục 2** trình bày kiến trúc tổng thể và cách phân rã các Bounded Context; **Mục 3** đặc tả chi tiết yêu cầu chức năng theo từng module nghiệp vụ; **Mục 4** mô tả luồng giao dịch phân tán trung tâm theo Saga Pattern; **Mục 5** đặc tả lược đồ dữ liệu trên ba nền tảng lưu trữ; **Mục 6** trình bày các yêu cầu phi chức năng.

### 1.5 Phân tích User Personas

#### 1.5.1 Hành khách (Passenger)

Là người dùng cuối, sử dụng hệ thống để tìm kiếm và đặt vé máy bay. Hành khách có thể đăng ký tài khoản qua email/mật khẩu hoặc Google OAuth2, tìm kiếm chuyến bay theo tiêu chí (điểm đi, điểm đến, ngày bay), chọn ghế ngồi, thanh toán, nhận vé điện tử, quản lý hồ sơ cá nhân và theo dõi điểm thưởng/hạng thành viên trong chương trình khách hàng thân thiết. Hành khách chỉ có quyền thao tác trên dữ liệu thuộc sở hữu của chính mình.

#### 1.5.2 Nhân viên cổng khởi hành (Gate Agent)

Là nhân viên vận hành tại sân bay, có trách nhiệm xác minh vé hành khách trước giờ khởi hành thông qua việc quét mã QR/PNR trên vé điện tử. Gate Agent có thẩm quyền xử lý yêu cầu nâng hạng ghế (từ Phổ thông lên Thương gia) khi hành khách đủ điều kiện (hạng thành viên Gold/Diamond hoặc trả phụ phí tại quầy). Gate Agent không có quyền chỉnh sửa thông tin chuyến bay, giá vé hay dữ liệu tài chính.

#### 1.5.3 Quản trị viên hệ thống (Admin)

Có thẩm quyền cao nhất trong hệ thống, chịu trách nhiệm quản lý toàn bộ danh mục hạ tầng hàng không (sân bay, hãng bay, máy bay, chuyến bay), cấu hình quy tắc thăng hạng thành viên, tạo và phát hành voucher, quản lý tài khoản người dùng (bao gồm Gate Agent), và truy cập các báo cáo/dashboard phân tích kinh doanh. Admin thao tác thông qua giao diện quản trị riêng biệt với các quyền hạn được kiểm soát chặt chẽ theo RBAC.

---

## 2. KIẾN TRÚC HỆ THỐNG & BOUNDED CONTEXTS (DDD)

### 2.1 Tổng quan kiến trúc

Hệ thống AERO_SOA được xây dựng theo kiến trúc **Microservices**, trong đó mỗi service sở hữu một cơ sở dữ liệu riêng (Database per Service) và giao tiếp với các service khác thông qua API Gateway ở tầng biên và Message Broker (RabbitMQ) ở tầng giao tiếp bất đồng bộ. Việc phân rã service dựa trên nguyên lý **Domain-Driven Design**, cụ thể là xác định các **Bounded Context** độc lập về mặt nghiệp vụ, từ đó ánh xạ mỗi Bounded Context thành một hoặc một nhóm microservice có liên quan chặt chẽ.

Kiến trúc tổng thể gồm các tầng:

- **Tầng Client:** Ứng dụng Web Responsive (SPA), giao tiếp qua HTTPS/REST.
- **Tầng API Gateway:** Điểm vào duy nhất, chịu trách nhiệm xác thực token, định tuyến (routing), rate limiting và tổng hợp phản hồi (BFF pattern) khi cần.
- **Tầng Domain Services:** Các microservice độc lập theo Bounded Context, mỗi service triển khai theo mô hình CQRS nội bộ (tách use case đọc — Query, và use case ghi — Command).
- **Tầng Message Broker (RabbitMQ):** Trung gian giao tiếp bất đồng bộ, phục vụ Event-driven communication và điều phối Saga.
- **Tầng lưu trữ (Polyglot Persistence):** PostgreSQL, MongoDB, Redis — mỗi service chỉ truy cập trực tiếp cơ sở dữ liệu của chính mình.

### 2.2 Phân chia Bounded Context / Domain Services

| Bounded Context | Trách nhiệm chính | Aggregate Root tiêu biểu |
| --- | --- | --- |
| **Identity & Notification Service** | Xác thực, quản lý tài khoản, phân quyền RBAC, gửi email/OTP/thông báo | User, Role, NotificationTemplate |
| **Flight & Catalog Service** | Quản lý sân bay, hãng bay, máy bay, chuyến bay và trạng thái vận hành | Airport, Airline, Plane, Flight |
| **Booking & Seat Service** | Quản lý ghế, khóa ghế tạm thời, tạo booking, xuất vé, xử lý nâng hạng tại cổng | Booking, Seat, Ticket |
| **Payment Service** | Xử lý thanh toán, xác thực OTP giao dịch, hoàn tiền | Payment, Transaction |
| **Loyalty & Voucher Service** | Quản lý điểm thưởng, hạng thành viên, voucher | LoyaltyMember, Voucher |
| **Analytics & Reporting Service** | Tổng hợp dữ liệu vận hành/kinh doanh phục vụ dashboard Admin | ReportSnapshot |

Việc tách **Booking & Seat Service** thành một context độc lập (thay vì gộp vào Flight & Catalog) xuất phát từ đặc thù tần suất ghi cao và yêu cầu nhất quán tức thời (strong consistency) khi tranh chấp ghế — khác với Flight & Catalog vốn thiên về đọc (read-heavy) và có thể chấp nhận nhất quán cuối cùng (eventual consistency) ở một số khía cạnh hiển thị.

### 2.3 Dòng giao tiếp giữa các service

| Loại giao tiếp | Công nghệ | Trường hợp sử dụng |
| --- | --- | --- |
| Đồng bộ (Synchronous) | REST API qua API Gateway | Client gọi trực tiếp đến service (tìm chuyến bay, xem hồ sơ, tra cứu voucher) |
| Đồng bộ nội bộ (Service-to-Service) | REST API nội bộ (HTTPX) | Booking Service gọi Flight Service để xác minh trạng thái chuyến bay theo thời gian thực (độ trễ thấp, timeout chặt chẽ) |
| Bất đồng bộ (Asynchronous) | RabbitMQ (Topic Exchange) | Điều phối Saga, phát sự kiện domain (BookingCreated, PaymentCompleted, TicketIssued...), gửi thông báo |

Nguyên tắc thiết kế: giao tiếp đồng bộ (REST qua Gateway hoặc HTTPX nội bộ) chỉ dùng cho truy vấn cần phản hồi tức thời trong luồng tương tác người dùng hoặc xác minh liên dịch vụ; mọi hành động có tác dụng phụ xuyên nhiều bounded context (ví dụ: đặt vé kéo theo thanh toán, tích điểm, gửi mail) đều được điều phối bất đồng bộ qua Message Broker để đảm bảo khả năng chịu lỗi và tách rời (loose coupling) giữa các service.

### 2.4 Sơ đồ luồng tổng thể (Architecture Diagram)

```mermaid
graph TD
    Client["Client Web Responsive (React/Vite :3000/:3001)"] -->|"HTTPS / REST"| Gateway["API Gateway (FastAPI :8080)\n- Xác thực JWT RS256\n- Rate Limiting\n- Routing Reverse Proxy"]
    
    Gateway -->|"Proxy /api/v1/auth, /users"| Identity["Identity & Notification Service (:8085)\nFastAPI"]
    Gateway -->|"Proxy /api/v1/flights, /airports"| Flight["Flight & Catalog Service (:8081)\nFastAPI"]
    Gateway -->|"Proxy /api/v1/bookings, /seats"| Booking["Booking & Seat Service (:8082)\nFastAPI · Saga Orchestrator"]
    Gateway -->|"Proxy /api/v1/payments"| Payment["Payment Service (:8083)\nFastAPI"]
    Gateway -->|"Proxy /api/v1/loyalty, /vouchers"| Loyalty["Loyalty & Voucher Service (:8084)\nFastAPI"]
    Gateway -->|"Proxy /api/v1/reports"| Analytics["Analytics & Reporting Service (:8086)\nFastAPI · CQRS Read-Model"]

    Booking -->|"REST Nội bộ (HTTPX)\nGET /internal/flights/.../verify"| Flight
    Booking -->|"REST Nội bộ (HTTPX)\nPOST /internal/vouchers/apply"| Loyalty
    Booking -->|"REST Nội bộ (HTTPX)\nPOST /internal/payments/create"| Payment

    Booking -.->|"Commands / Events"| RabbitMQ[("RabbitMQ Message Broker (:5672)\nTopic Exchanges: aero.saga.commands, aero.saga.events")]
    Payment -.->|"PaymentCompleted"| RabbitMQ
    Loyalty -.->|"VoucherApplied / VoucherRestored"| RabbitMQ
    RabbitMQ -.->|"TicketIssued"| Identity
    RabbitMQ -.->|"Events"| Analytics

    subgraph StorageLayer ["Tầng Lưu Trữ Độc Lập (Database-per-Service)"]
        PG[("PostgreSQL (:5432)\nidentity_db, flight_db, booking_db,\npayment_db, loyalty_db")]
        Mongo[("MongoDB (:27017)\nsaga_instance_states, audit logs,\nreporting_db")]
        RedisDB[("Redis (:6379)\nDistributed Seat Lock (Lua), Search Cache,\nIdempotency, Token Blacklist")]
    end

    Identity --- PG
    Flight --- PG
    Booking --- PG
    Payment --- PG
    Loyalty --- PG

    Booking --- Mongo
    Identity --- Mongo
    Flight --- Mongo
    Loyalty --- Mongo
    Analytics --- Mongo

    Gateway --- RedisDB
    Flight --- RedisDB
    Booking --- RedisDB
    Payment --- RedisDB
    Identity --- RedisDB
```

---

## 3. ĐẶC TẢ YÊU CẦU CHỨC NĂNG (FUNCTIONAL REQUIREMENTS)

Mỗi yêu cầu chức năng được đánh mã theo định dạng `FR-<Module>-<số thứ tự>` để thuận tiện truy vết (traceability) sang thiết kế và test case.

### 3.1 Module Auth & User

**FR-AUTH-01 — Đăng ký/Đăng nhập Local**

- *Input:* Email, mật khẩu (tối thiểu 8 ký tự, có chữ hoa/số/ký tự đặc biệt).
- *Business Rules:* Email phải duy nhất trong hệ thống; mật khẩu được băm bằng Argon2 trước khi lưu trữ; tài khoản mới ở trạng thái `PENDING_VERIFICATION` cho đến khi xác thực email.
- *Output:* Tài khoản được tạo, email kích hoạt được gửi qua Notification Service.
- *Exception Flow:* Email đã tồn tại → trả lỗi 409 Conflict; mật khẩu không đạt độ mạnh yêu cầu → trả lỗi 400 kèm chi tiết quy tắc vi phạm.

**FR-AUTH-02 — Đăng nhập qua Google OAuth2**

- *Input:* Authorization code từ Google.
- *Business Rules:* Nếu email từ Google chưa tồn tại, hệ thống tự động tạo tài khoản mới ở trạng thái `ACTIVE` (không cần xác thực email bổ sung); nếu email đã tồn tại dưới dạng tài khoản Local, hệ thống liên kết (link) hai phương thức đăng nhập vào cùng một User ID.
- *Output:* Cặp Token Pair (Access Token, Refresh Token).
- *Exception Flow:* Google trả về lỗi xác thực → chuyển hướng về trang lỗi với thông báo phù hợp.

**FR-AUTH-03 — Cấp phát và làm mới Token**

- *Business Rules:* Access Token có thời gian sống ngắn (15 phút), Refresh Token có thời gian sống dài (7 ngày), lưu trong Redis kèm khả năng thu hồi (revoke). Khi đăng xuất, Access Token hiện tại được đưa vào JWT Blacklist trên Redis cho đến khi hết hạn tự nhiên.
- *Output:* Access Token mới khi Refresh Token còn hiệu lực.
- *Exception Flow:* Refresh Token hết hạn hoặc đã bị thu hồi → yêu cầu đăng nhập lại.

**FR-AUTH-04 — Quản lý hồ sơ và bảo mật tài khoản**

- *Input:* Thông tin cá nhân (họ tên, số điện thoại, ngày sinh, số giấy tờ tùy thân), yêu cầu đổi mật khẩu.
- *Business Rules:* Đổi mật khẩu yêu cầu xác thực mật khẩu cũ; đổi email yêu cầu xác thực OTP gửi đến email mới.
- *Output:* Hồ sơ được cập nhật.

**FR-AUTH-05 — Phân quyền RBAC**

- *Business Rules:* Hệ thống định nghĩa ba vai trò cố định (PASSENGER, GATE_AGENT, ADMIN) với tập quyền (permission) riêng biệt; mỗi request đến API Gateway được kiểm tra vai trò trước khi định tuyến đến service đích; Admin có thể gán/thu hồi vai trò Gate Agent cho tài khoản nhân viên.

### 3.2 Module Flight & Hạ tầng hàng không (Catalog)

**FR-CAT-01 — Quản lý sân bay (Airport)**

- *Input:* Mã IATA (3 ký tự), mã ICAO (4 ký tự), tên sân bay, quốc gia, thành phố, múi giờ.
- *Business Rules:* Mã IATA/ICAO là duy nhất trong hệ thống; trạng thái sân bay gồm `ACTIVE`, `UNDER_MAINTENANCE`, `INACTIVE`; khi sân bay chuyển sang `UNDER_MAINTENANCE` hoặc `INACTIVE`, hệ thống tự động chặn việc tạo mới chuyến bay có điểm đi/đến là sân bay đó nhưng không ảnh hưởng đến các chuyến bay đã lên lịch trước đó (trừ khi Admin chủ động hủy).
- *Output:* Danh sách sân bay được cập nhật, hiển thị trong bộ lọc tìm kiếm chuyến bay.
- *Exception Flow:* Trùng mã IATA/ICAO → từ chối tạo mới.

**FR-CAT-02 — Quản lý hãng bay (Airline)**

- *Input:* Tên hãng, mã hãng, quốc gia, loại hình (nội địa/quốc tế), trạng thái hoạt động.
- *Business Rules:* Hãng bay bị khóa (`INACTIVE`) không thể được gán cho máy bay hoặc chuyến bay mới.

**FR-CAT-03 — Quản lý máy bay (Plane)**

- *Input:* Mã máy bay, hãng bay sở hữu, `max_seats`, sơ đồ khoang (cấu hình hạng Phổ thông/Thương gia theo hàng-cột).
- *Business Rules:* Mỗi máy bay thuộc đúng một hãng bay; tổng số ghế trong sơ đồ khoang phải khớp với `max_seats`; sơ đồ khoang là nguồn dữ liệu gốc để hệ thống Booking sinh danh sách ghế cho mỗi chuyến bay sử dụng máy bay đó.

**FR-CAT-04 — Quản lý chuyến bay (Flight)**

- *Input:* Sân bay đi/đến, thời gian khởi hành/hạ cánh dự kiến, máy bay thực hiện, giá vé cơ sở theo từng hạng ghế.
- *Business Rules:* Trạng thái chuyến bay tuân theo vòng đời `SCHEDULED → BOARDING → DEPARTED` hoặc `SCHEDULED → DELAYED → BOARDING → DEPARTED`, hoặc `→ CANCELLED` tại bất kỳ thời điểm nào trước `DEPARTED`. Thời gian hạ cánh phải sau thời gian khởi hành; sân bay đi và đến không được trùng nhau.
- *Output:* Chuyến bay khả dụng để tìm kiếm và đặt vé (khi ở trạng thái `SCHEDULED` hoặc `DELAYED`).

**FR-CAT-05 — Quy tắc khóa dữ liệu khi chuyến bay khởi hành**

- *Business Rules:* Khi trạng thái chuyến bay chuyển sang `DEPARTED` (do hệ thống tự động theo giờ khởi hành thực tế hoặc do Gate Agent xác nhận), hệ thống **tự động khóa toàn bộ ghế và vé còn ở trạng thái chưa sử dụng** của chuyến bay đó — không cho phép đặt mới, hủy, hoặc nâng hạng sau thời điểm này. Đây là một domain event (`FlightDeparted`) được phát ra để Booking & Seat Service lắng nghe và thực thi khóa.

### 3.3 Module Booking, Seats & Tickets (Chống Overbooking)

**FR-BOOK-01 — Tìm kiếm và chọn ghế**

- *Input:* Chuyến bay, số lượng hành khách, hạng ghế mong muốn.
- *Business Rules:* Hệ thống trả về sơ đồ ghế thời gian thực (kết hợp trạng thái từ PostgreSQL và các khóa tạm thời đang hoạt động trên Redis); hành khách có thể chọn nhiều ghế trong cùng một phiên đặt vé.

**FR-BOOK-02 — Khóa ghế tạm thời (Seat Locking)**

- *Business Rules:* Khi hành khách chọn ghế, hệ thống tạo một **Redis Distributed Lock** theo khóa `lock:seat:{flight_id}:{seat_number}` với **TTL chính xác 5 phút**. Trong thời gian này, ghế chuyển trạng thái `LOCKED` và không thể được người dùng khác chọn. Redis lock chỉ là lớp tranh chấp nhanh; PostgreSQL `seats` là nguồn sự thật cuối cùng và phải lưu `lock_token`, `locked_until` và `version`.
- *Concurrency Rules:* Sau khi acquire Redis lock bằng `SET key value NX PX 300000` hoặc Redlock, Booking Service phải cập nhật DB bằng optimistic locking: `status = AVAILABLE`, `version = expected_version`, `locked_until > clock_timestamp()` và tăng `version` nguyên tử. Nếu update không ảnh hưởng đúng một dòng, trả `SEAT_LOCK_CONFLICT`, release Redis lock bằng Lua và không tạo Booking/Ticket. Mọi release, expire hoặc chuyển `LOCKED -> SOLD` phải kiểm tra đúng `lock_token` và `version`.
- *Output:* Ghế được giữ độc quyền cho phiên đặt vé hiện tại.
- *Exception Flow:* Ghế đã bị khóa bởi phiên khác, version bị thay đổi hoặc Redis TTL hết trước khi DB lock được ghi → trả lỗi 409, gợi ý chọn ghế khác. Reconciliation phải dùng `locked_until` và optimistic version để không ghi đè lock mới.

**FR-BOOK-03 — Tạo Booking**

- *Input:* Danh sách ghế đã khóa, thông tin hành khách.
- *Business Rules:* Booking được tạo ở trạng thái `PENDING_PAYMENT`, tham chiếu đến danh sách ghế đang `LOCKED`; Booking chỉ hợp lệ trong đúng thời hạn TTL của khóa ghế tương ứng.

**FR-BOOK-04 — Xuất vé (Ticket Issuance)**

- *Business Rules:* Mỗi ghế được đặt thành công sinh ra **đúng một vé duy nhất** (quan hệ 1-1 giữa Seat và Ticket trong phạm vi một booking); vé mang mã PNR duy nhất và mã QR code; trạng thái vé chuyển từ `LOCKED` sang `ISSUED` **chỉ khi** Payment Service xác nhận thanh toán thành công.
- *Output:* Vé điện tử (E-ticket) được gửi qua Notification Service.

**FR-BOOK-05 — Nhả ghế khi hết hạn khóa**

- *Business Rules:* Nếu TTL của Redis Lock hết hạn mà chưa nhận được xác nhận thanh toán, hệ thống dùng `locked_until` trong PostgreSQL để xác định lock hết hạn, atomically chuyển ghế `LOCKED -> AVAILABLE`, xóa `lock_token` và tăng `version`, sau đó chuyển Booking sang `EXPIRED`. Đây là cơ chế dọn dẹp thụ động kết hợp cron job đối soát; không được chỉ dựa vào Redis keyspace notification.

### 3.4 Module Payment

**FR-PAY-01 — Khởi tạo giao dịch thanh toán**

- *Input:* Booking ID, phương thức thanh toán (chuyển khoản ngân hàng hoặc cổng thanh toán thứ ba dạng Sandbox/Gateway).
- *Business Rules:* Số tiền thanh toán được **khóa cứng (Fixed Price)** tại thời điểm tạo booking, lấy trực tiếp từ giá vé đã lưu trong hệ thống — **tuyệt đối không chấp nhận số tiền do client gửi lên**, ngăn chặn hoàn toàn khả năng can thiệp giá.
- *Output:* Yêu cầu thanh toán được gửi đến cổng thanh toán, trạng thái `PROCESSING`.

**FR-PAY-02 — Đồng bộ TTL với khóa ghế**

- *Business Rules:* Giao dịch thanh toán có TTL 5 phút, đồng bộ chính xác với thời gian giữ ghế (FR-BOOK-02). Quá thời hạn này mà giao dịch chưa hoàn tất, hệ thống tự động hủy giao dịch (`CANCELLED`) và phát sự kiện để Booking & Seat Service thực hiện nhả ghế.

**FR-PAY-03 — Chống trùng lặp giao dịch (Idempotency)**

- *Business Rules:* Mỗi yêu cầu thanh toán mang một Idempotency Key duy nhất được lưu trên Redis; nếu client gửi lại yêu cầu với cùng key (do click trùng hoặc lỗi mạng), hệ thống trả về kết quả của giao dịch gốc thay vì tạo giao dịch mới.

**FR-PAY-04 — Xác nhận và hoàn tất thanh toán**

- *Output:* Khi cổng thanh toán xác nhận thành công, Payment Service phát sự kiện `PaymentCompleted`, kích hoạt các bước tiếp theo trong Saga (xuất vé, tích điểm, gửi mail).

**FR-PAY-05 — Hoàn tiền (Refund)**

- *Business Rules:* Hỗ trợ hoàn tiền tự động (khi một bước sau trong Saga thất bại, ví dụ lỗi hệ thống khi xuất vé) và hoàn tiền thủ công (do Admin xử lý khiếu nại). Trạng thái giao dịch chuyển sang `REFUNDED` kèm log lý do.

### 3.5 Module Loyalty & Vouchers

**FR-LOY-01 — Phân cấp thành viên**

- *Business Rules:* Ba hạng thành viên `SILVER`, `GOLD`, `DIAMOND` với ngưỡng điểm/số dặm bay tích lũy do Admin cấu hình (không cố định cứng trong code); hệ thống tự động đánh giá và thăng hạng thành viên sau mỗi lần cộng điểm.

**FR-LOY-02 — Tặng voucher chào mừng**

- *Business Rules:* Khách hàng đăng ký tài khoản lần đầu (và xác thực thành công) tự động nhận một voucher chào mừng theo cấu hình hiện hành của Admin.

**FR-LOY-03 — Đổi điểm lấy voucher**

- *Input:* Số điểm muốn đổi.
- *Business Rules:* Điểm bị trừ ngay khi đổi thành công; giao dịch đổi điểm là nguyên tử — nếu phát hành voucher thất bại, điểm phải được hoàn lại (rollback).

**FR-LOY-04 — Áp dụng voucher khi đặt vé**

- *Business Rules:* Voucher chỉ được áp dụng **trước khi xác nhận thanh toán**; mỗi voucher chỉ sử dụng đúng **một lần duy nhất** và bị đánh dấu `USED` ngay khi booking chuyển sang trạng thái chờ thanh toán; nếu booking sau đó bị hủy/hết hạn, voucher được hoàn lại trạng thái `AVAILABLE` (nếu còn hạn dùng).
- *Exception Flow:* Voucher hết hạn hoặc đã sử dụng → từ chối áp dụng, trả lỗi rõ ràng.

**FR-LOY-05 — Admin quản lý voucher**

- *Business Rules:* Admin tạo/phát hành voucher hàng loạt hoặc cá nhân hóa, cấu hình phần trăm/giá trị giảm, điều kiện áp dụng và hạn sử dụng.

**FR-LOY-06 — Tích điểm sau chuyến bay**

- *Business Rules:* Hệ thống chỉ tự động cộng điểm Loyalty sau khi nhận sự kiện `FlightCompleted`, tức chuyến bay đã thực sự hoàn thành theo nghiệp vụ vận hành. Trạng thái `DEPARTED` chỉ khóa các mutation sau giờ khởi hành và không tự kích hoạt cộng điểm. Mỗi hành khách đã sử dụng vé chỉ được cộng điểm một lần theo cơ chế idempotency.

**FR-LOY-07 — Ràng buộc điểm không âm và hoàn điểm**

- *Business Rules:* Điểm dặm bay **không được phép âm** trong bất kỳ trường hợp nào — mọi thao tác trừ điểm phải kiểm tra số dư trước khi thực hiện trong cùng một giao dịch cục bộ. Nếu giao dịch đặt vé thất bại sau khi điểm đã bị trừ (ví dụ dùng điểm đổi voucher rồi thanh toán thất bại), hệ thống thực hiện **Loyalty Refund** như một hành động bồi hoàn (compensating transaction) trong Saga.

### 3.6 Module Gate Agent (Upgrade Vé tại cửa)

**FR-GATE-01 — Quét vé xác minh**

- *Input:* Mã PNR hoặc QR code quét từ vé điện tử/vật lý.
- *Business Rules:* Hệ thống xác minh vé còn hiệu lực (`ISSUED`), thuộc đúng chuyến bay đang làm thủ tục, và chưa quá giờ đóng cổng (boarding cutoff).
- *Output:* Hiển thị thông tin hành khách, hạng ghế hiện tại, hạng thành viên Loyalty.

**FR-GATE-02 — Nâng hạng vé tại quầy**

- *Input:* Yêu cầu nâng hạng từ Phổ thông lên Thương gia.
- *Business Rules:* Điều kiện nâng hạng: (a) hành khách thuộc hạng thành viên `GOLD` hoặc `DIAMOND` được nâng hạng miễn phí hoặc ưu đãi theo cấu hình, **hoặc** (b) hành khách trả phụ phí nâng hạng tại quầy; hệ thống kiểm tra còn ghế Thương gia trống trên chuyến bay trước khi cho phép; sau khi nâng hạng, ghế Phổ thông cũ được trả lại `AVAILABLE` (nếu chuyến bay chưa `DEPARTED`) và vé được cập nhật hạng mới.
- *Exception Flow:* Không còn ghế Thương gia trống → từ chối yêu cầu; hành khách không đủ điều kiện và từ chối trả phụ phí → giữ nguyên hạng vé.

### 3.7 Module Notification

**FR-NOTI-01 — Email kích hoạt tài khoản** — Gửi ngay sau khi đăng ký Local thành công, chứa liên kết xác thực có hiệu lực giới hạn thời gian.

**FR-NOTI-02 — OTP xác nhận thanh toán** — Gửi qua Email/SMS khi hành khách khởi tạo giao dịch thanh toán, đồng bộ với TTL 5 phút của giao dịch.

**FR-NOTI-03 — Gửi vé điện tử (E-ticket)** — Gửi ngay khi Booking & Seat Service phát sự kiện `TicketIssued`, đính kèm mã PNR và QR code.

**FR-NOTI-04 — Email chiến dịch cá nhân hóa** — Gửi thông báo ưu đãi/voucher theo phân khúc khách hàng (dựa trên hạng thành viên, lịch sử bay), được Admin khởi tạo hoặc lên lịch tự động.

- *Business Rules chung của module:* Mọi thông báo được xử lý bất đồng bộ qua Message Broker (Notification Service là consumer của các domain event liên quan), đảm bảo việc gửi mail chậm hoặc lỗi tạm thời không làm ảnh hưởng đến luồng nghiệp vụ chính.

### 3.8 Module Reports

**FR-REP-01 — Dashboard tổng quan cho Admin**

- *Output:* Các chỉ số: tổng doanh thu, số lượt đặt vé thành công, tỷ lệ lấp đầy ghế (Load Factor = số ghế đã bán / tổng số ghế), phân bổ doanh thu theo hãng bay/tuyến bay.
- *Business Rules:* Hỗ trợ lọc theo mốc thời gian định sẵn (Hôm nay, Hôm qua, Tuần trước) và khoảng ngày tùy chọn; dữ liệu báo cáo được tổng hợp theo mô hình CQRS — đọc từ các read model đã được denormalize sẵn (không truy vấn trực tiếp trên dữ liệu giao dịch gốc) nhằm tránh ảnh hưởng hiệu năng đến các service nghiệp vụ.

---

## 4. THIẾT KẾ GIAO DỊCH PHÂN TÁN (SAGA PATTERN WORKFLOW)

### 4.1 Lựa chọn mô hình Saga

Luồng nghiệp vụ đặt vé xuyên suốt nhiều Bounded Context (Booking, Payment, Loyalty, Notification), do đó không thể dùng transaction ACID truyền thống. AERO_SOA áp dụng **Saga Orchestration** (thay vì Choreography thuần túy) cho luồng đặt vé, với một **Booking Saga Orchestrator** — một thành phần logic (có thể triển khai trong Booking & Seat Service hoặc như một service điều phối riêng) chịu trách nhiệm phát lệnh (command) tuần tự đến từng service và lắng nghe kết quả để quyết định bước tiếp theo hoặc kích hoạt bồi hoàn. Lựa chọn Orchestration giúp luồng nghiệp vụ trung tâm — vốn có logic điều kiện phức tạp và yêu cầu khả năng giám sát/truy vết cao — dễ kiểm soát hơn so với Choreography thuần sự kiện.

### 4.2 Bảng luồng Saga: "Đặt vé → Khóa ghế → Thanh toán → Xuất vé → Gửi Mail"

| Bước | Service thực thi | Hành động chính (Local Transaction) | Hành động bồi hoàn (Compensating Transaction) |
| --- | --- | --- | --- |
| 1 | Booking & Seat Service | Khóa ghế qua Redis Distributed Lock (TTL 5 phút), tạo Booking trạng thái `PENDING_PAYMENT` | Nhả khóa ghế trên Redis, chuyển Booking sang `CANCELLED` |
| 2 | Loyalty & Voucher Service | (Nếu có) Áp dụng voucher, trừ điểm nếu đổi điểm lấy voucher, đánh dấu voucher `USED` | Hoàn trạng thái voucher về `AVAILABLE`, hoàn điểm đã trừ (Loyalty Refund) |
| 3 | Payment Service | Khởi tạo giao dịch thanh toán số tiền cố định, TTL 5 phút, gửi yêu cầu đến cổng thanh toán | Hủy giao dịch thanh toán (`CANCELLED`), hoặc hoàn tiền (`REFUNDED`) nếu tiền đã bị trừ |
| 4 | Booking & Seat Service | Xác nhận thanh toán thành công → chuyển vé từ `LOCKED` sang `ISSUED`, sinh mã PNR/QR | Hủy vé đã xuất (`VOIDED`), nhả ghế về `AVAILABLE` |
| 5 | Notification Service | Gửi email vé điện tử (E-ticket) kèm PNR/QR code | Gửi email thông báo hủy booking (nếu Saga thất bại ở bước sau khi mail đã gửi — trường hợp hiếm, xử lý qua log đối soát) |

### 4.3 Kịch bản Happy Path

Hành khách chọn ghế → hệ thống khóa ghế thành công (bước 1) → hành khách áp dụng voucher hợp lệ (bước 2) → thanh toán thành công trong thời hạn TTL (bước 3) → Saga Orchestrator nhận sự kiện `PaymentCompleted`, ra lệnh xuất vé (bước 4) → gửi vé điện tử qua email (bước 5). Toàn bộ Booking chuyển trạng thái cuối cùng `CONFIRMED`. Sau đó, khi nhận `FlightCompleted`, Loyalty chạy flow hậu kỳ để cộng điểm đúng một lần cho từng hành khách đã sử dụng vé.

### 4.4 Các kịch bản thất bại (Failure Scenarios)

**a) Khách chủ động hủy trước khi thanh toán:**
Saga nhận lệnh hủy tại bước 1 hoặc 2 → thực hiện bồi hoàn ngược từ bước hiện tại về bước 1: hoàn voucher/điểm (nếu đã áp dụng) → nhả khóa ghế → Booking chuyển `CANCELLED`. Không có bước nào ở Payment hay Loyalty (cộng điểm) bị ảnh hưởng vì chưa từng thực thi.

**b) Thanh toán thất bại (bước 3 lỗi):**
Payment Service phát sự kiện `PaymentFailed` → Saga Orchestrator kích hoạt bồi hoàn ngược: hoàn voucher/điểm đã áp dụng ở bước 2 → nhả khóa ghế ở bước 1 → Booking chuyển `PAYMENT_FAILED` rồi `CANCELLED`. Hành khách được thông báo để thử lại với phiên đặt vé mới.

**c) Hết hạn TTL 5 phút (timeout ở bước 1–3):**
Đây là trường hợp đặc biệt không đến từ một lỗi tường minh mà từ việc Redis Lock và giao dịch Payment hết hạn tự nhiên. Cơ chế xử lý gồm hai lớp: (1) **passive expiry** — khi hành khách hoặc hệ thống truy vấn lại trạng thái booking sau TTL, phát hiện khóa đã hết hạn và tự động chuyển trạng thái; (2) **active reconciliation** — một tiến trình nền (scheduled job) quét định kỳ các Booking ở trạng thái `PENDING_PAYMENT` quá TTL để chủ động kích hoạt luồng bồi hoàn, đảm bảo không có ghế/điểm/voucher bị "kẹt" vĩnh viễn do lỗi hệ thống hoặc mất kết nối message broker.

**d) Lỗi xuất vé sau khi thanh toán đã thành công (bước 4 lỗi):**
Đây là kịch bản nghiêm trọng nhất vì tiền đã được thu. Saga Orchestrator kích hoạt **Refund tự động** ở Payment Service (bồi hoàn ngược từ bước 3), đồng thời hoàn voucher/điểm ở bước 2 và nhả ghế ở bước 1. Toàn bộ quá trình bồi hoàn được ghi log chi tiết vào `saga_instance_states` (MongoDB) để phục vụ đối soát và, nếu cần, can thiệp thủ công từ Admin.

### 4.5 Trạng thái Saga Instance

Mỗi lần thực thi Saga được gắn một `saga_id` duy nhất, trạng thái được lưu và cập nhật xuyên suốt các bước trong MongoDB (`saga_instance_states`), cho phép Saga Orchestrator (hoặc một tiến trình phục hồi sau sự cố) truy vấn lại tiến trình đã hoàn thành đến bước nào để tiếp tục hoặc bồi hoàn đúng vị trí, tránh xử lý trùng lặp (nhờ kết hợp với Idempotency Key).

---

## 5. ĐẶC TẢ CHI TIẾT CƠ SỞ DỮ LIỆU (POLYGLOT PERSISTENCE)

---

## 6. YÊU CẦU PHI CHỨC NĂNG (NON-FUNCTIONAL REQUIREMENTS)

### 6.1 Hiệu năng (Performance & Concurrency)

- **NFR-PERF-01:** Thời gian phản hồi cho truy vấn tìm kiếm chuyến bay (có cache) không vượt quá 300ms ở mức tải trung bình (P95); truy vấn không có cache không vượt quá 1.5 giây.
- **NFR-PERF-02:** Hệ thống phải đảm bảo tính đúng đắn tuyệt đối (zero overbooking) khi có tối thiểu 500 yêu cầu khóa ghế đồng thời trên cùng một chuyến bay trong khung thời gian mở bán cao điểm — được kiểm chứng bằng kiểm thử tải tập trung vào cơ chế Redis Distributed Lock.
- **NFR-PERF-03:** Thời gian xử lý toàn bộ luồng Saga đặt vé (từ khóa ghế đến xuất vé, chưa tính gửi mail) không vượt quá 3 giây trong điều kiện vận hành bình thường.
- **NFR-PERF-04:** Hệ thống áp dụng CQRS cho các truy vấn báo cáo (Module Reports) nhằm tách tải đọc khỏi các service ghi giao dịch chính, tránh hiện tượng nghẽn cổ chai (bottleneck) khi Admin truy xuất dashboard trong giờ cao điểm đặt vé.

### 6.2 Bảo mật (Security)

- **NFR-SEC-01:** Mật khẩu người dùng được băm bằng thuật toán Argon2 (hoặc BCrypt với cost factor tối thiểu 12) — không lưu trữ mật khẩu dạng plaintext hoặc mã hóa hai chiều dưới bất kỳ hình thức nào.
- **NFR-SEC-02:** Toàn bộ Access Token/Refresh Token là JWT có chữ ký (signature) bằng thuật toán RS256, được xác minh tại API Gateway trước khi định tuyến request đến service nội bộ.
- **NFR-SEC-03:** Áp dụng chính sách CORS nghiêm ngặt, chỉ cho phép các domain đã được whitelist truy cập API.
- **NFR-SEC-04:** Toàn bộ truy vấn cơ sở dữ liệu sử dụng câu lệnh tham số hóa (parameterized query) hoặc ORM có kiểm soát, ngăn chặn tuyệt đối lỗ hổng SQL Injection.
- **NFR-SEC-05:** Toàn bộ giao tiếp giữa Client–Gateway và Gateway–Service (khi vượt qua ranh giới mạng không tin cậy) bắt buộc sử dụng HTTPS/TLS 1.2 trở lên.
- **NFR-SEC-06:** Dữ liệu cá nhân nhạy cảm (số giấy tờ tùy thân, thông tin liên hệ) được mã hóa tại tầng lưu trữ (encryption at rest) và chỉ được truy cập bởi các service có thẩm quyền tương ứng theo nguyên tắc đặc quyền tối thiểu (least privilege).

### 6.3 Tính khả dụng và Phục hồi (Availability & Fault Tolerance)

- **NFR-AVAIL-01:** Mục tiêu khả dụng hệ thống (uptime) tối thiểu 99.5% hàng tháng đối với các service thuộc luồng nghiệp vụ chính (Booking, Payment).
- **NFR-AVAIL-02:** Cơ chế retry với backoff theo cấp số nhân (exponential backoff) được áp dụng cho mọi lệnh gọi bất đồng bộ qua RabbitMQ; sau số lần retry tối đa (cấu hình được, mặc định 3–5 lần), message được chuyển vào **Dead Letter Queue (DLQ)** để xử lý thủ công hoặc phân tích nguyên nhân, tránh mất mát sự kiện nghiệp vụ quan trọng (như `PaymentCompleted` hay `TicketIssued`).
- **NFR-AVAIL-03:** Saga Orchestrator phải có khả năng tự phục hồi (self-recovery) sau khi khởi động lại, bằng cách đọc lại trạng thái từ collection `saga_instance_states` (MongoDB) và tiếp tục hoặc bồi hoàn đúng các Saga đang ở trạng thái `IN_PROGRESS`/`COMPENSATING`.
- **NFR-AVAIL-04:** Mỗi microservice triển khai ở chế độ nhiều instance (horizontal scaling) phía sau load balancer, không lưu trạng thái phiên tại tầng ứng dụng (stateless service) — toàn bộ trạng thái phiên/khóa được đưa ra Redis để đảm bảo bất kỳ instance nào cũng có thể xử lý request kế tiếp.
- **NFR-AVAIL-05:** Có cơ chế giám sát (health check) định kỳ cho từng service và cảnh báo tự động (alerting) khi tỷ lệ lỗi vượt ngưỡng hoặc độ trễ hàng đợi RabbitMQ tăng bất thường, hỗ trợ phát hiện sớm sự cố trước khi ảnh hưởng đến trải nghiệm hành khách.

---

*— Hết tài liệu —*