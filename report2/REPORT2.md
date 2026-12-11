---
title: "Báo cáo Giữa kỳ: Thiết kế Hệ thống RESTful API, Nghiệp vụ CRUD, Swagger UI và Cơ sở Dữ liệu Đa dịch vụ (Database-per-Service)"
subtitle: "Phân hệ RESTful API, CRUD, Swagger UI & Cơ sở dữ liệu — Dự án AERO_SOA"
author: "Nhóm sinh viên thực hiện — Khoa Công nghệ Thông tin, Trường Đại học Tôn Đức Thắng"
date: "2026"
lang: vi
---

# TRANG BÌA

## Bìa ngoài

**TỔNG LIÊN ĐOÀN LAO ĐỘNG VIỆT NAM**  
**TRƯỜNG ĐẠI HỌC TÔN ĐỨC THẮNG**  
**KHOA CÔNG NGHỆ THÔNG TIN**

---

**BÁO CÁO GIỮA KỲ**  
**MÔN HỌC: KIẾN TRÚC HƯỚNG DỊCH VỤ**

**ĐỀ TÀI:**  
**HỆ THỐNG ĐẶT VÉ MÁY BAY VÀ KHÁCH HÀNG THÂN THIẾT (AERO_SOA)**  
*(Phân hệ RESTful API, Nghiệp vụ CRUD, Swagger UI và Cơ sở dữ liệu Đa dịch vụ)*

- **Nhóm sinh viên thực hiện:**
  1. Nguyễn Gia Bảo — MSSV: `52400101`
  2. Trịnh Tấn Dương — MSSV: `52400111`
  3. Nguyễn Nhật Duy — MSSV: `52400113`
  4. Đinh Nhật Minh — MSSV: `52400139`
  5. Trần Ngọc Tấn — MSSV: `52400158`
- **Địa điểm và thời gian:** Thành phố Hồ Chí Minh, Năm 2026

## Bìa trong

**TỔNG LIÊN ĐOÀN LAO ĐỘNG VIỆT NAM**  
**TRƯỜNG ĐẠI HỌC TÔN ĐỨC THẮNG**  
**KHOA CÔNG NGHỆ THÔNG TIN**

**BÁO CÁO GIỮA KỲ**  
**ĐỀ TÀI: HỆ THỐNG ĐẶT VÉ MÁY BAY VÀ KHÁCH HÀNG THÂN THIẾT (AERO_SOA)**

- **Người hướng dẫn:** ThS. Trần Quốc Trường
- **Nhóm sinh viên thực hiện và phân công phụ trách:**
  1. Nguyễn Gia Bảo — MSSV: `52400101` *(Leader, Thiết kế hợp đồng API, Identity & Notification Service — Node.js/Express)*
  2. Trịnh Tấn Dương — MSSV: `52400111` *(Loyalty & Voucher Service, Analytics & Reporting Service — Python/FastAPI)*
  3. Nguyễn Nhật Duy — MSSV: `52400113` *(Payment Service — PHP/Laravel)*
  4. Đinh Nhật Minh — MSSV: `52400139` *(Booking & Seat Service — Java/Spring Boot)*
  5. Trần Ngọc Tấn — MSSV: `52400158` *(Flight Catalog Service — Go/Gin)*
- **Mã học phần / Học kỳ / Nhóm lớp:** `504070` — Kiến trúc hướng dịch vụ — Học kỳ 1 (2026) — Nhóm `N03`
- **Địa điểm và thời gian:** Thành phố Hồ Chí Minh, Năm 2026

---

# TRANG NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN

**Giảng viên hướng dẫn:** ThS. Trần Quốc Trường

- Nhận xét về thái độ thực hiện của nhóm: .............................................................................
- Nhận xét về nội dung và hình thức báo cáo: ........................................................................
- Nhận xét về sản phẩm phần mềm và kết quả thực nghiệm: ..........................................................
- Điểm đánh giá: .................... / 10

*TP. Hồ Chí Minh, ngày ..... tháng ..... năm 2026*  
**Giảng viên hướng dẫn**  
*(Ký và ghi rõ họ tên)*

---

# LỜI CẢM ƠN

Trước hết, tập thể nhóm thực hiện xin trân trọng cảm ơn Ban Giám hiệu Trường Đại học Tôn Đức Thắng và quý Thầy Cô Khoa Công nghệ Thông tin đã xây dựng chương trình đào tạo bài bản cùng hệ thống phòng máy, tài liệu học thuật giúp nhóm có nền tảng vững chắc khi tiếp cận môn học Kiến trúc Hướng dịch vụ.

Nhóm xin gửi lời tri ân sâu sắc đến **ThS. Trần Quốc Trường**, giảng viên trực tiếp hướng dẫn đồ án. Ngay từ những tuần đầu triển khai giai đoạn giữa kỳ, những bài giảng thực tiễn cùng các góp ý tỉ mỉ của Thầy về cách phân tách ranh giới dịch vụ, chuẩn hóa đặc tả RESTful API (OpenAPI/Swagger) và thiết kế cơ sở dữ liệu độc lập cho từng phân hệ đã giúp nhóm tránh được nhiều sai sót kiến trúc và định hình rõ lộ trình phát triển cho toàn bộ hệ thống AERO_SOA.

Nhóm cũng xin cảm ơn gia đình, bạn bè cùng lớp đã luôn đồng hành, hỗ trợ tinh thần và tham gia kiểm thử chéo các API CRUD trong quá trình hoàn thiện tài liệu báo cáo giữa kỳ này. Đây là bước đệm quan trọng để nhóm tiếp tục mở rộng và hoàn thiện các tính năng nâng cao cho giai đoạn cuối kỳ sắp tới.

---

# TÓM TẮT BÁO CÁO

Báo cáo giữa kỳ trình bày quá trình thiết kế và hiện thực tầng dịch vụ nền tảng của hệ thống **AERO_SOA** theo kiến trúc Microservices đa ngôn ngữ và mô hình **Database-per-Service**. Hệ thống gồm 6 dịch vụ nghiệp vụ độc lập (*Identity & Notification* — Node.js/Express, *Flight Catalog* — Go/Gin, *Booking & Seat* — Java/Spring Boot, *Payment* — PHP/Laravel, *Loyalty & Voucher* — Python/FastAPI và *Analytics & Reporting* — Python/FastAPI), thống nhất giao tiếp qua chuẩn **RESTful API**, **Response Envelope** và bộ mã lỗi chung được đặc tả theo **OpenAPI 3.0.3 / Swagger UI**. Về lưu trữ, nhóm áp dụng **Polyglot Persistence** kết hợp PostgreSQL cho dữ liệu giao dịch ACID (sử dụng Soft Delete, Partial Unique Index, Optimistic Locking và `Idempotency-Key`), MongoDB cho nhật ký và read model báo cáo, cùng Redis cho cache tìm kiếm và khóa tạm thời.

---

# MỤC LỤC

- **TRANG BÌA**
- **TRANG NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN**
- **LỜI CẢM ƠN**
- **TÓM TẮT BÁO CÁO**
- **DANH MỤC HÌNH ẢNH**
- **DANH MỤC BẢNG BIỂU**
- **DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ**
- **CHƯƠNG 1 — TỔNG QUAN, MỤC TIÊU VÀ YÊU CẦU NGHIỆP VỤ**
  - 1.1 Mục tiêu và vai trò trong hệ thống
  - 1.2 Yêu cầu nghiệp vụ và chức năng
  - 1.3 Yêu cầu phi chức năng tại tầng API & Dữ liệu
- **CHƯƠNG 2 — KIẾN TRÚC, CÔNG NGHỆ VÀ CƠ SỞ LÝ THUYẾT ÁP DỤNG**
  - 2.1 Ngăn xếp công nghệ đa ngôn ngữ (Polyglot Microservices)
  - 2.2 Kiến trúc phân tầng nội bộ (Layered Architecture)
  - 2.3 Cơ sở lý thuyết áp dụng
- **CHƯƠNG 3 — THIẾT KẾ HỆ THỐNG, THÀNH PHẦN VÀ CƠ SỞ DỮ LIỆU**
  - 3.1 Sơ đồ thành phần và ranh giới dữ liệu (Component Diagram)
  - 3.2 Sơ đồ trạng thái vòng đời tài nguyên CRUD cốt lõi (State Diagram)
  - 3.3 Thiết kế Cơ sở dữ liệu chi tiết từng dịch vụ
- **CHƯƠNG 4 — LUỒNG HOẠT ĐỘNG, KỸ THUẬT TRIỂN KHAI VÀ CHI TIẾT API – LỖI**
  - 4.1 Luồng xử lý chuẩn của một HTTP CRUD Request
  - 4.2 Kỹ thuật triển khai và logic nghiệp vụ tiêu biểu trong mã nguồn
  - 4.3 Danh sách chi tiết từng API, Trạng thái Thành công & Các lỗi thường gặp
- **CHƯƠNG 5 — XỬ LÝ NGOẠI LỆ, BẢO MẬT VÀ KIỂM THỬ**
  - 5.1 Xử lý ngoại lệ tập trung (Global Exception Handling)
  - 5.2 Cơ chế bảo mật tại tầng API và Cơ sở dữ liệu
  - 5.3 Kiểm thử bằng Swagger UI và Bộ test tự động hiện có
  - 5.4 Kết quả kiểm thử thực tế trên hệ thống đang chạy (Live Verification)
- **CHƯƠNG 6 — ĐÁNH GIÁ KẾT QUẢ, HẠN CHẾ VÀ HƯỚNG PHÁT TRIỂN**
  - 6.1 Ưu điểm đạt được
  - 6.2 Hạn chế hiện tại quan sát từ mã nguồn
  - 6.3 Hướng phát triển tiếp theo
- **TÀI LIỆU THAM KHẢO**

---

# DANH MỤC HÌNH ẢNH

| Mã hình | Tên hình | Loại | Trạng thái |
| --- | --- | --- | --- |
| Hình 2.1 | Kiến trúc phân tầng nội bộ (Layered Architecture) của Microservice | `[DIAGRAM]` | Có sẵn |
| Hình 3.1 | Kiến trúc tầng RESTful API, CRUD và Database-per-Service | `[DIAGRAM]` | Có sẵn |
| Hình 3.2 | Biểu đồ lớp (Class Diagram) — Booking & Seat Service | `[DIAGRAM]` | Có sẵn |
| Hình 3.3 | Biểu đồ lớp (Class Diagram) — Payment Service | `[DIAGRAM]` | Có sẵn |
| Hình 3.4 | Biểu đồ lớp (Class Diagram) — Loyalty & Voucher Service | `[DIAGRAM]` | Có sẵn |
| Hình 3.5 | Biểu đồ lớp (Class Diagram) — Flight Catalog, Identity & Notification và Analytics Service | `[DIAGRAM]` | Có sẵn |
| Hình 3.6 | UML State Diagram — Vòng đời trạng thái Seat, Booking và Payment | `[DIAGRAM]` | Có sẵn |
| Hình 3.7 | Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu `flight_db` và `booking_db` | `[DIAGRAM]` | Có sẵn |
| Hình 3.8 | Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu `identity_db`, `payment_db` và `loyalty_db` | `[DIAGRAM]` | Có sẵn |
| Hình 3.9 | Mô hình lưu trữ Polyglot — Các collection MongoDB và khóa Redis | `[DIAGRAM]` | Có sẵn |
| Hình 3.10 | Schema MongoDB `reporting_mongo` (Analytics & Reporting Service) | `[DIAGRAM]` | Có sẵn |
| Hình 4.1 | UML Sequence Diagram — Luồng xử lý chuẩn của một HTTP CRUD Request | `[DIAGRAM]` | Có sẵn |
| Hình 5.1 | Giao diện Swagger UI (`/docs/`) tổng hợp đặc tả OpenAPI thực tế | `[SCREENSHOT]` | Có sẵn |
| Hình 5.2 | Kết quả kiểm thử API thành công (`200 OK` — Auth Login & Flight Search) | `[SCREENSHOT]` | Có sẵn |
| Hình 5.3 | Kết quả kiểm thử xử lý lỗi chuẩn JSON (`400 VALIDATION_ERROR`, `401`, `403`) | `[SCREENSHOT]` | Có sẵn |
| Hình 5.4 | Kết quả truy vấn kiểm chứng dữ liệu trên 5 PostgreSQL Database | `[SCREENSHOT]` | Có sẵn |

*Danh mục hình ảnh của báo cáo giữa kỳ.*

---

# DANH MỤC BẢNG BIỂU

| Mã bảng | Tên bảng |
| --- | --- |
| Bảng 1.1 | Yêu cầu chức năng cốt lõi của 6 microservice |
| Bảng 2.1 | Ngăn xếp công nghệ, cổng dịch vụ, database sở hữu và OpenAPI contract |
| Bảng 3.1 | Danh sách collection và chỉ mục của `reporting_mongo` |
| Bảng 4.1 | Bảng mã trạng thái HTTP đầy đủ (Thành công & Lỗi) |
| Bảng 4.2 | Danh sách API và mã lỗi của Identity & Notification Service (`:8085`) |
| Bảng 4.3 | Danh sách API và mã lỗi của Flight Catalog Service (`:8081`) |
| Bảng 4.4 | Danh sách API và mã lỗi của Booking & Seat Service (`:8082`) |
| Bảng 4.5 | Danh sách API và mã lỗi của Payment Service (`:8083`) |
| Bảng 4.6 | Danh sách API và mã lỗi của Loyalty & Voucher Service (`:8084`) |
| Bảng 4.7 | Danh sách API và mã lỗi của Analytics & Reporting Service (`:8086`) |
| Bảng 5.1 | Tổng hợp các tệp kiểm thử tự động trong `src/backend/*/tests` |

*Danh mục bảng biểu của báo cáo giữa kỳ.*

---

# DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ

| Từ viết tắt | Thuật ngữ đầy đủ | Giải nghĩa |
| :--- | :--- | :--- |
| **API** | Application Programming Interface | Giao diện lập trình ứng dụng |
| **CRUD** | Create, Read, Update, Delete | 4 thao tác cơ bản trên dữ liệu (Tạo, Đọc, Cập nhật, Xóa) |
| **DB** | Database | Cơ sở dữ liệu |
| **DTO** | Data Transfer Object | Đối tượng truyền dữ liệu giữa các tầng hoặc qua API |
| **ERD** | Entity-Relationship Diagram | Mô hình thực thể kết hợp |
| **FK / PK / UK** | Foreign Key / Primary Key / Unique Key | Khóa ngoại / Khóa chính / Khóa duy nhất |
| **HTTP** | Hypertext Transfer Protocol | Giao thức truyền tải siêu văn bản |
| **IATA / ICAO** | International Air Transport Association / International Civil Aviation Organization | Mã sân bay chuẩn quốc tế 3 ký tự / 4 ký tự |
| **JSON / JSONB** | JavaScript Object Notation / Binary JSON | Định dạng trao đổi dữ liệu văn bản / lưu nhị phân trong PostgreSQL |
| **JWT** | JSON Web Token | Chuỗi mã hóa chứa thông tin xác thực và phân quyền người dùng |
| **OAS** | OpenAPI Specification | Chuẩn đặc tả RESTful API (hiển thị qua Swagger UI) |
| **ORM** | Object-Relational Mapping | Kỹ thuật ánh xạ đối tượng lập trình sang bảng quan hệ |
| **PNR** | Passenger Name Record | Mã đặt chỗ hành khách dùng để tra cứu vé điện tử |
| **RBAC** | Role-Based Access Control | Kiểm soát truy cập dựa trên vai trò (`PASSENGER`, `ADMIN`) |
| **REST** | Representational State Transfer | Kiểu kiến trúc thiết kế API qua HTTP |
| **SOA** | Service-Oriented Architecture | Kiến trúc hướng dịch vụ |
| **SQL** | Structured Query Language | Ngôn ngữ truy vấn có cấu trúc |
| **TTL** | Time To Live | Thời gian sống của dữ liệu tạm trên bộ nhớ đệm/khóa |
| **UML** | Unified Modeling Language | Ngôn ngữ mô hình hóa thống nhất |
| **UUID** | Universally Unique Identifier | Mã định danh duy nhất toàn cầu (128-bit) |

---

# CHƯƠNG 1 — TỔNG QUAN, MỤC TIÊU VÀ YÊU CẦU NGHIỆP VỤ

## 1.1 Mục tiêu và vai trò trong hệ thống

Trong một hệ thống phần mềm phân tán theo kiến trúc hướng dịch vụ (Microservices), mỗi dịch vụ đảm nhiệm một miền nghiệp vụ độc lập (Bounded Context). Để các ứng dụng khách (Web Client, Web Admin) hoặc các công cụ kiểm thử có thể tương tác nhất quán với nhiều dịch vụ được viết bằng các ngôn ngữ khác nhau, hệ thống cần xây dựng một lớp giao tiếp **RESTful API** chuẩn hóa, đi kèm **tài liệu đặc tả OpenAPI / Swagger UI** và mô hình lưu trữ dữ liệu tách biệt **Database-per-Service**.

Phạm vi của báo cáo chuyên đề này tập trung chuyên sâu vào ba trụ cột nền tảng tại tầng dịch vụ:
1. **Chuẩn hóa RESTful API & Nghiệp vụ CRUD:** Thiết kế, cài đặt và xử lý lỗi nhất quán cho toàn bộ thao tác Tạo (`Create`), Đọc (`Read`/Tìm kiếm), Cập nhật (`Update`) và Xóa (`Delete`) trên 6 dịch vụ nghiệp vụ.
2. **Tài liệu hóa và Kiểm thử tương tác qua Swagger UI (OpenAPI 3.0):** Áp dụng phương pháp thiết kế theo hợp đồng (*Contract-First*) thông qua bộ đặc tả YAML tại `shared/contracts/` kết hợp giao diện Swagger UI tự động trên FastAPI (`/docs`).
3. **Thiết kế Cơ sở dữ liệu độc lập (Database-per-Service & Polyglot Persistence):** Tổ chức schema, khóa chính/khóa ngoại, ràng buộc toàn vẹn, chỉ mục (index) và cơ chế đồng thời dữ liệu cho từng dịch vụ trên PostgreSQL và MongoDB.

## 1.2 Yêu cầu nghiệp vụ và chức năng

| Mã | Nhóm chức năng | Yêu cầu nghiệp vụ cốt lõi (dựa trên triển khai thực tế) |
| :-: | :--- | :--- |
| **FR-01** | **Định danh & Người dùng** | Đăng ký tài khoản (`PASSENGER`), đăng nhập cấp JWT (`accessToken` + `refreshToken`), làm mới/thu hồi token, quản lý hồ sơ cá nhân, đổi mật khẩu và quản trị danh sách người dùng (`ADMIN`), kèm tra cứu thông báo và chiến dịch thông báo. |
| **FR-02** | **Danh mục Chuyến bay** | Quản trị CRUD đầy đủ cho Sân bay (`airports`), Hãng hàng không (`airlines`), Tàu bay (`planes`) và Chuyến bay (`flights`); hỗ trợ tìm kiếm chuyến bay công khai theo tuyến/ngày/hạng ghế và kiểm tra ghế trống. |
| **FR-03** | **Đặt vé & Giữ ghế** | Xem sơ đồ ghế theo chuyến bay, giữ ghế tạm thời (`LOCKED`) hoặc giải phóng khóa ghế, tạo đơn đặt vé (`PENDING_PAYMENT`), hủy đơn và tra cứu vé điện tử theo ID hoặc mã `PNR`. |
| **FR-04** | **Thanh toán** | Tạo giao dịch thanh toán gắn với `bookingId` (hỗ trợ `MOMO`, `STRIPE`) có kiểm soát chống trùng lặp (`Idempotency-Key`), tra cứu trạng thái giao dịch, hủy giao dịch, hoàn tiền (`refund`) và thống kê quản trị. |
| **FR-05** | **Khách hàng Thân thiết & Voucher** | CRUD quy tắc hạng thành viên (`tier_rules`: `SILVER`, `GOLD`, `DIAMOND`), quản trị danh mục `vouchers` (tạo đơn lẻ/hàng loạt), kiểm tra hợp lệ (`validate`), áp dụng giảm giá (`apply`), đổi điểm lấy voucher (`redeem`), gán/hoàn voucher và điều chỉnh điểm thành viên. |
| **FR-06** | **Báo cáo & Thống kê** | Đọc số liệu tổng quan dashboard, doanh thu theo khoảng ngày, hệ số lấp đầy chuyến bay (`load-factor`) và quản lý snapshot báo cáo. |

*Bảng 1.1: Yêu cầu chức năng cốt lõi của 6 microservice.*

## 1.3 Yêu cầu phi chức năng tại tầng API & Dữ liệu

- **Tính nhất quán giao diện lập trình:** Toàn bộ 6 dịch vụ dù viết bằng 5 ngôn ngữ khác nhau đều phải trả về cùng cấu trúc **Response Envelope** (`success`, `message`, `data`, `error`, `timestamp`, `requestId`) và bộ mã lỗi HTTP/Error Code thống nhất (`shared/docs/APIs.md`).
- **Tính cô lập dữ liệu (Data Isolation):** Mỗi microservice chỉ kết nối và truy vấn cơ sở dữ liệu riêng thuộc sở hữu của mình; tuyệt đối không truy vấn chéo bảng giữa các database.
- **Tính toàn vẹn và an toàn dữ liệu:** Áp dụng xóa mềm (`deleted_at IS NULL`), ràng buộc miền giá trị (`CHECK`), chỉ mục duy nhất có điều kiện (*Partial Unique Index*), khóa lạc quan (*Optimistic Locking* với cột `version`) và truy vấn tham số hóa (*Parameterized Queries* / ORM) chống SQL Injection.

---

# CHƯƠNG 2 — KIẾN TRÚC, CÔNG NGHỆ VÀ CƠ SỞ LÝ THUYẾT ÁP DỤNG

## 2.1 Ngăn xếp công nghệ đa ngôn ngữ (Polyglot Microservices)

| STT | Microservice | Ngôn ngữ / Framework | Port | Database sở hữu | OpenAPI Contract |
| :-: | :--- | :--- | :---: | :--- | :--- |
| 1 | **Identity & Notification** | Node.js / Express 5 | `8085` | `identity_db` (PostgreSQL) + `identity_mongo` (MongoDB) | `identity_contract.yaml` |
| 2 | **Flight Catalog** | Go / Gin | `8081` | `flight_db` (PostgreSQL) + `flight_mongo` (MongoDB) | `flight_contract.yaml` |
| 3 | **Booking & Seat** | Java 21 / Spring Boot 3 | `8082` | `booking_db` (PostgreSQL) + `booking_mongo` (MongoDB) | `booking_contract.yaml` |
| 4 | **Payment** | PHP 8 / Laravel | `8083` | `payment_db` (PostgreSQL) | `payment_contract.yaml` |
| 5 | **Loyalty & Voucher** | Python / FastAPI | `8084` | `loyalty_db` (PostgreSQL) + `loyalty_mongo` (MongoDB) | `loyalty_contract.yaml` |
| 6 | **Analytics & Reporting** | Python / FastAPI | `8086` | `reporting_mongo` (MongoDB) | `analytics_contract.yaml` |

*Bảng 2.1: Ngăn xếp công nghệ, cổng dịch vụ, database sở hữu và OpenAPI contract.*

## 2.2 Kiến trúc phân tầng nội bộ (Layered Architecture)

Mỗi microservice trong mã nguồn thực tế (`src/backend/*`) được tổ chức theo kiến trúc 4 tầng tách biệt rõ trách nhiệm như minh họa ở Hình 2.1:

![Hình 2.1: Kiến trúc phân tầng nội bộ (Layered Architecture) của Microservice](images/fig-r2-0-layered-architecture.png)

*Hình 2.1: Kiến trúc phân tầng nội bộ (Layered Architecture) của Microservice.*

Cách tách tầng này đảm bảo: tầng Controller không chứa logic nghiệp vụ hay câu lệnh SQL; tầng Repository không chứa quy tắc kiểm tra quyền hay công thức tính tiền; mọi ngoại lệ phát sinh ở Service/Repository đều được đẩy lên **Global Error Handler** để chuẩn hóa đầu ra.

## 2.3 Cơ sở lý thuyết áp dụng

1. **Thiết kế RESTful API & HTTP Semantics [1], [4]:** Tài nguyên được đặt tên theo danh từ số nhiều (`/airports`, `/flights`, `/bookings`, `/vouchers`), định danh bằng `UUID` chuẩn hóa, phân tách rõ ngữ nghĩa động từ HTTP (`GET` truy vấn an toàn, `POST` tạo mới hoặc thực thi hành động nghiệp vụ, `PATCH`/`PUT` cập nhật từng phần hoặc toàn phần, `DELETE` xóa tài nguyên) và mã trạng thái HTTP (`200`, `201`, `202`, `204`, `400`, `401`, `403`, `404`, `405`, `409`, `422`, `500`) [1], [4].
2. **Contract-First với OpenAPI 3.0 & Swagger UI [9]:** Hợp đồng API (`shared/contracts/*.yaml`) được định nghĩa trước về đường dẫn, schema JSON, tham số và mã lỗi theo chuẩn OpenAPI 3.0.3 [9], đóng vai trò nguồn tham chiếu chung cho cả backend và công cụ kiểm thử Swagger UI.
3. **Database-per-Service & Polyglot Persistence [1], [2], [3], [4]:**
   - **PostgreSQL [7]** được dùng cho các dữ liệu giao dịch có cấu trúc chặt chẽ và cần tính ACID cao (tài khoản, lịch bay, ghế, đặt vé, thanh toán, voucher).
   - **MongoDB [8]** được dùng cho dữ liệu phi cấu trúc / nhật ký và mô hình đọc tổng hợp (lịch sử thông báo, chiến dịch, lịch sử điểm, các bảng tổng hợp doanh thu/lấp đầy của Analytics).
   - **Redis [6]** hỗ trợ lưu trạng thái truy cập nhanh có thời hạn (TTL) như cache tìm kiếm chuyến bay, khóa ghế tạm thời và kiểm tra trùng lặp thanh toán.
4. **Soft Delete kết hợp Partial Unique Index [7]:** Thay vì xóa vật lý (`DELETE FROM`) làm đứt gãy lịch sử tham chiếu vé/thanh toán, các bảng PostgreSQL sử dụng cột `deleted_at TIMESTAMPTZ`. Ràng buộc duy nhất (như `email`, `iata_code`, `code` voucher) chỉ áp dụng trên bản ghi còn hiệu lực qua cơ chế của PostgreSQL [7]:
   `CREATE UNIQUE INDEX ... ON table(col) WHERE deleted_at IS NULL;`
   Nhờ đó, một mã đã bị xóa mềm vẫn có thể được tạo lại trong tương lai mà không gây xung đột khóa duy nhất.
5. **Optimistic Locking, Idempotency & JWT [4], [5], [7]:** Bảng `seats` dùng cột `version BIGINT` để phát hiện xung đột cập nhật đồng thời [7]; tầng Payment bắt buộc header `Idempotency-Key` (độ dài `16–100` ký tự) kết hợp unique index `uq_payments_idempotency_active` nhằm bảo đảm gửi lại cùng một request thanh toán không tạo ra giao dịch kép [4]; tầng xác thực sử dụng chuẩn JWT (RFC 7519) [5].

---

# CHƯƠNG 3 — THIẾT KẾ HỆ THỐNG, THÀNH PHẦN VÀ CƠ SỞ DỮ LIỆU

## 3.1 Sơ đồ thành phần và ranh giới dữ liệu (Component Diagram)

Hình 3.1 mô tả kiến trúc thành phần trong phạm vi tầng dịch vụ và lưu trữ: các ứng dụng khách hoặc công cụ kiểm thử (`Swagger UI`, `Postman`) tương tác trực tiếp với 6 microservice qua giao thức REST/JSON dựa trên bộ đặc tả OpenAPI (`shared/contracts/*.yaml`). Mỗi microservice sở hữu hoàn toàn một hoặc một cặp cơ sở dữ liệu độc lập, không có kết nối truy vấn chéo sang database của dịch vụ khác.

![Hình 3.1: Kiến trúc tầng RESTful API, CRUD và Database-per-Service](images/fig-r2-1-api-architecture.png)

*Hình 3.1: Kiến trúc tầng RESTful API, CRUD và Database-per-Service.*

Ở mức thiết kế hướng đối tượng bên trong từng dịch vụ, các sơ đồ lớp từ Hình 3.2 đến Hình 3.5 thể hiện mô hình phân tầng nhất quán (`Controller/Router → Service → Repository → Entity/Model`):
- **Booking & Seat (Hình 3.2):** Tách biệt `BookingController` khỏi `BookingService`, `TicketService` và `SeatLockManager`, trong đó thực thể `Seat` tích hợp trường `version` phục vụ Optimistic Locking.
- **Payment (Hình 3.3):** Tách lớp kiểm soát trùng lặp `EnsureIdempotency` và tầng xử lý giao dịch khỏi model `Payment`, `PaymentTransaction`, `Refund`.
- **Loyalty & Voucher (Hình 3.4) và Flight, Identity, Analytics (Hình 3.5):** Các lớp Schema/DTO đảm nhiệm kiểm tra dữ liệu đầu vào trước khi đưa vào tầng Service và Repository.

![Hình 3.2: Biểu đồ lớp (Class Diagram) — Booking & Seat Service](images/fig-4-2-class-booking-seat-service.png)

*Hình 3.2: Biểu đồ lớp (Class Diagram) — Booking & Seat Service.*

![Hình 3.3: Biểu đồ lớp (Class Diagram) — Payment Service](images/fig-4-3-class-payment-service.png)

*Hình 3.3: Biểu đồ lớp (Class Diagram) — Payment Service.*

![Hình 3.4: Biểu đồ lớp (Class Diagram) — Loyalty & Voucher Service](images/fig-4-4-class-loyalty-voucher-service.png)

*Hình 3.4: Biểu đồ lớp (Class Diagram) — Loyalty & Voucher Service.*

![Hình 3.5: Biểu đồ lớp (Class Diagram) — Flight Catalog, Identity & Notification và Analytics Service](images/fig-4-5-class-flight-identity-analytics.png)

*Hình 3.5: Biểu đồ lớp (Class Diagram) — Flight Catalog, Identity & Notification và Analytics Service.*

## 3.2 Sơ đồ trạng thái vòng đời tài nguyên CRUD cốt lõi (State Diagram)

Hình 3.6 mô tả máy trạng thái của ba thực thể giao dịch chính (`seats`, `bookings`, `payments`) tương ứng với các thao tác API CRUD:

![Hình 3.6: UML State Diagram vòng đời Seat, Booking và Payment](images/fig-r2-2-crud-state-lifecycle.png)

*Hình 3.6: UML State Diagram — Vòng đời trạng thái Seat, Booking và Payment.*

- **`SEAT_STATUS` (`booking_db.seats`):** Ghế khởi tạo ở trạng thái `AVAILABLE`. Khi hành khách gọi `POST /api/v1/seats/locks`, ghế chuyển sang `LOCKED`; nếu gọi `DELETE /api/v1/seats/locks/{lockId}` hoặc hết thời gian giữ ghế (TTL), ghế quay về `AVAILABLE`. Khi vé được phát hành (`ISSUED`), ghế chuyển sang trạng thái cuối `SOLD`.
- **`BOOKING_STATUS` (`booking_db.bookings`):** Đơn đặt chỗ tạo qua `POST /api/v1/bookings` mang trạng thái khởi tạo `PENDING_PAYMENT`. Đơn chuyển sang `CONFIRMED` khi thanh toán hoàn tất, `CANCELLED` khi người dùng gọi `POST /api/v1/bookings/{bookingId}/cancel`, hoặc `EXPIRED` nếu quá hạn `expires_at`.
- **`PAYMENT_STATUS` (`payment_db.payments`):** Giao dịch tạo qua `POST /api/v1/payments` bắt đầu ở `PROCESSING`, chuyển sang `COMPLETED` khi cổng thanh toán xác nhận thành công, `CANCELLED` khi gọi `/cancel`, và `REFUNDED` khi thực hiện hoàn tiền qua `/refund`.

## 3.3 Thiết kế Cơ sở dữ liệu chi tiết từng dịch vụ

Hệ thống áp dụng chiến lược Polyglot Persistence theo từng dịch vụ: 5 cơ sở dữ liệu PostgreSQL (Hình 3.7 và Hình 3.8) lưu trữ dữ liệu giao dịch có cấu trúc chặt chẽ và tính ACID cao; MongoDB và Redis (Hình 3.9) lưu nhật ký sự kiện, chiến dịch thông báo, read model báo cáo và trạng thái tạm thời có TTL. Mọi liên kết tham chiếu sang dịch vụ khác (như `bookings.user_id`, `bookings.flight_id`, `payments.booking_id`) chỉ lưu giá trị `UUID`, không tạo khóa ngoại (Foreign Key) xuyên cơ sở dữ liệu để bảo toàn tính độc lập.

![Hình 3.7: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu flight_db và booking_db](images/fig-4-6-erd-core-flight-booking.png)

*Hình 3.7: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu `flight_db` và `booking_db`.*

![Hình 3.8: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu identity_db, payment_db và loyalty_db](images/fig-4-7-erd-identity-payment-loyalty.png)

*Hình 3.8: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu `identity_db`, `payment_db` và `loyalty_db`.*

![Hình 3.9: Mô hình lưu trữ Polyglot — Các collection MongoDB và khóa Redis](images/fig-4-8-erd-polyglot-mongo-redis.png)

*Hình 3.9: Mô hình lưu trữ Polyglot — Các collection MongoDB và khóa Redis.*

### 3.3.1 Identity & Notification (`identity_db` & `identity_mongo`)
Nguồn schema: `infrastructure/init-db/04_identity_db.sql` và `06_init_mongo.js`.

- **Bảng `users` (`identity_db`):**
  - **Cột chính:** `id` (`UUID` PK), `email` (`VARCHAR(255)` NOT NULL), `password_hash` (`VARCHAR(255)`), `full_name` (`VARCHAR(255)` NOT NULL), `phone` (`VARCHAR(30)`), `date_of_birth` (`DATE`), `identity_document_encrypted` (`TEXT`), `role` (`user_role`: `PASSENGER`, `ADMIN`), `status` (`user_status`: `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `INACTIVE`), `google_id` (`VARCHAR(255)`), `email_verified_at` (`TIMESTAMPTZ`), `created_at`, `updated_at`, `deleted_at`.
  - **Ràng buộc & Chỉ mục:**
    - `CONSTRAINT users_email_lower_chk CHECK (email = lower(email))` — ép chuẩn chữ thường cho email.
    - `uq_users_email_active`: Unique trên `email` với điều kiện `deleted_at IS NULL`.
    - `uq_users_google_id_active`: Unique trên `google_id` khi khác NULL và chưa xóa mềm.
    - `idx_users_role_status`: Index phục vụ lọc danh sách người dùng ở API Admin.
- **MongoDB (`identity_mongo`):**
  - `notification_logs`: Lưu lịch sử gửi thông báo; index `(user_id, timestamp)` và unique `(event_id, channel)`.
  - `notification_campaigns`: Lưu chiến dịch gửi thông báo; unique `campaign_id`, index `(status, scheduled_at)`.
  - `activity_logs`: Lưu nhật ký thao tác theo `actor_id` và `(target_entity, target_id)`.

### 3.3.2 Flight Catalog (`flight_db`)
Nguồn schema: `infrastructure/init-db/01_flight_db.sql` (minh họa chi tiết tại Hình 3.7).

- **Ràng buộc toàn vẹn đáng chú ý:**
  - `airports`: `CHECK (iata_code = upper(iata_code))`, `CHECK (icao_code = upper(icao_code))`; Partial Unique Index `uq_airports_iata_active` và `uq_airports_icao_active`.
  - `planes`: `CHECK (max_seats > 0)`, lưu cấu hình sơ đồ khoang linh hoạt bằng kiểu `JSONB` (`cabin_layout`), unique active `registration_code`.
  - `flights`: `CHECK (departure_airport_id <> arrival_airport_id)` (cấm sân bay đi trùng sân bay đến), `CHECK (arrival_time > departure_time)` (cấm giờ hạ cánh nhỏ hơn hoặc bằng giờ cất cánh), `CHECK (base_price_economy >= 0)`, `CHECK (base_price_business >= 0)`.
  - **Chỉ mục tìm kiếm:** `idx_flights_search (departure_airport_id, arrival_airport_id, departure_time) WHERE deleted_at IS NULL` tối ưu hóa truy vấn của `GET /api/v1/flights/search`.

### 3.3.3 Booking & Seat (`booking_db`)
Nguồn schema: `infrastructure/init-db/02_booking_db.sql` (minh họa chi tiết tại Hình 3.7).

- **Ràng buộc & Cơ chế đồng thời:**
  - `seats`: Có `version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0)` phục vụ Optimistic Locking; `uq_seats_flight_number_active (flight_id, seat_number) WHERE deleted_at IS NULL`.
  - `bookings`: Các cột tiền `subtotal_amount`, `discount_amount`, `total_amount` đều có `CHECK (... >= 0)`; index `idx_bookings_user_status` tăng tốc API `GET /api/v1/bookings`.
  - `tickets`: `uq_tickets_pnr_active` bảo đảm mã PNR là duy nhất; `uq_tickets_seat_active ON tickets(seat_id) WHERE deleted_at IS NULL AND status <> 'VOIDED'` bảo đảm ở mọi thời điểm mỗi ghế vật lý chỉ thuộc tối đa 1 vé chưa bị hủy (`VOIDED`).

### 3.3.4 Payment (`payment_db`)
Nguồn schema: `infrastructure/init-db/05_payment_db.sql` (minh họa chi tiết tại Hình 3.8).

- **Ràng buộc chính:**
  - `payments`: `method` (`MOMO`, `STRIPE`), `status` (`PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`, `REFUNDED`); Partial Unique Index `uq_payments_idempotency_active (idempotency_key)` ngăn tạo 2 giao dịch trùng khóa idempotency.
  - `payment_transactions`: Lưu lịch sử tương tác (`PAYMENT`, `REFUND`) và dữ liệu phản hồi gốc `raw_response` (`JSONB`).
  - `refunds`: `CHECK (amount > 0)`, `uq_refunds_payment_id_active (payment_id) WHERE deleted_at IS NULL` bảo đảm mỗi giao dịch thanh toán chỉ có một yêu cầu hoàn tiền đang hiệu lực.

### 3.3.5 Loyalty & Voucher (`loyalty_db` & `loyalty_mongo`)
Nguồn schema: `infrastructure/init-db/03_loyalty_db.sql` và `06_init_mongo.js` (minh họa chi tiết tại Hình 3.8).

- **Ràng buộc chính:**
  - `loyalty_members`: `tier` (`SILVER`, `GOLD`, `DIAMOND`), `points_balance >= 0`, `flight_miles >= 0`, unique active `user_id`.
  - `tier_rules`: unique active `tier`, `minimum_points >= 0`.
  - `vouchers` & `vouchers_members`: `discount_value > 0`, ràng buộc `CHECK (discount_type <> 'PERCENT' OR discount_value <= 100)` ngăn cấu hình giảm giá quá 100%; `uq_vouchers_members_welcome_once` giới hạn mỗi người dùng chỉ nhận mã `WELCOME10` một lần.
  - `loyalty_mongo.loyalty_transaction_history`: Lưu lịch sử biến động điểm theo `(user_id, timestamp)`.

### 3.3.6 Analytics & Reporting (`reporting_mongo`)
Nguồn schema: `src/backend/analytics-reporting/app/core/database.py` & `report_repository.py`.

![Hình 3.10: Schema MongoDB reporting_mongo](images/fig-r2-4-analytics-reporting-mongo.png)

*Hình 3.10: Schema MongoDB `reporting_mongo` (Analytics & Reporting Service).*

| Collection | Mục đích lưu trữ | Chỉ mục (Index) chính |
| :--- | :--- | :--- |
| `daily_revenue` | Doanh thu tổng hợp theo ngày | `idx_revenue_business_date` (`date`) |
| `flight_occupancy` | Hệ số lấp đầy ghế theo từng chuyến bay | `idx_occupancy_departure` (`departure_time`) |
| `route_popularity` | Thống kê lượng đặt chỗ theo tuyến bay | Index tuyến bay (`origin`, `destination`) |
| `report_snapshots` | Lưu các bản snapshot báo cáo định kỳ / rebuild | Index thời gian tạo snapshot |
| `flight_dimensions` | Thông tin chiều chuyến bay hỗ trợ tổng hợp | `flight_id` |
| `processed_events` | Lưu sự kiện đầu vào phục vụ tổng hợp số liệu | `event_type`, `state` |

*Bảng 3.1: Danh sách collection và chỉ mục của `reporting_mongo`.*

---

# CHƯƠNG 4 — LUỒNG HOẠT ĐỘNG, KỸ THUẬT TRIỂN KHAI VÀ CHI TIẾT API – LỖI

## 4.1 Luồng xử lý chuẩn của một HTTP CRUD Request

![Hình 4.1: UML Sequence Diagram luồng xử lý chuẩn của một HTTP CRUD Request](images/fig-r2-3-crud-request-sequence.png)

*Hình 4.1: UML Sequence Diagram — Luồng xử lý chuẩn của một HTTP CRUD Request.*

Trình tự xử lý một yêu cầu CRUD chuẩn (Hình 4.1) diễn ra theo 5 bước:
1. **Tiếp nhận & Xác thực:** Client hoặc Swagger UI gửi HTTP Request kèm JWT Bearer token (đối với route bảo vệ) và payload JSON. Tầng Middleware kiểm tra tính hợp lệ của token và quyền RBAC; nếu không đạt sẽ trả ngay `401 UNAUTHORIZED` hoặc `403 FORBIDDEN`.
2. **Kiểm tra dữ liệu đầu vào:** Middleware/Validator (Zod, Gin binding, Spring Bean Validation, Pydantic) kiểm tra `params`, `query` và `body`, trả về `400` hoặc `422 VALIDATION_ERROR` kèm danh sách chi tiết trường lỗi nếu sai định dạng.
3. **Điều phối tầng ứng dụng:** Controller chuyển DTO đã chuẩn hóa xuống tầng Service để thực thi logic nghiệp vụ (kiểm tra điều kiện, tính toán, đọc/ghi cache).
4. **Truy xuất dữ liệu:** Repository thực thi câu lệnh SQL (PostgreSQL) hoặc Document Query (MongoDB). Nếu bản ghi không tồn tại hoặc vi phạm ràng buộc duy nhất/nghiệp vụ, hệ thống ánh xạ ra `404 RESOURCE_NOT_FOUND`, `409 CONFLICT` hoặc `422`.
5. **Đóng gói phản hồi:** Khi xử lý thành công, Controller trả dữ liệu về client theo Standard Response Envelope với mã trạng thái `200`, `201`, `202` hoặc `204`.

## 4.2 Kỹ thuật triển khai và logic nghiệp vụ tiêu biểu trong mã nguồn

### 4.2.1 Validate đầu vào đa nguồn bằng Zod (`Identity & Notification`)
Tại `src/backend/identity-notification-service/src/middlewares/validate.middleware.js`, middleware `validate(schemaOrOptions)` kiểm tra lần lượt `params`, `query`, `body` trước khi vào controller. Nếu bất kỳ trường nào sai kiểu/định dạng, hệ thống trả về ngay mã `400 VALIDATION_ERROR` kèm danh sách `field` và `issue`:

```javascript
const result = schema.safeParse(req[src]);
if (!result.success) {
  const details = issues.map((err) => ({
    field: err.path.join('.') || String(err.path[0]) || src,
    issue: err.message
  }));
  return ApiResponse.error(res, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: `Invalid request ${src}`,
    details
  });
}
```

### 4.2.2 Chiến lược Cache-Aside cho tìm kiếm chuyến bay (`Flight Catalog`)
Trong `src/backend/flight-catalog/internal/service/flight/service.go` (`func (s *Service) Search`), dữ liệu tìm kiếm được kiểm tra tính hợp lệ (`departureDate` dạng `YYYY-MM-DD`, `cabinClass` thuộc `ECONOMY`/`BUSINESS`, `passengers >= 1`, `pageSize` giới hạn tối đa `100`), sau đó áp dụng mô hình **Cache-Aside** trên Redis với **TTL = 90 giây**:
- Khóa cache được tạo theo bộ `(departureAirport, arrivalAirport, departureDate)` kết hợp tham số `sort`.
- Nếu Cache Hit: trả về ngay danh sách ứng viên từ Redis; nếu Cache Miss: gọi `s.flightRepo.SearchAll(...)` truy vấn `flight_db` qua index `idx_flights_search` rồi nạp ngược vào Redis.
- Khi Admin thực hiện `Create`, `Update`, `UpdateStatus` hoặc `Delete` chuyến bay, service thực hiện xóa cache liên quan để tránh dữ liệu cũ.

### 4.2.3 Kiểm tra Idempotency-Key ở tầng Middleware (`Payment`)
Tại `src/backend/payment/app/Http/Middleware/EnsureIdempotency.php`, mọi thao tác tạo thanh toán bắt buộc có header `Idempotency-Key` với độ dài từ `16` đến `100` ký tự:

```php
if (!$idempotencyKey) {
    return response()->json([
        'success' => false,
        'message' => 'Missing Idempotency-Key header',
        'error' => ['code' => 'VALIDATION_ERROR', 'details' => [...]],
    ], 400);
}
$keyLength = strlen($idempotencyKey);
if ($keyLength < 16 || $keyLength > 100) { /* Trả 400 VALIDATION_ERROR */ }
```

Kết hợp cùng cột `idempotency_key` có chỉ mục `uq_payments_idempotency_active` trong bảng `payments`, hệ thống trả về `409 IDEMPOTENCY_CONFLICT` nếu client tái sử dụng khóa cho nội dung giao dịch khác.

### 4.2.4 Kiểm tra điều kiện và tính giảm giá Voucher (`Loyalty & Voucher`)
Trong `src/backend/loyalty-voucher/app/services/voucher_service.py` (`validate_voucher` và `calculate_discount`), service thực hiện tuần tự 4 bước kiểm tra trước khi tính tiền bằng kiểu `Decimal` (tránh sai số dấu phẩy động của `float`):
1. Kiểm tra `orderAmount > 0`.
2. Tìm `VoucherMember` theo `(code, current_user_id)`; không có → `404`.
3. Kiểm tra `status == AVAILABLE` và `expires_at > now(UTC)` và `owner_user_id == current_user_id`; vi phạm → `422`.
4. Tính `discount_amount` theo `PERCENT` hoặc `FIXED` (giới hạn phần trăm $\le 100\%$ ở tầng schema lẫn DB `CHECK`), trả về `final_estimated_amount`.

---

## 4.3 Danh sách chi tiết từng API, Trạng thái Thành công & Các lỗi thường gặp

### 4.3.1 Bảng mã trạng thái HTTP đầy đủ (Thành công & Lỗi — `shared/docs/APIs.md`)

| Nhóm | HTTP Status | Code / Ý nghĩa |
| :---: | :---: | :--- |
| **Thành công** | `200 OK` | Truy vấn danh sách/chi tiết, cập nhật (`PATCH`/`PUT`), hủy, hoặc đăng nhập thành công (`success: true`) |
| **Thành công** | `201 Created` | Tạo mới tài nguyên thành công (`POST /register`, `/airports`, `/bookings`, `/payments`, `/vouchers`, `/tier-rules`) |
| **Thành công** | `202 Accepted` | Tiếp nhận tác vụ xử lý bất đồng bộ (`POST /vouchers/bulk`, `POST /reports/snapshots/rebuild`) |
| **Thành công** | `204 No Content` | Xóa tài nguyên thành công không trả body (`DELETE /vouchers/{id}`, `DELETE /tier-rules/{id}`) |
| **Lỗi** | `400` | `VALIDATION_ERROR` — Thiếu field bắt buộc, sai định dạng UUID/email/ngày, sai kiểu dữ liệu |
| **Lỗi** | `401` | `AUTHENTICATION_REQUIRED`, `TOKEN_EXPIRED`, `TOKEN_INVALID` — Thiếu Bearer token, token sai hoặc hết hạn |
| **Lỗi** | `403` | `FORBIDDEN`, `ROLE_REQUIRED` — Không đủ quyền (ví dụ Passenger gọi route Admin hoặc xem tài nguyên người khác) |
| **Lỗi** | `404` | `RESOURCE_NOT_FOUND` — Không tìm thấy tài nguyên hoặc ID tương ứng |
| **Lỗi** | `405` | `METHOD_NOT_ALLOWED` — Gọi sai HTTP Method |
| **Lỗi** | `409` | `RESOURCE_CONFLICT`, `SEAT_ALREADY_LOCKED`, `IDEMPOTENCY_CONFLICT` — Trùng khóa duy nhất, ghế đã giữ, xung đột idempotency |
| **Lỗi** | `422` | `BUSINESS_RULE_VIOLATION` — Dữ liệu đúng cú pháp nhưng vi phạm quy tắc nghiệp vụ |
| **Lỗi** | `500` | `INTERNAL_ERROR` — Lỗi không dự kiến |

*Bảng 4.1: Bảng mã trạng thái HTTP đầy đủ (Thành công & Lỗi).*

### 4.3.2 Identity & Notification Service (`:8085`)
Mã nguồn: `src/backend/identity-notification-service/src/routes/` (`auth.routes.js`, `user.routes.js`, `notification.routes.js`).

| Method | Endpoint | Quyền | Chức năng & Bảng tác động | Thành công (Success) | Lỗi thường gặp (Errors) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Tạo tài khoản `PASSENGER` vào `users` | `201 Created` (`userId`, `email`, `status`) | `400 VALIDATION_ERROR` (sai email/mật khẩu yếu); `409 RESOURCE_CONFLICT` (`Email already registered`) |
| `POST` | `/api/v1/auth/login` | Public | Đối chiếu `users`, cấp JWT Access/Refresh | `200 OK` (`accessToken`, `refreshToken`, `user`) | `400 VALIDATION_ERROR`; `401` (sai thông tin); `403 FORBIDDEN` (chưa xác thực email) |
| `POST` | `/api/v1/auth/refresh` | Public | Cấp lại `accessToken` từ `refreshToken` | `200 OK` (`accessToken`, `refreshToken`) | `400 VALIDATION_ERROR`; `401 TOKEN_EXPIRED` / `TOKEN_INVALID` |
| `POST` | `/api/v1/auth/logout` | Auth | Đăng xuất, thu hồi phiên làm việc | `200 OK` (thu hồi token thành công) | `401` (thiếu/sai token) |
| `GET` / `POST` | `/api/v1/auth/google` | Public | Đăng nhập bằng Google OAuth | `200 OK` (`accessToken`, `refreshToken`) | `400 VALIDATION_ERROR`; `401` (token Google không hợp lệ) |
| `GET` | `/api/v1/users/me` | Auth | Đọc hồ sơ cá nhân từ `users` | `200 OK` (object hồ sơ user) | `401`; `404 RESOURCE_NOT_FOUND` |
| `PATCH` | `/api/v1/users/me` | Auth | Cập nhật thông tin cá nhân trên `users` | `200 OK` (hồ sơ sau cập nhật) | `400 VALIDATION_ERROR`; `401` |
| `POST` | `/api/v1/users/me/change-password` | Auth | Đổi `password_hash` trên `users` | `200 OK` (đổi mật khẩu thành công) | `400 VALIDATION_ERROR`; `401` (sai mật khẩu cũ) |
| `POST` | `/api/v1/users/me/change-email`, `/verify-email-change` | Auth | Yêu cầu & xác nhận đổi email trên `users` | `200 OK` (cập nhật email thành công) | `400 VALIDATION_ERROR`; `401`; `409 RESOURCE_CONFLICT` (email mới đã tồn tại) |
| `GET` | `/api/v1/users` | Admin | Liệt kê danh sách người dùng (`users`) | `200 OK` (danh sách + phân trang) | `400 VALIDATION_ERROR` (sai query phân trang); `401`; `403 FORBIDDEN` |
| `GET` / `PATCH` / `DELETE` | `/api/v1/users/:userId` | Admin | Xem, sửa, xóa mềm (`deleted_at`) trên `users` | `200 OK` (xem/sửa/xóa thành công) | `400 VALIDATION_ERROR` (UUID sai); `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND` |
| `GET` | `/api/v1/notifications` | Auth | Đọc lịch sử thông báo (`notification_logs`) | `200 OK` (danh sách thông báo) | `400 VALIDATION_ERROR`; `401` |
| `GET` | `/api/v1/notifications/:notificationId` | Auth | Xem chi tiết 1 thông báo | `200 OK` (chi tiết thông báo) | `401`; `403 FORBIDDEN` (không phải chủ sở hữu); `404 RESOURCE_NOT_FOUND` |
| `GET` / `POST` | `/api/v1/notifications/campaigns`, `/:id/send` | Admin | Đọc, tạo & gửi chiến dịch (`notification_campaigns`) | `200 OK` (GET) / `201 Created` (POST) / `202 Accepted` (`send`) | `400 VALIDATION_ERROR`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND` |

*Bảng 4.2: Danh sách API và mã lỗi của Identity & Notification Service (`:8085`).*

### 4.3.3 Flight Catalog Service (`:8081`)
Mã nguồn: `src/backend/flight-catalog/internal/router/router.go`.

| Method | Endpoint | Quyền | Chức năng & Bảng tác động | Thành công (Success) | Lỗi thường gặp (Errors) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/airports` | Public | Liệt kê danh sách sân bay (`airports`) | `200 OK` (danh sách sân bay) | `400 VALIDATION_ERROR` |
| `POST` / `GET /:id` / `PATCH /:id` / `PATCH /:id/status` / `DELETE /:id` | `/api/v1/airports...` | Admin | CRUD đầy đủ bảng `airports` | `201 Created` (POST) / `200 OK` (GET, PATCH, DELETE) | `400 VALIDATION_ERROR` (sai UUID / mã IATA-ICAO); `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `409 RESOURCE_CONFLICT` (trùng IATA/ICAO) |
| `GET` / `POST` / `GET /:id` / `PATCH /:id` / `PATCH /:id/status` / `DELETE /:id` | `/api/v1/airlines...` | Admin | CRUD đầy đủ bảng `airlines` | `201 Created` (POST) / `200 OK` (GET, PATCH, DELETE) | `400 VALIDATION_ERROR`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `409 RESOURCE_CONFLICT` (trùng mã hãng) |
| `GET` / `POST` / `GET /:id` / `PATCH /:id` / `PATCH /:id/status` / `DELETE /:id` | `/api/v1/planes...` | Admin | CRUD đầy đủ bảng `planes` | `201 Created` (POST) / `200 OK` (GET, PATCH, DELETE) | `400 VALIDATION_ERROR` (`max_seats <= 0`, JSON sai); `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `409 RESOURCE_CONFLICT` (trùng `registration_code`) |
| `GET` | `/api/v1/flights/search` | Public | Tìm chuyến bay (`flights`, tham số `departureAirport`, `arrivalAirport`, `departureDate`) | `200 OK` (danh sách chuyến bay + pagination) | `400 VALIDATION_ERROR` (sai ngày `YYYY-MM-DD`, sai `cabinClass`, thiếu tham số) |
| `GET` | `/api/v1/flights/:id` | Public | Xem chi tiết chuyến bay (`flights`) | `200 OK` (chi tiết chuyến bay) | `400 VALIDATION_ERROR`; `404 RESOURCE_NOT_FOUND` |
| `GET` | `/api/v1/flights/:id/availability` | Public | Kiểm tra số ghế trống theo hạng vé | `200 OK` (số ghế còn theo `ECONOMY`/`BUSINESS`) | `400 VALIDATION_ERROR`; `404 RESOURCE_NOT_FOUND` |
| `GET` / `POST` / `PATCH /:id` / `PUT /:id` / `PATCH /:id/status` / `DELETE /:id` | `/api/v1/flights...` | Admin | CRUD lịch bay & đổi trạng thái (`flights`) | `201 Created` (POST) / `200 OK` (GET, PATCH, PUT, DELETE) | `400 VALIDATION_ERROR` (vi phạm `arrival_time > departure_time`, giá âm); `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `409 RESOURCE_CONFLICT` |

*Bảng 4.3: Danh sách API và mã lỗi của Flight Catalog Service (`:8081`).*

### 4.3.4 Booking & Seat Service (`:8082`)
Mã nguồn: `src/backend/booking-seat/src/main/java/com/aerosoa/booking/controller/`.

| Method | Endpoint | Quyền | Chức năng & Bảng tác động | Thành công (Success) | Lỗi thường gặp (Errors) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/flights/{flightId}/seats` | Public/Auth | Đọc sơ đồ & trạng thái ghế (`seats`) | `200 OK` (danh sách ghế + trạng thái) | `400 VALIDATION_ERROR`; `404 RESOURCE_NOT_FOUND` |
| `POST` | `/api/v1/seats/locks` | Passenger | Khóa tạm ghế (`seats.status = LOCKED`) | `201 Created` / `200 OK` (`lockId`, `lockedUntil`) | `400 VALIDATION_ERROR`; `401`; `403 FORBIDDEN` (`Passenger role required`); `409 SEAT_ALREADY_LOCKED` |
| `DELETE` | `/api/v1/seats/locks/{lockId}` | Auth | Giải phóng khóa ghế về `AVAILABLE` | `200 OK` / `204 No Content` | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND` |
| `POST` | `/api/v1/bookings` | Auth | Tạo đơn `PENDING_PAYMENT` (`bookings`, `tickets`) | `201 Created` (`bookingId`, `status`, `expiresAt`) | `400 VALIDATION_ERROR`; `401`; `409 SEAT_ALREADY_LOCKED` / `RESOURCE_CONFLICT` |
| `GET` | `/api/v1/bookings` | Auth | Danh sách đơn đặt vé (`bookings`) | `200 OK` (danh sách đơn + phân trang) | `400 VALIDATION_ERROR`; `401` |
| `GET` | `/api/v1/bookings/{bookingId}` & `/status`, `/payment` | Auth | Xem chi tiết, trạng thái đơn & thông tin thanh toán (`bookings`) | `200 OK` (chi tiết đơn / trạng thái / payment) | `401`; `403 FORBIDDEN` (đơn của người khác); `404 RESOURCE_NOT_FOUND` |
| `POST` | `/api/v1/bookings/{bookingId}/cancel` | Auth | Hủy đơn & chuyển vé sang `VOIDED` | `200 OK` (`status: CANCELLED`) | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `409` / `422` (trạng thái không thể hủy) |
| `GET` | `/api/v1/tickets`, `/{ticketId}`, `/pnr/{pnrCode}` | Auth | Tra cứu vé điện tử (`tickets`) | `200 OK` (thông tin vé + mã PNR) | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND` (`Ticket not found`) |

*Bảng 4.4: Danh sách API và mã lỗi của Booking & Seat Service (`:8082`).*

### 4.3.5 Payment Service (`:8083`)
Mã nguồn: `src/backend/payment/routes/api.php`.

| Method | Endpoint | Quyền | Chức năng & Bảng tác động | Thành công (Success) | Lỗi thường gặp (Errors) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/payments` *(và `/create-url`)* | Auth | Tạo giao dịch vào `payments` & `payment_transactions` | `201 Created` (`paymentId`, `paymentUrl`, `status: PROCESSING`) | `400 VALIDATION_ERROR` (thiếu/sai `Idempotency-Key`); `401 TOKEN_INVALID`; `409 IDEMPOTENCY_CONFLICT` |
| `GET` | `/api/v1/payments/{paymentId}` | Auth | Xem chi tiết giao dịch (`payments`) | `200 OK` (chi tiết giao dịch) | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND` |
| `GET` | `/api/v1/bookings/{bookingId}/payment` | Auth | Tra cứu thanh toán theo `bookingId` | `200 OK` (giao dịch gắn với booking) | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND` |
| `POST` | `/api/v1/payments/{paymentId}/cancel` | Auth | Hủy giao dịch đang `PROCESSING` | `200 OK` (`status: CANCELLED`) | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `409` / `422` |
| `POST` | `/api/v1/payments/{paymentId}/refund` | Auth/Admin | Tạo bản ghi `refunds`, hoàn tiền giao dịch | `200 OK` / `201 Created` (thông tin hoàn tiền) | `401`; `403 FORBIDDEN`; `404 RESOURCE_NOT_FOUND`; `422 BUSINESS_RULE_VIOLATION` |
| `GET` | `/api/v1/admin/payments/summary` | Admin | Thống kê tổng hợp giao dịch (`payments`) | `200 OK` (số liệu tổng hợp doanh thu/trạng thái) | `401`; `403 FORBIDDEN` |
| `POST` | `/api/v1/payments/mock-simulate` | Test | Mô phỏng kết quả thanh toán (môi trường test/sandbox) | `200 OK` (cập nhật trạng thái mô phỏng) | `400 VALIDATION_ERROR`; `404 RESOURCE_NOT_FOUND` |
| `POST` | `/api/v1/admin/payments/reconcile` | Admin | Đối soát trạng thái giao dịch (`payments`) | `200 OK` (kết quả đối soát) | `401`; `403 FORBIDDEN` |

*Bảng 4.5: Danh sách API và mã lỗi của Payment Service (`:8083`).*

### 4.3.6 Loyalty & Voucher Service (`:8084`)
Mã nguồn: `src/backend/loyalty-voucher/app/api/v1/` (`vouchers.py`, `loyalty.py`, `tier_rules.py`).

| Method | Endpoint | Quyền | Chức năng & Bảng tác động | Thành công (Success) | Lỗi thường gặp (Errors) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/vouchers`, `/me`, `/{voucher_id}` | Auth/Admin | Đọc `vouchers` & `vouchers_members` | `200 OK` (danh sách / chi tiết voucher) | `401`; `403 FORBIDDEN`; `404` |
| `POST` | `/api/v1/vouchers`, `/bulk` | Admin | Tạo voucher đơn lẻ / hàng loạt (`vouchers`) | `201 Created` (đơn lẻ) / `202 Accepted` (`/bulk`) | `400/422` (phần trăm `> 100` hoặc giá trị `<= 0`); `403 FORBIDDEN`; `409` (trùng `code`) |
| `PATCH` / `DELETE` | `/api/v1/vouchers/{id}/status`, `DELETE /{id}` | Admin | Đổi trạng thái / xóa mềm voucher | `200 OK` (PATCH) / `204 No Content` (DELETE) | `403 FORBIDDEN`; `404` |
| `POST` | `/api/v1/vouchers/validate`, `/apply`, `/{id}/redeem`, `/{id}/assign`, `/{id}/restore` | Auth/Admin | Kiểm tra, áp dụng, đổi điểm, gán/hoàn voucher (`vouchers_members`) | `200 OK` (`validate`, `apply`, `restore`) / `201 Created` (`redeem`, `assign`) | `400` (`orderAmount <= 0`); `403 FORBIDDEN`; `404`; `422` (hết hạn/đã dùng/không đủ điểm) |
| `GET` / `POST` | `/api/v1/loyalty/me`, `/me/history`, `/users/{id}`, `/users/{id}/adjustments` | Auth/Admin | Đọc/điều chỉnh điểm (`loyalty_members`, `loyalty_transaction_history`) | `200 OK` (GET) / `201 Created` (`adjustments`) | `400/422` (điểm sau điều chỉnh `< 0`); `403 FORBIDDEN`; `404` |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/v1/tier-rules...` | Auth/Admin | CRUD quy tắc thăng hạng (`tier_rules`) | `200 OK` (GET/PATCH) / `201 Created` (POST) / `204 No Content` (DELETE) | `403 FORBIDDEN`; `404`; `409` (trùng `tier`) |

*Bảng 4.6: Danh sách API và mã lỗi của Loyalty & Voucher Service (`:8084`).*

### 4.3.7 Analytics & Reporting Service (`:8086`)
Mã nguồn: `src/backend/analytics-reporting/app/api/v1/reports.py`.

| Method | Endpoint | Quyền | Chức năng & Collection tác động | Thành công (Success) | Lỗi thường gặp (Errors) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/reports/dashboard` | Admin | Đọc chỉ số tổng quan (bắt buộc query `preset`=`TODAY`/`YESTERDAY`/`LAST_WEEK` hoặc `from`+`to`) | `200 OK` (chỉ số dashboard) | `400 VALIDATION_ERROR` (thiếu `preset` hoặc `from`/`to`); `401`; `403 FORBIDDEN` |
| `GET` | `/api/v1/reports/revenue` | Admin | Thống kê doanh thu theo ngày (`daily_revenue`) | `200 OK` (chuỗi doanh thu theo ngày) | `400/422` (sai định dạng ngày / `fromDate > toDate`); `401`; `403 FORBIDDEN` |
| `GET` | `/api/v1/reports/load-factor` | Admin | Tỷ lệ lấp đầy ghế (`flight_occupancy`) | `200 OK` (tỷ lệ lấp đầy theo chuyến) | `400/422`; `401`; `403 FORBIDDEN` |
| `GET` / `POST` | `/api/v1/reports/snapshots`, `/rebuild` | Admin | Đọc và tái tạo bản tổng hợp (`report_snapshots`) | `200 OK` (GET) / `202 Accepted` (`/rebuild`) | `400/422`; `401`; `403 FORBIDDEN` |

*Bảng 4.7: Danh sách API và mã lỗi của Analytics & Reporting Service (`:8086`).*

---

# CHƯƠNG 5 — XỬ LÝ NGOẠI LỆ, BẢO MẬT VÀ KIỂM THỬ

## 5.1 Xử lý ngoại lệ tập trung (Global Exception Handling)

Để tránh rò rỉ *stack trace* hoặc lỗi SQL thô ra client, mỗi service cài đặt bộ bắt ngoại lệ tập trung ở tầng trình bày:
- **Booking & Seat (`ApiExceptionHandler.java`):** Dùng `@RestControllerAdvice` và `ResponseBodyAdvice` để bắt `MethodArgumentNotValidException`, `ConstraintViolationException`, `HttpRequestMethodNotSupportedException`, `ResponseStatusException` và `Exception.class`, ánh xạ lần lượt sang `400 VALIDATION_ERROR`, `404 RESOURCE_NOT_FOUND`, `405 METHOD_NOT_ALLOWED`, `500 INTERNAL_ERROR`.
- **Identity & Notification (`validate.middleware.js`, `error.middleware.js`):** Dùng lớp `AppError(message, statusCode, code, details)` kết hợp `ApiResponse.error(...)`.
- **Flight Catalog (`error_handler.go`):** Dùng hàm `response.Fail(c, status, message, code, details)` và `r.NoMethod(...)` của Gin.
- **Payment & FastAPI Services:** Laravel Exception Handler (`PaymentController`, `EnsureIdempotency`, `VerifyJwtToken`) và FastAPI `HTTPException` / Pydantic `RequestValidationError` đều chuẩn hóa về cấu trúc JSON envelope chung.

## 5.2 Cơ chế bảo mật tại tầng API và Cơ sở dữ liệu

1. **Xác thực JWT và Phân quyền RBAC:** Các route nhạy cảm đều đi qua middleware kiểm tra chữ ký JWT và vai trò (`requireAdmin`, `middleware.RequireRole("ADMIN")`, `VerifyJwtToken`), không tin tưởng `userId` hoặc `role` do client tự truyền trong JSON body.
2. **Kiểm tra quyền sở hữu (Ownership Check):** Với tài nguyên cá nhân (`/bookings/{id}`, `/notifications/{id}`, `/vouchers/{id}`, `/payments/{id}`), tầng Service đối chiếu `owner_user_id` / `user_id` với `current_user_id` từ JWT, trả về `403 FORBIDDEN` nếu truy cập chéo tài khoản.
3. **An toàn truy vấn & Dữ liệu nhạy cảm:** Sử dụng ORM/Prepared Statement (Prisma/pg, GORM/sqlx, Spring Data JPA, Eloquent, SQLAlchemy) chống SQL Injection; mật khẩu lưu dạng băm (`password_hash`) và giấy tờ tùy thân lưu dạng mã hóa (`identity_document_encrypted`), không trả các trường này trong DTO phản hồi.

## 5.3 Kiểm thử bằng Swagger UI và Bộ test tự động hiện có

1. **Kiểm thử tương tác bằng Swagger UI:**
   - Truy cập trực tiếp `http://localhost:8084/docs` (Loyalty & Voucher), `http://localhost:8086/docs` (Analytics & Reporting), hoặc nạp các file `shared/contracts/*.yaml` vào Swagger UI / Swagger Editor.
   - Thực hiện đăng nhập (`POST /api/v1/auth/login`), gắn token qua nút **Authorize**, sau đó kiểm chứng lần lượt Happy Case (`200`/`201`/`202`/`204`) và Error Case (`400`, `401`, `403`, `404`, `409`, `422`).
   - Giao diện Swagger UI thực tế khi truy cập `/docs/` được minh họa tại Hình 5.1.
2. **Bộ kiểm thử tự động hiện có trong `src/backend/*/tests`:**

| Service | Framework | Các file test CRUD / API / DB tiêu biểu trong mã nguồn |
| :--- | :--- | :--- |
| **Identity & Notification** | Jest / Node Test | `auth.test.js`, `user.test.js`, `notification.test.js`, `phase1-security.test.js`, `phase2-persistence-lifecycle.test.js` |
| **Flight Catalog** | Go `testing` | `internal/service/flight/service_test.go`, `internal/model/money_test.go` |
| **Booking & Seat** | JUnit 5 / Spring Test | `SeatServiceTest.java`, `BookingServiceCreationTest.java`, `BookingListControllerTest.java`, `TicketServiceTest.java` |
| **Payment** | PHPUnit | `tests/Feature/PaymentApiTest.php`, `tests/Unit/Sprint7SecurityAndOptimizationTest.php` |
| **Loyalty & Voucher** | Pytest | `tests/test_vouchers.py`, `tests/test_tier_rules.py`, `tests/test_loyalty_service.py`, `tests/test_concurrency_real.py` |
| **Analytics & Reporting** | Pytest | `tests/test_reports.py`, `tests/test_reports_unit.py`, `tests/test_health.py` |

*Bảng 5.1: Tổng hợp các tệp kiểm thử tự động trong `src/backend/*/tests`.*

## 5.4 Kết quả kiểm thử thực tế trên hệ thống đang chạy (Live Verification)

Trong quá trình kiểm thử trực tiếp trên các container Docker đang hoạt động (`identity_db`, `flight_db`, `booking_db`, `payment_db`, `loyalty_db` và `reporting_mongo` đều ở trạng thái `healthy`):

1. **Xác minh dữ liệu thực tế trong PostgreSQL:**
   - `identity_db`: có tài khoản seed chuẩn (`admin@aero.test` quyền `ADMIN`, `passenger1@aero.test` quyền `PASSENGER`...).
   - `flight_db`: `21` sân bay, `8` hãng bay, `42` tàu bay, `4.840` chuyến bay.
   - `booking_db`: `1.004.266` ghế, `99` đơn đặt vé, `114` vé.
   - `payment_db`: `39` giao dịch thanh toán.
   - `loyalty_db`: `42` thành viên, `3` quy tắc hạng, `26` voucher hệ thống, `63` voucher thành viên.
2. **Xác minh API CRUD & Mã lỗi thực tế:**
   - **Identity:** `POST /api/v1/auth/login` (`200 OK`), `GET /api/v1/users/me` (`200 OK`), thiếu token trả `401`, Passenger gọi `GET /api/v1/users` bị chặn `403 FORBIDDEN`.
   - **Flight Catalog:** `GET /api/v1/flights/search?departureAirport=SGN&arrivalAirport=HAN&departureDate=2026-12-12` trả `200 OK`; thiếu tham số bắt buộc trả `400 VALIDATION_ERROR`; luồng CRUD sân bay (`POST /api/v1/airports` `201` → `GET` `200` → `DELETE` `200`) hoạt động đúng.
   - **Booking, Payment, Loyalty, Analytics:** `GET /api/v1/flights/{id}/seats` (`200 OK`, `274` ghế), `GET /api/v1/bookings` (`200 OK`), `GET /api/v1/admin/payments/summary` (`200 OK`), `POST /api/v1/payments` thiếu `Idempotency-Key` trả `400 VALIDATION_ERROR`, `GET /api/v1/loyalty/me` (`200 OK`, `SILVER`, `500` điểm), `GET /api/v1/vouchers/me` (`200 OK`), `GET /api/v1/reports/dashboard?preset=LAST_WEEK` (`200 OK`).
3. **Ảnh chụp giao diện Swagger UI thực tế đang chạy tại `/docs/`:**

![Hình 5.1: Giao diện Swagger UI thực tế của hệ thống](images/fig-live-swagger-ui.png)

*Hình 5.1: Giao diện Swagger UI (`/docs/`) tổng hợp đặc tả OpenAPI thực tế.*

![Hình 5.2: Kết quả kiểm thử API thành công 200 OK](images/fig-live-api-success.png)

*Hình 5.2: Kết quả kiểm thử API thành công (`200 OK` — Auth Login & Flight Search).*

![Hình 5.3: Kết quả kiểm thử xử lý lỗi chuẩn JSON 400, 401, 403](images/fig-live-api-errors.png)

*Hình 5.3: Kết quả kiểm thử xử lý lỗi chuẩn JSON (`400 VALIDATION_ERROR`, `401`, `403`).*

![Hình 5.4: Kết quả truy vấn kiểm chứng dữ liệu trên 5 PostgreSQL Database](images/fig-live-database-counts.png)

*Hình 5.4: Kết quả truy vấn kiểm chứng dữ liệu trên 5 PostgreSQL Database.*

---

# CHƯƠNG 6 — ĐÁNH GIÁ KẾT QUẢ, HẠN CHẾ VÀ HƯỚNG PHÁT TRIỂN

## 6.1 Ưu điểm đạt được

- **Tách bạch rõ ràng trách nhiệm và dữ liệu:** Kiến trúc phân tầng nội bộ kết hợp Database-per-Service giúp mỗi nhóm/thành viên có thể phát triển, kiểm thử và bảo trì độc lập dịch vụ của mình mà không xung đột schema.
- **Tính nhất quán cao dù đa ngôn ngữ:** Nhờ hợp đồng OpenAPI (`shared/contracts/*.yaml`) và chuẩn Response Envelope/Error Code thống nhất, trải nghiệm gọi API trên Swagger UI và xử lý lỗi ở phía client được đồng bộ giữa 5 ngôn ngữ lập trình.
- **Bảo toàn dữ liệu và xử lý tốt các tình huống biên CRUD:** Áp dụng đồng bộ Soft Delete + Partial Unique Index, Redis Cache-Aside (`90s`), Optimistic Locking (`version`) và `Idempotency-Key`.

## 6.2 Hạn chế hiện tại quan sát từ mã nguồn

1. **Chi phí duy trì sự đồng nhất giữa nhiều ngôn ngữ:** Việc sử dụng 5 framework khác nhau (Express, Gin, Spring Boot, Laravel, FastAPI) khiến các logic hạ tầng như validate UUID, phân tích JWT hay định dạng JSON Error Envelope phải viết lặp lại ở từng service.
2. **Swagger UI phân tán theo từng hợp đồng:** Chỉ hai service Python FastAPI tự động phát sinh giao diện `/docs` trực tiếp tại cổng riêng (`8084`, `8086`), trong khi 4 service còn lại dựa vào file YAML tĩnh trong `shared/contracts/` cần công cụ Swagger UI ngoài hoặc điểm phục vụ tập trung để hiển thị trực quan.
3. **Giới hạn của CRUD đơn lẻ:** Trong phạm vi chỉ xét CRUD độc lập của từng service, một số thao tác liên hoàn (như đặt chỗ → giữ ghế → trừ voucher → thanh toán → xuất vé) mới dừng ở việc tạo bản ghi trạng thái khởi tạo (`PENDING_PAYMENT` / `PROCESSING`), chưa hoàn tất vòng đời khép kín nếu chưa kích hoạt tầng điều phối liên dịch vụ.

## 6.3 Hướng phát triển tiếp theo

Từ nền tảng RESTful API, CRUD, hợp đồng OpenAPI và Database-per-Service đã xây dựng ở giai đoạn giữa kỳ, hệ thống tiếp tục mở rộng theo các hướng sau (chi tiết kiến trúc, mã nguồn triển khai và kết quả đánh giá toàn diện được trình bày đầy đủ trong **Báo cáo Cuối kỳ** của đồ án):

- Hoàn thiện **API Gateway tập trung (Nginx)** làm điểm vào duy nhất, phục vụ giao diện Swagger UI hợp nhất (`/docs/`) cho toàn bộ 6 hợp đồng YAML và xác thực token tại biên.
- Tích hợp giao tiếp liên dịch vụ qua **gRPC** (truy vấn đồng bộ giá/tính khả dụng chuyến bay) và **RabbitMQ Saga Orchestration + CQRS** (điều phối giao dịch đặt vé – thanh toán – hoàn tiền – tích điểm và đồng bộ dữ liệu sang `reporting_mongo`).
- Mở rộng bộ kiểm thử tích hợp đầu cuối (E2E) trên Docker, kiểm thử *Contract Compliance* và hệ thống giám sát vận hành (Prometheus, Grafana, Alertmanager).

---

# TÀI LIỆU THAM KHẢO

[1] S. Newman, *Building Microservices: Designing Fine-Grained Systems*, 2nd ed. Sebastopol, CA, USA: O'Reilly Media, 2021.

[2] J. Lewis and M. Fowler, "Microservices: a definition of this new architectural term," *martinfowler.com*, Mar. 25, 2014. [Online]. Available: https://martinfowler.com/articles/microservices.html

[3] E. Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software*. Boston, MA, USA: Addison-Wesley Professional, 2003.

[4] C. Richardson, *Microservices Patterns: With Examples in Java*. Shelter Island, NY, USA: Manning Publications, 2018.

[5] M. Jones, J. Bradley, and N. Sakimura, "JSON Web Token (JWT)," Internet Engineering Task Force (IETF), RFC 7519, May 2015. [Online]. Available: https://datatracker.ietf.org/doc/html/rfc7519

[6] Redis Ltd., "Distributed Locks with Redis (Redlock) and Lua Scripting," *Redis Documentation*, 2026. [Online]. Available: https://redis.io/docs/latest/develop/use/patterns/distributed-locks/

[7] The PostgreSQL Global Development Group, "PostgreSQL 15 Documentation: Concurrency Control and Row-Level Locks," 2026. [Online]. Available: https://www.postgresql.org/docs/15/mvcc.html

[8] MongoDB Inc., "MongoDB 6.0 Manual: Atomicity, Indexes and Read Models," 2026. [Online]. Available: https://www.mongodb.com/docs/v6.0/

[9] OpenAPI Initiative, "OpenAPI Specification v3.0.3," 2020. [Online]. Available: https://spec.openapis.org/oas/v3.0.3
