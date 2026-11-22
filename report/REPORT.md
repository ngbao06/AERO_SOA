---
title: "Báo cáo Đồ án Môn học: Hệ thống Đặt vé Máy bay và Khách hàng Thân thiết (AERO_SOA)"
subtitle: "Kiến trúc Microservices đa ngôn ngữ, Saga Orchestration, Polyglot Persistence và CQRS"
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

**BÁO CÁO CUỐI KỲ**  
**MÔN HỌC: KIẾN TRÚC HƯỚNG DỊCH VỤ**

**ĐỀ TÀI:**  
**HỆ THỐNG ĐẶT VÉ MÁY BAY VÀ KHÁCH HÀNG THÂN THIẾT (AERO_SOA)**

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

**ĐỀ TÀI: HỆ THỐNG ĐẶT VÉ MÁY BAY VÀ KHÁCH HÀNG THÂN THIẾT (AERO_SOA)**

- **Người hướng dẫn:** ThS. Trần Quốc Trường
- **Nhóm sinh viên thực hiện và phân công phụ trách:**
  1. Nguyễn Gia Bảo — MSSV: `52400101` *(Leader, Architect, DevOps, Identity & Notification — Node.js/JS, API Gateway, Frontend)*
  2. Trịnh Tấn Dương — MSSV: `52400111` *(Loyalty & Voucher Service, Analytics & Reporting Service — Python/FastAPI)*
  3. Nguyễn Nhật Duy — MSSV: `52400113` *(Payment Service — PHP/Laravel, MoMo/Stripe)*
  4. Đinh Nhật Minh — MSSV: `52400139` *(Core Backend, Booking & Seat Service — Java/Spring Boot, Saga Orchestrator)*
  5. Trần Ngọc Tấn — MSSV: `52400158` *(Flight Catalog Service — Go/Gin & gRPC)*
- **Mã học phần / Học kỳ / Nhóm lớp:** `504070` — Kiến trúc hướng dịch vụ — Học kỳ 1 (2026) — Nhóm `N01` 
- **Địa điểm và thời gian:** Thành phố Hồ Chí Minh, Năm 2026

\newpage

# TRANG NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN

**Giảng viên hướng dẫn:** ThS. Trần Quốc Trường

- Nhận xét về thái độ thực hiện của nhóm: .............................................................................
- Nhận xét về nội dung và hình thức báo cáo: ........................................................................
- Nhận xét về sản phẩm phần mềm và kết quả thực nghiệm: ..........................................................
- Điểm đánh giá: .................... / 10

*TP. Hồ Chí Minh, ngày ..... tháng ..... năm 2026*  
**Giảng viên hướng dẫn**  
*(Ký và ghi rõ họ tên)*

\newpage

# LỜI CAM ĐOAN

Nhóm tác giả xin cam đoan báo cáo đồ án **"Hệ thống Đặt vé Máy bay và Khách hàng Thân thiết (AERO_SOA)"** là công trình nghiên cứu, thiết kế và triển khai phần mềm của tập thể nhóm dưới sự hướng dẫn của ThS. Trần Quốc Trường tại Khoa Công nghệ Thông tin, Trường Đại học Tôn Đức Thắng.

Mọi phân tích, số liệu kiến trúc, mã nguồn hiện thực và kết quả kiểm thử trình bày trong báo cáo này phản ánh trung thực hệ thống do nhóm xây dựng tại thời điểm nghiệm thu. Các tài liệu tham khảo lý thuyết và công nghệ từ bên ngoài đều được trích dẫn theo chuẩn IEEE.

**Bảng xác nhận mức độ đóng góp của các thành viên trong nhóm:**

| STT | Họ và tên | MSSV | Phân hệ phụ trách chính | Tỷ lệ đóng góp (%) | Chữ ký xác nhận |
| :-: | --- | --- | --- | :-: | :-: |
| 1 | Nguyễn Gia Bảo | `52400101` | Leader, Architect, DevOps, `identity-notification-service` (Node.js/JS), API Gateway, Frontend | `... %` | *(ký tên)* |
| 2 | Trịnh Tấn Dương | `52400111` | `loyalty-voucher-service`, `analytics-reporting-service` (Python/FastAPI) | `... %` | *(ký tên)* |
| 3 | Nguyễn Nhật Duy | `52400113` | `payment-service` (PHP/Laravel, MoMo/Stripe) | `... %` | *(ký tên)* |
| 4 | Đinh Nhật Minh | `52400139` | Core Backend, `booking-seat-service` — Saga Orchestrator (Java/Spring Boot) | `... %` | *(ký tên)* |
| 5 | Trần Ngọc Tấn | `52400158` | `flight-catalog-service` (Go/Gin + gRPC) | `... %` | *(ký tên)* |

*TP. Hồ Chí Minh, ngày ..... tháng ..... năm 2026*  
**Tập thể nhóm thực hiện**  
Nguyễn Gia Bảo — Trịnh Tấn Dương — Nguyễn Nhật Duy — Đinh Nhật Minh — Trần Ngọc Tấn

\newpage

# LỜI CẢM ƠN

Nhóm thực hiện xin gửi lời cảm ơn chân thành đến Ban Giám hiệu Trường Đại học Tôn Đức Thắng cùng quý Thầy Cô Khoa Công nghệ Thông tin đã tạo điều kiện thuận lợi về môi trường học tập, giáo trình, phòng thực hành và tài nguyên học liệu trong suốt thời gian nhóm học tập và thực hiện đồ án môn học Kiến trúc Hướng dịch vụ.

Đặc biệt, nhóm xin bày tỏ lòng biết ơn sâu sắc đến **GIẢNG VIÊN HƯỚNG DẪN ThS. TRẦN QUỐC TRƯỜNG**, người đã trực tiếp truyền đạt các kiến thức nền tảng và chuyên sâu về kiến trúc hướng dịch vụ, mô hình Microservices đa ngôn ngữ, điều phối giao dịch phân tán Saga cũng như bảo mật hệ thống phân tán. Trong quá trình phân tích, thiết kế kiến trúc, chuẩn hóa hợp đồng API và tháo gỡ các vướng mắc khi tích hợp đa dịch vụ trên Docker, những định hướng và góp ý thẳng thắn của Thầy đã giúp nhóm hoàn thiện đề tài AERO_SOA đúng tiến độ và có chiều sâu kỹ thuật hơn.

Bên cạnh đó, nhóm xin cảm ơn gia đình đã luôn quan tâm, động viên tinh thần để các thành viên giữ vững sự tập trung trong giai đoạn thực hiện đồ án. Nhóm cũng trân trọng cảm ơn các bạn sinh viên trong lớp đã nhiệt tình trao đổi chuyên môn, hỗ trợ kiểm thử chéo các luồng nghiệp vụ và đóng góp nhiều ý kiến thiết thực về đồng bộ dữ liệu cũng như trải nghiệm người dùng.

Mặc dù cả nhóm đã nỗ lực hoàn thiện sản phẩm và tài liệu báo cáo trong phạm vi thời gian môn học, sản phẩm khó tránh khỏi những điểm cần tiếp tục hoàn thiện thêm khi hướng đến môi trường vận hành thực tế. Nhóm rất mong nhận được ý kiến nhận xét, đánh giá của quý Thầy Cô để tiếp tục củng cố kiến thức và nâng cao chất lượng các dự án phần mềm tiếp theo.

\newpage

# TÓM TẮT ĐỀ TÀI

Hệ thống đặt vé máy bay trực tuyến có ba yêu cầu kỹ thuật đặc thù: chênh lệch lớn giữa lượng truy vấn tìm kiếm và giao dịch thanh toán, tranh chấp đồng thời trên tài nguyên ghế ngồi dẫn đến nguy cơ bán quá chỗ (*overbooking*), và nhu cầu giữ tính nhất quán dữ liệu xuyên suốt nhiều phân hệ mà không phụ thuộc khóa hai pha (2PC).

Đề tài **AERO_SOA** thiết kế và cài đặt hệ thống đặt vé máy bay kết hợp chăm sóc khách hàng thân thiết theo kiến trúc **Microservices đa ngôn ngữ (Polyglot Microservices)** và **Thiết kế hướng miền (DDD)**. Hệ thống tách thành 6 bounded context, mỗi dịch vụ sở hữu cơ sở dữ liệu riêng theo mô hình **Database-per-Service**: *Flight Catalog Service* (Go/Gin + gRPC), *Booking & Seat Service* (Java 21/Spring Boot 3), *Payment Service* (PHP 8.2/Laravel 12), *Loyalty & Voucher Service* (Python/FastAPI), *Identity & Notification Service* (Node.js/Express + Socket.IO) và *Analytics & Reporting Service* (Python/FastAPI). Hai giao diện React 18/Vite (*Web Client* và *Web Admin*) giao tiếp với backend thông qua *Nginx API Gateway*, áp dụng JWT RS256 qua `HttpOnly` cookies, xác thực CSRF và giới hạn tần suất truy cập.

Về mặt xử lý giao dịch phân tán, *Booking & Seat Service* điều phối chuỗi đặt vé (giữ ghế — áp dụng voucher — khởi tạo thanh toán MoMo v2 Sandbox / Stripe Checkout — xuất vé PNR/QR) và các bước bồi hoàn ngược theo mẫu **Saga Orchestration**. Các sự kiện qua RabbitMQ đi kèm *Transactional Outbox/Inbox*, cơ chế thử lại theo hàm mũ và *Dead Letter Queue* (DLQ). Quy trình giữ ghế sử dụng khóa hai lớp gồm *Redis Distributed Lock* (Lua script TTL 300 giây) và *Optimistic Locking* (`version`, `locked_until`) tại PostgreSQL. Dữ liệu được lưu trữ theo mô hình **Polyglot Persistence** (PostgreSQL cho dữ liệu giao dịch ACID, MongoDB cho trạng thái Saga, nhật ký kiểm toán và read model CQRS, Redis cho khóa phân tán, cache tìm kiếm và khóa idempotency), đồng thời tích hợp giám sát qua Prometheus, Grafana và Alertmanager trên Docker Compose cho cả 7 phân hệ nghiệp vụ.

\newpage

# MỤC LỤC

- [TRANG BÌA](#trang-bìa)
- [TRANG NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN](#trang-nhận-xét-của-giảng-viên-hướng-dẫn)
- [LỜI CAM ĐOAN](#lời-cam-đoan)
- [LỜI CẢM ƠN](#lời-cảm-ơn)
- [TÓM TẮT ĐỀ TÀI](#tóm-tắt-đề-tài)
- [DANH MỤC HÌNH ẢNH](#danh-mục-hình-ảnh)
- [DANH MỤC BẢNG BIỂU](#danh-mục-bảng-biểu)
- [DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ](#danh-mục-từ-viết-tắt-và-thuật-ngữ)
- [CHƯƠNG 1 — TỔNG QUAN ĐỀ TÀI](#chương-1--tổng-quan-đề-tài)
  - [1.1 Bối cảnh và lý do chọn đề tài](#11-bối-cảnh-và-lý-do-chọn-đề-tài)
  - [1.2 Vấn đề cần giải quyết](#12-vấn-đề-cần-giải-quyết)
  - [1.3 Mục tiêu tổng quát và mục tiêu cụ thể](#13-mục-tiêu-tổng-quát-và-mục-tiêu-cụ-thể)
  - [1.4 Đối tượng, phạm vi và giới hạn của hệ thống](#14-đối-tượng-phạm-vi-và-giới-hạn-của-hệ-thống)
  - [1.5 Phương pháp nghiên cứu và thực hiện](#15-phương-pháp-nghiên-cứu-và-thực-hiện)
  - [1.6 Ý nghĩa khoa học, thực tiễn và Sản phẩm của đề tài](#16-ý-nghĩa-khoa-học-thực-tiễn-và-sản-phẩm-của-đề-tài)
  - [1.7 Bố cục báo cáo](#17-bố-cục-báo-cáo)
- [CHƯƠNG 2 — CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ](#chương-2--cơ-sở-lý-thuyết-và-công-nghệ)
  - [2.1 Kiến thức nền tảng về Kiến trúc Hướng dịch vụ và Microservices](#21-kiến-thức-nền-tảng-về-kiến-trúc-hướng-dịch-vụ-và-microservices)
  - [2.2 Cơ chế giao tiếp liên dịch vụ](#22-cơ-chế-giao-tiếp-liên-dịch-vụ)
  - [2.3 Quản lý dữ liệu phân tán và Tính nhất quán](#23-quản-lý-dữ-liệu-phân-tán-và-tính-nhất-quán)
  - [2.4 Bảo mật hệ thống phân tán và Tích hợp thanh toán](#24-bảo-mật-hệ-thống-phân-tán-và-tích-hợp-thanh-toán)
  - [2.5 Khả năng quan sát và Đóng gói triển khai](#25-khả-năng-quan-sát-và-đóng-gói-triển-khai)
  - [2.6 Lựa chọn công nghệ thực tế trong AERO_SOA và đánh giá ưu nhược điểm](#26-lựa-chọn-công-nghệ-thực-tế-trong-aero_soa-và-đánh-giá-ưu-nhược-điểm)
- [CHƯƠNG 3 — PHÂN TÍCH YÊU CẦU HỆ THỐNG](#chương-3--phân-tích-yêu-cầu-hệ-thống)
  - [3.1 Các bên liên quan và Tác nhân hệ thống](#31-các-bên-liên-quan-và-tác-nhân-hệ-thống)
  - [3.2 Đặc tả yêu cầu chức năng (Functional Requirements)](#32-đặc-tả-yêu-cầu-chức-năng-functional-requirements)
  - [3.3 Đặc tả yêu cầu phi chức năng (Non-Functional Requirements)](#33-đặc-tả-yêu-cầu-phi-chức-năng-non-functional-requirements)
  - [3.4 Quy tắc nghiệp vụ cốt lõi (Business Rules)](#34-quy-tắc-nghiệp-vụ-cốt-lõi-business-rules)
  - [3.5 Biểu đồ Use Case và Đặc tả Use Case tiêu biểu](#35-biểu-đồ-use-case-và-đặc-tả-use-case-tiêu-biểu)
  - [3.6 Quy trình nghiệp vụ, Biểu đồ hoạt động và Luồng dữ liệu](#36-quy-trình-nghiệp-vụ-biểu-đồ-hoạt-động-và-luồng-dữ-liệu)
  - [3.7 Biểu đồ tuần tự (Sequence Diagrams)](#37-biểu-đồ-tuần-tự-sequence-diagrams)
  - [3.8 Ràng buộc, giả định và xử lý ngoại lệ](#38-ràng-buộc-giả-định-và-xử-lý-ngoại-lệ)
  - [3.9 Ma trận truy vết yêu cầu tổng quát](#39-ma-trận-truy-vết-yêu-cầu-tổng-quát)
- [CHƯƠNG 4 — THIẾT KẾ HỆ THỐNG](#chương-4--thiết-kế-hệ-thống)
  - [4.1 Kiến trúc tổng thể và Phân rã Bounded Context](#41-kiến-trúc-tổng-thể-và-phân-rã-bounded-context)
  - [4.2 Thiết kế thành phần và Sơ đồ lớp](#42-thiết-kế-thành-phần-và-sơ-đồ-lớp)
  - [4.3 Thiết kế giao dịch phân tán Saga Orchestration](#43-thiết-kế-giao-dịch-phân-tán-saga-orchestration)
  - [4.4 Thiết kế Cơ sở dữ liệu (Polyglot Persistence)](#44-thiết-kế-cơ-sở-dữ-liệu-polyglot-persistence)
  - [4.5 Thiết kế API và Hợp đồng giao tiếp](#45-thiết-kế-api-và-hợp-đồng-giao-tiếp)
  - [4.6 Thiết kế UI/UX, Cây điều hướng và Trạng thái màn hình](#46-thiết-kế-uiux-cây-điều-hướng-và-trạng-thái-màn-hình)
  - [4.7 Thiết kế Xác thực, Phân quyền (RBAC) và Bảo mật](#47-thiết-kế-xác-thực-phân-quyền-rbac-và-bảo-mật)
  - [4.8 Thiết kế xử lý lỗi và Các quyết định thiết kế quan trọng](#48-thiết-kế-xử-lý-lỗi-và-các-quyết-định-thiết-kế-quan-trọng)
- [CHƯƠNG 5 — TRIỂN KHAI VÀ HIỆN THỰC](#chương-5--triển-khai-và-hiện-thực)
  - [5.1 Cấu trúc thư mục thực tế của Monorepo](#51-cấu-trúc-thư-mục-thực-tế-của-monorepo)
  - [5.2 Môi trường phát triển, Đóng gói Docker và Hạ tầng](#52-môi-trường-phát-triển-đóng-gói-docker-và-hạ-tầng)
  - [5.3 Triển khai API Gateway (Nginx)](#53-triển-khai-api-gateway-nginx)
  - [5.4 Triển khai chi tiết 6 Microservice Backend](#54-triển-khai-chi-tiết-6-microservice-backend)
  - [5.5 Triển khai Frontend (Web Client & Web Admin)](#55-triển-khai-frontend-web-client--web-admin)
  - [5.6 Triển khai Hệ thống Giám sát (Observability)](#56-triển-khai-hệ-thống-giám-sát-observability)
  - [5.7 Minh họa giao diện và Kết quả vận hành](#57-minh-họa-giao-diện-và-kết-quả-vận-hành)
  - [5.8 Các khó khăn kỹ thuật và Giải pháp khắc phục](#58-các-khó-khăn-kỹ-thuật-và-giải-pháp-khắc-phục)
- [CHƯƠNG 6 — KIỂM THỬ VÀ ĐÁNH GIÁ](#chương-6--kiểm-thử-và-đánh-giá)
  - [6.1 Mục tiêu và Chiến lược kiểm thử](#61-mục-tiêu-và-chiến-lược-kiểm-thử)
  - [6.2 Môi trường kiểm thử và Bộ dữ liệu](#62-môi-trường-kiểm-thử-và-bộ-dữ-liệu)
  - [6.3 Kết quả kiểm thử và xác minh](#63-kết-quả-kiểm-thử-và-xác-minh)
  - [6.4 Tổng hợp mức độ đáp ứng yêu cầu hệ thống](#64-tổng-hợp-mức-độ-đáp-ứng-yêu-cầu-hệ-thống)
  - [6.5 Đánh giá tổng thể](#65-đánh-giá-tổng-thể)
- [CHƯƠNG 7 — KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN](#chương-7--kết-luận-và-hướng-phát-triển)
  - [7.1 Kết quả đạt được](#71-kết-quả-đạt-được)
  - [7.2 Mức độ đáp ứng mục tiêu](#72-mức-độ-đáp-ứng-mục-tiêu)
  - [7.3 Hạn chế của đề tài](#73-hạn-chế-của-đề-tài)
  - [7.4 Hướng phát triển thực tế](#74-hướng-phát-triển-thực-tế)
- [TÀI LIỆU THAM KHẢO](#tài-liệu-tham-khảo)
- [PHỤ LỤC](#phụ-lục)
  - [Phụ lục A — Danh mục API Endpoints](#phụ-lục-a--danh-mục-api-endpoints)
  - [Phụ lục B — Danh mục Bảng PostgreSQL, Collection MongoDB và Khóa Redis](#phụ-lục-b--danh-mục-bảng-postgresql-collection-mongodb-và-khóa-redis)
  - [Phụ lục C — Hướng dẫn Cài đặt và Vận hành](#phụ-lục-c--hướng-dẫn-cài-đặt-và-vận-hành)
  - [Phụ lục D — Tóm tắt 168 Kịch bản Kiểm thử Postman Matrix](#phụ-lục-d--tóm-tắt-168-kịch-bản-kiểm-thử-postman-matrix)

\newpage

# DANH MỤC HÌNH ẢNH

| Mã hình | Tên hình | Loại | Trạng thái |
| --- | --- | --- | --- |
| Hình 3.1 | Biểu đồ Use Case tổng thể hệ thống AERO_SOA | [DIAGRAM] | Có sẵn |
| Hình 3.2 | Biểu đồ hoạt động (Activity Diagram) quy trình đặt vé và điều phối Saga | [DIAGRAM] | Có sẵn |
| Hình 3.3 | Biểu đồ luồng dữ liệu Mức 1 (DFD Level 1) | [DIAGRAM] | Có sẵn |
| Hình 3.4 | Biểu đồ luồng dữ liệu Mức 2 — Quy trình Đặt vé và Thanh toán | [DIAGRAM] | Có sẵn |
| Hình 3.5 | Biểu đồ luồng dữ liệu Mức 2 — Quy trình Khách hàng thân thiết và Hậu kỳ | [DIAGRAM] | Có sẵn |
| Hình 3.6 | Biểu đồ tuần tự — Luồng Đặt vé, Thanh toán và Bồi hoàn Saga | [DIAGRAM] | Có sẵn |
| Hình 3.7 | Biểu đồ tuần tự — Luồng Đổi điểm và Tích điểm sau chuyến bay | [DIAGRAM] | Có sẵn |
| Hình 3.8 | Biểu đồ tuần tự — Luồng Check-in và Nâng hạng tại cổng (mô hình phân tích mở rộng) | [DIAGRAM] | Có sẵn |
| Hình 4.1 | Kiến trúc tổng thể hệ thống Microservices AERO_SOA | [DIAGRAM] | Có sẵn |
| Hình 4.2 | Biểu đồ lớp (Class Diagram) — Booking & Seat Service | [DIAGRAM] | Có sẵn |
| Hình 4.3 | Biểu đồ lớp — Payment Service | [DIAGRAM] | Có sẵn |
| Hình 4.4 | Biểu đồ lớp — Loyalty & Voucher Service | [DIAGRAM] | Có sẵn |
| Hình 4.5 | Biểu đồ lớp — Flight Catalog, Identity & Notification và Analytics Service | [DIAGRAM] | Có sẵn |
| Hình 4.6 | Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu Flight và Booking | [DIAGRAM] | Có sẵn |
| Hình 4.7 | Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu Identity, Payment và Loyalty | [DIAGRAM] | Có sẵn |
| Hình 4.8 | Mô hình lưu trữ Polyglot — Các collection MongoDB và khóa Redis | [DIAGRAM] | Có sẵn |
| Hình 4.9 | Cây điều hướng trang giao diện Web Client | [DIAGRAM] | Có sẵn |
| Hình 5.1 | Giao diện Trang chủ và Tìm kiếm chuyến bay (Web Client) | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.2 | Giao diện Danh sách kết quả tìm kiếm và Lọc chuyến bay | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.3 | Giao diện Chọn ghế ngồi tương tác và Đồng hồ đếm ngược giữ ghế | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.4 | Giao diện Nhập thông tin hành khách, Áp dụng voucher và Thanh toán | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.5 | Giao diện Kết quả đặt vé, Mã PNR và Vé điện tử QR Code | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.6 | Giao diện Hồ sơ cá nhân, Lịch sử đặt vé và Ví điểm thưởng Loyalty | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.7 | Giao diện Bảng điều khiển Quản trị (Web Admin Dashboard) | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.8 | Giao diện Quản lý Chuyến bay và Trạng thái Saga Bookings (Web Admin) | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.9 | Giao diện RabbitMQ Management hiển thị Exchanges, Queues và DLQ | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.10 | Giao diện Mailpit hiển thị Email vé điện tử PDF đính kèm | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.11 | Giao diện Grafana Dashboard giám sát Microservices và RabbitMQ | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.12 | Giao diện Swagger UI (`/docs/`) tổng hợp đặc tả OpenAPI | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.13 | Trạng thái vận hành container Docker Compose và kiểm tra Health/Readiness | [SCREENSHOT] | Ảnh placeholder |
| Hình 5.14 | Giao diện Prometheus Targets và trạng thái Alert Rules | [SCREENSHOT] | Ảnh placeholder |
| Hình 6.1 | Kết quả thực thi bộ kiểm thử hợp đồng và E2E Newman/Postman trên Docker | [SCREENSHOT] | Ảnh placeholder |
| Hình 6.2 | Kết quả kiểm thử Unit/Integration backend trong môi trường Docker | [SCREENSHOT] | Ảnh placeholder |

\newpage

# DANH MỤC BẢNG BIỂU

| Mã bảng | Tên bảng | Vị trí |
| --- | --- | --- |
| Bảng 1.1 | Tổng quan phạm vi chức năng hệ thống AERO_SOA | Chương 1 |
| Bảng 1.2 | Phân công vai trò thành viên và lộ trình 9 Sprint thực hiện | Chương 1 |
| Bảng 2.1 | Công nghệ, framework và thư viện sử dụng theo từng thành phần | Chương 2 |
| Bảng 3.1 | Danh sách các bên liên quan và tác nhân hệ thống | Chương 3 |
| Bảng 3.2 | Tổng hợp Yêu cầu Chức năng (FR) và thành phần hiện thực | Chương 3 |
| Bảng 3.3 | Tổng hợp Yêu cầu Phi chức năng (NFR) và cơ chế đáp ứng | Chương 3 |
| Bảng 3.4 | Tổng hợp Quy tắc Nghiệp vụ cốt lõi (BR) | Chương 3 |
| Bảng 3.5 | Đặc tả tóm tắt các Use Case trọng tâm | Chương 3 |
| Bảng 3.6 | Ma trận truy vết yêu cầu tổng quát theo phân hệ | Chương 3 |
| Bảng 4.1 | Phân rã Bounded Context và quyền sở hữu dữ liệu của 6 Microservice | Chương 4 |
| Bảng 4.2 | Ma trận hành động chính và hành động bồi hoàn trong Booking Saga | Chương 4 |
| Bảng 4.3 | Cấu trúc Topology RabbitMQ (Exchanges, Queues, Routing Keys và DLQ) | Chương 4 |
| Bảng 4.4 | Ánh xạ mô hình lưu trữ Polyglot Persistence (PostgreSQL, MongoDB, Redis) | Chương 4 |
| Bảng 4.5 | Quy ước định tuyến và kiểm soát truy cập tại API Gateway | Chương 4 |
| Bảng 4.6 | Cây trang và trạng thái màn hình Web Client & Web Admin | Chương 4 |
| Bảng 4.7 | Các quyết định kiến trúc quan trọng và đánh đổi kỹ thuật | Chương 4 |
| Bảng 5.1 | Kích thước Docker Image sau tối ưu hóa Multi-stage Build | Chương 5 |
| Bảng 5.2 | Các vấn đề kỹ thuật phát sinh và giải pháp khắc phục | Chương 5 |
| Bảng 6.1 | Danh mục bộ kiểm thử và kết quả xác minh | Chương 6 |
| Bảng 6.2 | Thống kê mức độ đáp ứng yêu cầu theo từng phân hệ | Chương 6 |
| Bảng A.1 | Danh mục API Endpoints công khai và nội bộ đã triển khai | Phụ lục A |
| Bảng B.1 | Danh mục bảng PostgreSQL và quan hệ sở hữu | Phụ lục B |
| Bảng B.2 | Danh mục Collection MongoDB và khóa Redis | Phụ lục B |
| Bảng D.1 | Tóm tắt phân bổ 168 kịch bản kiểm thử trong `test-new/TEST_MATRIX.md` | Phụ lục D |

\newpage

# DANH MỤC TỪ VIẾT TẮT VÀ THUẬT NGỮ

| Viết tắt / Thuật ngữ | Ý nghĩa đầy đủ | Giải thích ngắn gọn |
| --- | --- | --- |
| **2PC** | Two-Phase Commit | Giao thức khóa hai pha để đảm bảo giao dịch phân tán nguyên tử |
| **ACID** | Atomicity, Consistency, Isolation, Durability | Bốn tính chất bảo toàn của giao dịch cơ sở dữ liệu quan hệ |
| **AES-GCM** | Advanced Encryption Standard — Galois/Counter Mode | Thuật toán mã hóa đối xứng có xác thực toàn vẹn dữ liệu |
| **AMQP** | Advanced Message Queuing Protocol | Giao thức chuẩn lớp ứng dụng cho hàng đợi thông điệp (RabbitMQ) |
| **API** | Application Programming Interface | Giao diện lập trình ứng dụng |
| **BFF** | Backend for Frontend | Mẫu cổng dịch vụ tổng hợp dữ liệu chuyên biệt cho giao diện người dùng |
| **BR** | Business Rule | Quy tắc nghiệp vụ |
| **CAS** | Compare-And-Swap | Thao tác cập nhật nguyên tử có điều kiện kiểm tra giá trị/phiên bản kỳ vọng |
| **CORS** | Cross-Origin Resource Sharing | Cơ chế kiểm soát chia sẻ tài nguyên khác nguồn gốc trên trình duyệt |
| **CQRS** | Command Query Responsibility Segregation | Mẫu tách biệt mô hình xử lý ghi (Command) và đọc (Query) |
| **CSRF** | Cross-Site Request Forgery | Lỗ hổng tấn công giả mạo yêu cầu liên trang |
| **DDD** | Domain-Driven Design | Thiết kế hướng miền nghiệp vụ |
| **DFD** | Data Flow Diagram | Biểu đồ luồng dữ liệu |
| **DLQ / DLX** | Dead Letter Queue / Dead Letter Exchange | Hàng đợi và bộ định tuyến chứa thông điệp xử lý thất bại sau retry |
| **E2E** | End-to-End | Kiểm thử toàn trình từ điểm đầu tới điểm cuối |
| **EDA** | Event-Driven Architecture | Kiến trúc hướng sự kiện |
| **ERD** | Entity Relationship Diagram | Biểu đồ thực thể kết hợp |
| **FR** | Functional Requirement | Yêu cầu chức năng |
| **gRPC** | Google Remote Procedure Call | Khung giao tiếp gọi thủ tục từ xa hiệu năng cao dùng HTTP/2 và Protobuf |
| **HMAC** | Hash-based Message Authentication Code | Mã xác thực thông điệp dựa trên hàm băm mật mã |
| **IATA / ICAO** | International Air Transport Association / International Civil Aviation Organization | Mã chuẩn quốc tế 3 ký tự / 4 ký tự định danh sân bay và hãng hàng không |
| **IPN** | Instant Payment Notification | Thông báo kết quả thanh toán tức thời từ cổng thanh toán qua Webhook |
| **JWT** | JSON Web Token | Chuỗi định danh chứa thông tin xác thực được ký số theo chuẩn RFC 7519 |
| **NFR** | Non-Functional Requirement | Yêu cầu phi chức năng |
| **OAuth 2.0** | Open Authorization 2.0 | Chuẩn ủy quyền truy cập mở (RFC 6749) |
| **ORM** | Object-Relational Mapping | Kỹ thuật ánh xạ đối tượng lập trình sang bảng quan hệ |
| **OTP** | One-Time Password | Mã xác thực dùng một lần |
| **PKCE** | Proof Key for Code Exchange | Cơ chế mở rộng bảo mật cho luồng OAuth 2.0 Authorization Code (RFC 7636) |
| **PNR** | Passenger Name Record | Mã định danh đặt chỗ hành khách trên vé điện tử |
| **QR** | Quick Response (Code) | Mã vạch ma trận hai chiều dùng cho vé điện tử |
| **RBAC** | Role-Based Access Control | Kiểm soát truy cập dựa trên vai trò |
| **REST** | Representational State Transfer | Kiểu kiến trúc dịch vụ web phi trạng thái dựa trên HTTP |
| **RS256** | RSA Signature with SHA-256 | Thuật toán ký số bất đối xứng dùng cho JWT |
| **SOA** | Service-Oriented Architecture | Kiến trúc hướng dịch vụ |
| **SPA** | Single Page Application | Ứng dụng web đơn trang |
| **SRS** | Software Requirements Specification | Tài liệu đặc tả yêu cầu phần mềm |
| **TTL** | Time To Live | Thời gian tồn tại của khóa hoặc dữ liệu tạm trước khi tự hủy |
| **UUID** | Universally Unique Identifier | Định danh duy nhất toàn cầu 128-bit |

\newpage

# CHƯƠNG 1 — TỔNG QUAN ĐỀ TÀI

## 1.1 Bối cảnh và lý do chọn đề tài

Hoạt động bán vé hàng không trực tuyến đòi hỏi xử lý đồng thời nhiều đặc thù kỹ thuật khác với thương mại điện tử thông thường: ghế ngồi gắn chặt với lịch bay cố định, tỷ lệ truy vấn tìm kiếm cao hơn nhiều lần so với giao dịch thanh toán, và một phiên đặt vé liên quan đến nhiều bước kế tiếp gồm khóa chỗ, kiểm tra khuyến mãi (voucher), thanh toán, cộng dặm bay và phát hành vé điện tử.

Khi triển khai theo kiến trúc nguyên khối (*Monolithic Architecture*), các phân hệ tìm kiếm, giữ ghế, xử lý webhook thanh toán và xuất báo cáo dùng chung một tiến trình ứng dụng và một cơ sở dữ liệu quan hệ. Mô hình này dễ gặp nghẽn tài nguyên khi lưu lượng tìm kiếm tăng cao làm chiếm dụng kết nối cơ sở dữ liệu của luồng thanh toán, lỗi ở tác vụ nền như gửi email hoặc xuất báo cáo có thể làm gián đoạn dịch vụ đặt vé, đồng thời toàn bộ nhóm bị bó buộc vào một ngăn xếp công nghệ duy nhất.

Vì vậy, nhóm chọn đề tài **"Hệ thống Đặt vé Máy bay và Khách hàng Thân thiết — AERO_SOA"** áp dụng kiến trúc **Microservices** và **Thiết kế hướng miền (Domain-Driven Design — DDD)**. Việc tách hệ thống thành các dịch vụ tự trị đa ngôn ngữ (*Polyglot Microservices*) cho phép nhóm cài đặt và kiểm chứng các kỹ thuật trọng tâm của môn Kiến trúc Hướng dịch vụ, gồm *Saga Orchestration*, kiểm soát tranh chấp ghế ở mức đồng thời cao, tách tải đọc/ghi (*CQRS*), xác thực tập trung tại *API Gateway* và giám sát vận hành (*Observability*).

## 1.2 Vấn đề cần giải quyết

Thông qua khảo sát bài toán thương mại điện tử hàng không và đặc tả yêu cầu hệ thống, AERO_SOA tập trung giải quyết năm vấn đề kỹ thuật trọng tâm sau:

1. **Chống trùng lặp ghế (Zero Overbooking) trong môi trường đồng thời cao:** Khi nhiều hành khách cùng chọn một ghế cuối cùng trên chuyến bay trong cùng một thời điểm, việc kiểm tra rồi cập nhật truyền thống trên ứng dụng có thể tạo ra *race condition*. Hệ thống kết hợp khóa phân tán tốc độ cao trên Redis (TTL chính xác 300 giây) với cơ chế kiểm soát tranh chấp ở tầng cơ sở dữ liệu PostgreSQL (*Optimistic Locking* qua cột `version` và mốc `locked_until`), ngăn tình trạng hai hành khách cùng được xác nhận một ghế.
2. **Quản lý giao dịch phân tán không dùng Two-Phase Commit (2PC):** Một đơn đặt vé hợp lệ đi qua nhiều dịch vụ độc lập (Booking giữ ghế → Loyalty trừ/đánh dấu voucher → Payment thu tiền qua MoMo/Stripe → Booking xuất vé PNR/QR → Notification gửi email → Analytics cập nhật báo cáo). Sử dụng 2PC sẽ gây khóa tài nguyên kéo dài và tạo điểm lỗi đơn. Hệ thống cần cơ chế **Saga Orchestration** có khả năng chạy hành động bồi hoàn (*Compensating Transactions*) khi bất kỳ bước nào thất bại hoặc quá hạn 5 phút.
3. **Tính bất biến tài chính và chống xử lý lặp (Idempotency):** Cổng thanh toán bên thứ ba (MoMo/Stripe) có thể gửi lặp lại Webhook/IPN nhiều lần hoặc người dùng bấm thanh toán trùng lặp do mạng chậm. Hệ thống không chấp nhận số tiền từ phía client, áp dụng `Idempotency-Key` 24 giờ, xác thực chữ ký HMAC và đối chiếu số tiền khóa cứng phía máy chủ.
4. **Tách tải truy vấn tìm kiếm và báo cáo khỏi giao dịch lõi:** Các truy vấn tìm chuyến bay của hành khách và truy vấn tổng hợp doanh thu, tỷ lệ lấp đầy ghế (*Load Factor*) của quản trị viên không được làm chậm luồng ghi giao dịch đặt vé. Giải pháp đòi hỏi áp dụng cache trên Redis cho danh mục chuyến bay và mô hình **CQRS** đồng bộ sự kiện qua RabbitMQ sang MongoDB cho phân hệ báo cáo.
5. **Xác thực, phân quyền tập trung và cô lập dữ liệu liên dịch vụ:** Mọi dịch vụ chỉ được truy cập cơ sở dữ liệu riêng (*Database-per-Service*), giao tiếp qua hợp đồng chuẩn hóa (REST, gRPC, RabbitMQ Envelope) và bảo vệ danh tính người dùng bằng JWT ký số RS256 cùng cookie `HttpOnly` chống XSS/CSRF.

## 1.3 Mục tiêu tổng quát và mục tiêu cụ thể

**Mục tiêu tổng quát:** Thiết kế, cài đặt, đóng gói và kiểm thử hệ thống đặt vé máy bay và khách hàng thân thiết phân tán **AERO_SOA** theo các nguyên lý kiến trúc Microservices/SOA, vận hành đồng bộ thông qua Docker Compose kèm hệ thống giám sát đi kèm.

**Mục tiêu cụ thể:**

- Xây dựng bộ đặc tả yêu cầu phần mềm (SRS), thiết kế cơ sở dữ liệu đa mô hình, hợp đồng giao tiếp API/Protobuf/Event và đặc tả luồng giao dịch phân tán Saga.
- Triển khai **6 microservice backend** hoạt động độc lập theo bounded context, **1 cổng API Gateway** trên Nginx, **2 ứng dụng giao diện web** React/Vite (*Web Client* và *Web Admin*) và hạ tầng dữ liệu/giám sát đi kèm.
- Cài đặt thành công **Saga Orchestration** tại `booking-seat-service` điều phối các lệnh thuận và lệnh bồi hoàn qua RabbitMQ cùng mẫu *Transactional Outbox/Inbox*, cơ chế thử lại và hàng đợi *Dead Letter Queue* (DLQ).
- Tích hợp khóa ghế phân tán Redis + Lua script nguyên tử kết hợp *Optimistic Locking* PostgreSQL, tích hợp thanh toán Sandbox thực tế qua MoMo v2 và Stripe Checkout có xác thực chữ ký HMAC, sinh vé điện tử PDF hỗ trợ Unicode tiếng Việt kèm mã QR ký số HMAC-SHA256 và thông báo thời gian thực qua Socket.IO.
- Đóng gói toàn bộ thành các *multi-stage Docker images*, tự động hóa khởi tạo cơ sở dữ liệu/seed data và tích hợp bộ giám sát Prometheus, Grafana và Alertmanager.

## 1.4 Đối tượng, phạm vi và giới hạn của hệ thống

**Đối tượng nghiên cứu:**

- Kiến trúc **Microservices đa ngôn ngữ** thiết kế theo ranh giới miền **DDD** (*Bounded Context*) và nguyên tắc sở hữu dữ liệu riêng (*Database-per-Service*).
- Cơ chế điều phối giao dịch phân tán **Saga Orchestration** kết hợp mẫu *Transactional Outbox/Inbox*, **Redis Distributed Lock** (Lua script) + **Optimistic Locking** PostgreSQL, mô hình lưu trữ **Polyglot Persistence** và tách tải đọc/ghi **CQRS** trong bài toán đặt vé máy bay trực tuyến.

**Đối tượng sử dụng:**

- **Hành khách (Passenger):** Người dùng cuối đăng ký tài khoản (Local hoặc Google OAuth2), tìm kiếm chuyến bay, chọn ghế, áp dụng voucher, thanh toán trực tuyến, theo dõi vé điện tử QR/PNR và tích lũy điểm thưởng/hạng thành viên.
- **Quản trị viên hệ thống (Admin):** Nhân sự quản trị hạ tầng hàng không (sân bay, hãng bay, máy bay, chuyến bay), quản lý tài khoản người dùng, cấu hình chính sách hạng thành viên (`tier_rules`), phát hành voucher, khởi chạy chiến dịch email và theo dõi dashboard phân tích doanh thu/tỷ lệ lấp đầy.

Phạm vi chức năng và cơ chế triển khai chính của hệ thống được tóm tắt tại Bảng 1.1.

| STT | Phân hệ nghiệp vụ | Phạm vi nghiệp vụ | Cơ chế triển khai chính trong hệ thống |
| --- | --- | --- | --- |
| 1 | Xác thực, Hồ sơ & RBAC | Đăng ký Local, Google OAuth2, JWT RS256, đổi mật khẩu/email OTP, RBAC 2 vai trò | JWT RS256 qua `HttpOnly` cookie + CSRF token, Google OAuth2 PKCE, mã hóa AES-256-GCM hồ sơ |
| 2 | Danh mục Hàng không | CRUD & vòng đời trạng thái Sân bay, Hãng bay, Máy bay, Chuyến bay, tìm kiếm có cache, sự kiện `FlightDeparted`/`FlightCompleted` | API REST Go/Gin, gRPC `VerifyFlightStatus`, Redis Cache-Aside `90s`, Outbox & Worker lịch bay |
| 3 | Đặt chỗ, Giữ ghế & Xuất vé | Sơ đồ ghế thời gian thực, khóa ghế Redis 5 phút, tạo booking, xuất vé 1-1 PNR/QR, tự động nhả ghế quá hạn | Saga Orchestrator, Redis Lua Lock (`300s`), PostgreSQL Optimistic Lock, `BookingExpiryScheduler` |
| 4 | Thanh toán & Hoàn tiền | Khóa cứng giá phía server, TTL 5 phút, Idempotency Redis 24h, Webhook HMAC, hoàn tiền tự động/thủ công | Tích hợp MoMo v2 & Stripe Checkout, `Idempotency-Key`, Webhook HMAC, Outbox & đối soát |
| 5 | Khách hàng thân thiết & Voucher | Hạng `SILVER`/`GOLD`/`DIAMOND`, voucher chào mừng, đổi điểm lấy voucher, áp dụng/hoàn voucher, tích điểm sau `FlightCompleted` | Bảng `tier_rules` động, ví `vouchers_members`, sổ cái bất biến MongoDB, `loyalty_command_receipts` |
| 6 | Thông báo | Email kích hoạt, OTP thanh toán, vé điện tử PNR/QR, chiến dịch phân khúc khách hàng | RabbitMQ consumer bất đồng bộ, Retry 3 tầng (`5s/30s/120s`) + DLQ, PDF Unicode + QR, Socket.IO |
| 7 | Báo cáo & Thống kê CQRS | Dashboard tổng quan (doanh thu, booking thành công, Load Factor) đọc từ Read Model denormalized | Đồng bộ event qua RabbitMQ sang `reporting_mongo`, API báo cáo `/api/v1/reports/*` & Web Admin |

*Bảng 1.1: Tổng quan phạm vi chức năng hệ thống AERO_SOA.*

**Giới hạn của hệ thống:** Đồ án triển khai ở mức độ mô phỏng hoàn chỉnh trên hạ tầng Docker cục bộ và môi trường thanh toán Sandbox (MoMo Test Gateway, Stripe Test Mode) cùng hộp thư kiểm thử Mailpit. Hệ thống chưa tích hợp hệ thống phân phối toàn cầu (GDS) thương mại thực tế của hãng hàng không.

## 1.5 Phương pháp nghiên cứu và thực hiện

Đề tài kết hợp các phương pháp nghiên cứu và triển khai sau:

- **Nghiên cứu tài liệu và chuẩn kỹ thuật:** Hệ thống hóa lý thuyết SOA/Microservices, DDD, Saga Pattern, CQRS, chuẩn OAuth 2.0 PKCE, JWT RS256 và tài liệu kỹ thuật của các cổng thanh toán MoMo/Stripe.
- **Phân tích và mô hình hóa:** Đặc tả 47 yêu cầu chức năng và phi chức năng, 12 quy tắc nghiệp vụ, 8 Use Case cùng hệ thống sơ đồ Use Case, DFD, Activity, Sequence, Class và ERD.
- **Hiện thực và kiểm chứng theo vòng lặp Sprint:** Thiết kế giao ước trước (*Contract-First*), dựng hạ tầng sẵn sàng (*Infrastructure-First*) và xây dựng bộ kiểm thử đơn vị, hợp đồng Postman kèm giám sát trên Docker.

Cụ thể, nhóm áp dụng quy trình phát triển lặp tăng trưởng theo từng Sprint, kết hợp hai nguyên tắc kỹ thuật sau:

1. **Contract-First (Giao ước trước, Mã nguồn sau):** Trước khi lập trình các service đa ngôn ngữ, toàn bộ hợp đồng giao tiếp REST (OpenAPI YAML), gRPC Protobuf và JSON Schema sự kiện RabbitMQ được định nghĩa và kiểm chứng tính nhất quán trước.
2. **Infrastructure-First (Hạ tầng sẵn sàng):** Toàn bộ hệ cơ sở dữ liệu PostgreSQL (5 database tách biệt), MongoDB, Redis, RabbitMQ topology và bộ script khởi tạo CSDL được dựng từ giai đoạn đầu thông qua Docker Compose.

Lộ trình thực hiện gồm 9 Sprint (từ tháng 09/2026 đến 12/2026) cùng phân công vai trò các thành viên được trình bày tại Bảng 1.2.

| Thành viên | Vai trò & Service phụ trách | Tech Stack triển khai | Lộ trình 9 Sprint |
| --- | --- | --- | --- |
| Nguyễn Gia Bảo (`52400101`) | Leader, Architect, DevOps, `identity-notification-service`, `api-gateway`, `web-client`, `web-admin` | Node.js/Express, Socket.IO, Nginx, React 18/Vite, Docker, Prometheus/Grafana | S0: Đặc tả thiết kế; S1: Contracts & Init-DB; S2: Seeder & Skeleton; S3: CRUD & Home FE; S4: gRPC & Sandbox; S5: Saga Forward; S6: Compensation & Gateway; S7: CQRS, Docker & FE; S8: Test & Freeze; S9: Báo cáo & Demo |
| Trịnh Tấn Dương (`52400111`) | Loyalty & BI Engineer, `loyalty-voucher-service`, `analytics-reporting-service` | Python 3.11 / FastAPI, SQLAlchemy, Motor | Tương ứng theo 9 Sprint, tập trung Tier Rules, Voucher Saga, tích điểm sau `FlightCompleted` và Read-model CQRS |
| Nguyễn Nhật Duy (`52400113`) | Financial Engineer, `payment-service` | PHP 8.2 / Laravel 12, PostgreSQL, Redis, MoMo v2 & Stripe | Tương ứng theo 9 Sprint, tập trung Idempotency, Webhook HMAC, RabbitMQ Worker, Refund & Reconciliation |
| Đinh Nhật Minh (`52400139`) | Core Backend, `booking-seat-service` (Saga Orchestrator) | Java 21 / Spring Boot 3.3, Redisson Lua, PostgreSQL, MongoDB | Tương ứng theo 9 Sprint, tập trung từ S3–S8 vào Redlock, gRPC client, Saga Orchestrator, Scheduler & Stress test |
| Trần Ngọc Tấn (`52400158`) | High-Performance Backend, `flight-catalog-service` | Go 1.27 / Gin, GORM, gRPC Server, Redis Cache | Tương ứng theo 9 Sprint, tập trung CRUD danh mục, Redis cache, gRPC server, Outbox & Scheduler boarding/completion |

*Bảng 1.2: Phân công vai trò thành viên và lộ trình 9 Sprint thực hiện.*

## 1.6 Ý nghĩa khoa học, thực tiễn và Sản phẩm của đề tài

- **Ý nghĩa khoa học:** Hệ thống minh họa bằng thực nghiệm cách phối hợp các mẫu kiến trúc phân tán (Saga Orchestration, Outbox/Inbox, Distributed Lock hai lớp, CQRS, RBAC/RS256 và Defense-in-Depth) trên 6 dịch vụ viết bằng 5 ngôn ngữ lập trình khác nhau nhưng giao tiếp nhất quán qua hợp đồng REST, gRPC và AMQP.
- **Ý nghĩa thực tiễn:** Cung cấp một mô hình tham chiếu có thể dựng nhanh bằng Docker Compose để khảo sát bài toán tranh chấp ghế ngồi, chống trùng lặp webhook thanh toán và quan sát chỉ số vận hành cho các nền tảng đặt chỗ trực tuyến.
- **Sản phẩm của đề tài và hiện trạng:** Bao gồm mã nguồn 6 microservice backend, Nginx API Gateway, 2 ứng dụng Web React/Vite, cấu hình hạ tầng khởi tạo 5 DB PostgreSQL + 5 DB MongoDB + Redis + RabbitMQ + Prometheus/Grafana, bộ đặc tả thiết kế và 8 bộ kiểm thử Postman (168 kịch bản). Tại thời điểm biên tập báo cáo, cấu trúc Postman và unit test Go đã được kiểm tra trực tiếp trên máy cục bộ; các hình chụp giao diện và kết quả chạy toàn cụm Docker (`Hình 5.1`–`Hình 6.2`) đang sử dụng ảnh giữ chỗ (*placeholder*) để cập nhật ảnh thực tế khi chạy nghiệm thu.

## 1.7 Bố cục báo cáo

Phần còn lại của báo cáo được tổ chức thành sáu chương chính cùng phần tài liệu tham khảo và phụ lục:

- **Chương 2 — Cơ sở lý thuyết và công nghệ:** Trình bày nền tảng lý thuyết về SOA/Microservices, DDD, giao tiếp đồng bộ/bất đồng bộ, quản lý giao dịch phân tán (Saga, Redis Lock, CQRS), bảo mật, observability và lựa chọn công nghệ của dự án.
- **Chương 3 — Phân tích yêu cầu hệ thống:** Trình bày các tác nhân, 32 yêu cầu chức năng (FR), 15 yêu cầu phi chức năng (NFR), các quy tắc nghiệp vụ (BR), biểu đồ Use Case, DFD, Activity, Sequence và ma trận truy vết yêu cầu.
- **Chương 4 — Thiết kế hệ thống:** Mô tả chi tiết kiến trúc tổng thể, sơ đồ lớp, máy trạng thái Saga Orchestration, thiết kế cơ sở dữ liệu Polyglot, đặc tả API/hợp đồng, cây giao diện và các quyết định thiết kế kiến trúc.
- **Chương 5 — Triển khai và hiện thực:** Trình bày cấu trúc mã nguồn monorepo, đóng gói Docker, cấu hình API Gateway, hiện thực 6 microservice, 2 frontend, hệ thống giám sát, giao diện minh họa và giải pháp kỹ thuật.
- **Chương 6 — Kiểm thử và đánh giá:** Tổng hợp chiến lược kiểm thử, bộ kịch bản kiểm thử, kết quả xác minh và mức độ đáp ứng yêu cầu hệ thống.
- **Chương 7 — Kết luận và hướng phát triển:** Tổng kết kết quả đạt được so với mục tiêu và đề xuất các định hướng cải tiến, mở rộng trong tương lai.

\newpage

# CHƯƠNG 2 — CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ

## 2.1 Kiến thức nền tảng về Kiến trúc Hướng dịch vụ và Microservices

### 2.1.1 Từ Kiến trúc Hướng dịch vụ (SOA) đến Microservices

**Kiến trúc Hướng dịch vụ (Service-Oriented Architecture — SOA)** là phong cách kiến trúc phần mềm tổ chức hệ thống thành các dịch vụ rời rạc, có khả năng tái sử dụng và giao tiếp thông qua các giao thức mạng chuẩn hóa [1]. Tuy nhiên, các hệ thống SOA truyền thống thường phụ thuộc vào trục tích hợp doanh nghiệp (*Enterprise Service Bus — ESB*) tập trung chứa nhiều logic định tuyến và chuyển đổi dữ liệu phức tạp, dễ dẫn đến tình trạng thắt cổ chai và phụ thuộc lẫn nhau khi triển khai.

**Kiến trúc Microservices** phát triển từ tinh thần của SOA nhưng nhấn mạnh nguyên tắc *"smart endpoints and dumb pipes"* (điểm cuối thông minh, đường truyền đơn giản) [2]. Mỗi microservice là một tiến trình triển khai độc lập, xoay quanh một năng lực nghiệp vụ duy nhất, sở hữu toàn quyền vòng đời dữ liệu riêng và có thể phát triển bằng những ngôn ngữ lập trình phù hợp nhất (*Polyglot Architecture*) [1]. Trong đồ án **AERO_SOA**, nhóm kết hợp tư duy phân tách dịch vụ có hợp đồng chặt chẽ của SOA với khả năng triển khai độc lập, đóng gói container và giao tiếp nhẹ của Microservices.

### 2.1.2 Domain-Driven Design (DDD) và Bounded Context

Để tránh phân chia dịch vụ tùy tiện dẫn đến kiến trúc "nguyên khối phân tán" (*distributed monolith*), hệ thống vận dụng **Thiết kế hướng miền (Domain-Driven Design — DDD)** do Eric Evans đề xuất [3]. Khái niệm trung tâm của DDD trong thiết kế Microservices là **Bounded Context (Ngữ cảnh giới hạn)** — ranh giới logic rõ ràng trong đó một mô hình miền và ngôn ngữ chung (*Ubiquitous Language*) mang ý nghĩa nhất quán. Trong AERO_SOA, thực thể "Chuyến bay" hay "Ghế" ở miền danh mục hạ tầng (`Flight Catalog`) chỉ quan tâm đến cấu hình khoang máy bay và lịch trình bay, trong khi ở miền đặt chỗ (`Booking & Seat`) "Ghế" gắn liền với trạng thái khóa tạm thời, `lock_token` và vé xuất cho hành khách. Việc ánh xạ mỗi Bounded Context thành một microservice giúp ranh giới trách nhiệm rõ ràng và giảm thiểu tối đa sự ràng buộc chéo.

### 2.1.3 Mẫu thiết kế API Gateway

Trong hệ thống phân tán gồm nhiều dịch vụ chạy trên các cổng nội bộ khác nhau, ứng dụng client không thể gọi trực tiếp từng dịch vụ do rào cản về CORS, lộ topology mạng nội bộ và phân tán logic xác thực. **API Gateway** (triển khai trên NGINX [16]) làm điểm vào duy nhất (*Single Entry Point*) ở biên hệ thống [4], đảm nhận việc định tuyến (*reverse proxy*), kiểm tra xác thực tập trung (`auth_request`), giới hạn tốc độ (*rate limiting*), chèn mã truy vết (`X-Request-Id`), chuẩn hóa phản hồi lỗi và tổng hợp tài liệu API cho nhà phát triển.

## 2.2 Cơ chế giao tiếp liên dịch vụ

Hệ thống phân tán thường sử dụng phối hợp hai hình thức giao tiếp:

1. **Giao tiếp đồng bộ (Synchronous Communication):**
   - **RESTful API over HTTP/JSON:** Phù hợp cho tương tác giữa Client–Gateway và các truy vấn đọc/ghi theo tài nguyên nhờ tính phổ biến, dễ kiểm thử và hỗ trợ chuẩn OpenAPI.
   - **gRPC & Protocol Buffers:** Được sử dụng cho giao tiếp nội bộ giữa các microservice yêu cầu độ trễ thấp và hợp đồng kiểu dữ liệu chặt chẽ [5]. gRPC hoạt động trên nền tảng giao thức HTTP/2 hỗ trợ ghép kênh (*multiplexing*) và tuần tự hóa nhị phân với Protocol Buffers (`.proto`), giúp giảm đáng kể kích thước gói tin và chi phí phân tích cú pháp so với JSON thuần túy. Trong AERO_SOA, `booking-seat-service` gọi gRPC tới `flight-catalog-service` qua hàm `VerifyFlightStatus` để kiểm tra trạng thái chuyến bay và đơn giá gốc tức thời trước khi giữ ghế.
2. **Giao tiếp bất đồng bộ qua Message Broker (RabbitMQ, AMQP 0-9-1):**
   - Với các tác vụ có độ trễ cao hoặc trải qua nhiều dịch vụ (như xử lý thanh toán, phát hành vé, gửi email, cập nhật thống kê), giao tiếp đồng bộ dễ gây lỗi dây chuyền (*cascading failure*). Hệ thống sử dụng **RabbitMQ** theo giao thức **AMQP 0-9-1** [6] với mô hình *Topic Exchange* để phân phối lệnh (*Command*) và sự kiện miền (*Domain Event*).
   - Để nâng cao độ tin cậy truyền tin, hệ thống kết hợp mẫu **Transactional Outbox** (lưu thông điệp cần phát vào bảng Outbox trong cùng giao dịch cơ sở dữ liệu với dữ liệu nghiệp vụ trước khi worker đẩy lên Broker) và **Inbox / Idempotent Consumer** (kiểm tra mã `eventId` đã xử lý để chống xử lý trùng khi RabbitMQ giao lại theo cơ chế *at-least-once delivery*) [4].
   - Khi consumer xử lý thất bại do lỗi tạm thời (mạng, cơ sở dữ liệu bận), thông điệp được thử lại theo chiến lược **Exponential Backoff** (giãn cách thời gian lũy thừa, ví dụ `5s → 30s → 120s`). Nếu vượt quá số lần thử tối đa hoặc gặp lỗi dữ liệu không thể phục hồi, thông điệp được chuyển (*reject without requeue*) sang **Dead Letter Exchange (DLX)** và **Dead Letter Queue (DLQ)** để bảo toàn dữ liệu phục vụ điều tra [6].

## 2.3 Quản lý dữ liệu phân tán và Tính nhất quán

### 2.3.1 Database-per-Service và Polyglot Persistence

Theo nguyên tắc **Database-per-Service**, mỗi microservice toàn quyền quản lý lược đồ dữ liệu của riêng mình; các service khác không truy vấn trực tiếp vào bảng hay collection của service khác [4]. Điều này bảo đảm tính đóng gói và cho phép mỗi dịch vụ lựa chọn động cơ lưu trữ phù hợp nhất với đặc thù dữ liệu — gọi là **Polyglot Persistence**:

- **CSDL Quan hệ (PostgreSQL [14]):** Đảm bảo tính chất **ACID**, kiểm soát đồng thời đa phiên bản (MVCC), ràng buộc toàn vẹn khóa ngoại nội bộ và kiểu `NUMERIC(12,2)` chính xác cho các nghiệp vụ tài chính, vé, ghế và điểm thưởng.
- **CSDL Tài liệu NoSQL (MongoDB [15]):** Phù hợp lưu trữ tài liệu có cấu trúc linh hoạt, nhật ký kiểm toán append-only (`loyalty_transaction_history`, `activity_logs`), trạng thái tiến trình phân tán (`saga_instance_states`) và các read model phi chuẩn hóa cho báo cáo.
- **Kho dữ liệu bộ nhớ đệm (Redis [13]):** Đáp ứng độ trễ dưới mili-giây cho bộ nhớ đệm truy vấn tìm kiếm (*Cache-Aside*), danh sách thu hồi JWT (*Blacklist*), khóa chống trùng lặp thanh toán (*Idempotency*) và khóa phân tán giữ ghế.

### 2.3.2 Giao dịch phân tán với Saga Pattern

Trong kiến trúc Database-per-Service, các giao dịch kinh doanh xuyên nhiều dịch vụ không thể sử dụng giao dịch ACID truyền thống hay Two-Phase Commit (2PC) do tính sẵn sàng kém và khóa tài nguyên kéo dài. Khái niệm **Saga** được Hector Garcia-Molina và Kenneth Salem giới thiệu năm 1987 [7] và được Chris Richardson hệ thống hóa cho Microservices [4] chia một giao dịch dài thành chuỗi các **giao dịch cục bộ (*Local Transactions*)** nối tiếp nhau. Nếu một bước thất bại, hệ thống thực thi chuỗi **hành động bồi hoàn (*Compensating Transactions*)** theo thứ tự đảo ngược để đưa trạng thái nghiệp vụ về mức nhất quán cuối cùng (*Eventual Consistency*).

Có hai mô hình triển khai Saga phổ biến:

- **Choreography (Biên đạo):** Các service tự phát sự kiện và phản ứng độc lập không có bộ điều phối trung tâm. Nhược điểm là khó theo dõi luồng tổng thể và dễ tạo vòng lặp phụ thuộc khi số bước tăng lên.
- **Orchestration (Điều phối):** Một thành phần **Saga Orchestrator** trung tâm chịu trách nhiệm duy trì máy trạng thái, phát lệnh tới từng dịch vụ và quyết định luồng bồi hoàn khi có lỗi. AERO_SOA chọn **Saga Orchestration** đặt tại `booking-seat-service` vì luồng đặt vé hàng không đòi hỏi kiểm soát thứ tự nghiêm ngặt, đồng bộ thời hạn khóa ghế 5 phút và phục hồi tự động khi sự cố.

### 2.3.3 Kiểm soát đồng thời hai lớp (Redis Distributed Lock và Optimistic Locking)

Để triệt tiêu nguy cơ bán trùng ghế khi hàng trăm người dùng đặt cùng một chỗ ngồi, khóa đơn thuần ở bộ nhớ ứng dụng không có tác dụng khi chạy nhiều instance dịch vụ. Hệ thống kết hợp hai lớp bảo vệ:

- **Lớp tranh chấp nhanh tại Redis [13]:** Sử dụng lệnh nguyên tử `SET key token NX PX 300000` (hoặc Lua script kiểm tra hàng loạt ghế nguyên tử) để gán quyền giữ tạm thời cho một phiên đặt vé duy nhất kèm mã sở hữu (*fencing/owner token*) có thời gian sống TTL 300 giây. Khi giải phóng khóa, Lua script bắt buộc kiểm tra `redis.call('get', KEYS[1]) == ARGV[1]` trước khi `DEL` nhằm tránh trường hợp một tiến trình chậm vô tình xóa nhầm khóa mới của tiến trình khác.
- **Lớp chốt nguồn sự thật tại PostgreSQL [14]:** Redis lock chỉ là lớp lọc nhanh và có thể hết hạn hoặc bị gián đoạn trước khi giao dịch DB kịp commit. Do đó, tầng PostgreSQL sử dụng **Optimistic Locking** bằng câu lệnh cập nhật có điều kiện (`UPDATE seats SET ... version = version + 1 WHERE id = :id AND status = 'AVAILABLE' AND version = :expected_version AND :locked_until > clock_timestamp()`), giữ tính nhất quán dữ liệu ngay cả trong kịch bản trễ mạng hay hết TTL giữa chừng.

### 2.3.4 Mẫu thiết kế CQRS

**CQRS (Command Query Responsibility Segregation)** tách riêng mô hình ghi dữ liệu (*Command*) phục vụ giao dịch nghiệp vụ khỏi mô hình đọc (*Query*) phục vụ thống kê, tìm kiếm phức tạp [4]. Trong AERO_SOA, *Analytics & Reporting Service* không gọi truy vấn `JOIN` sang `booking_db` hay `payment_db` mà đăng ký tiêu thụ các sự kiện nghiệp vụ từ RabbitMQ để tính toán sẵn các bảng tổng hợp phi chuẩn hóa trên MongoDB (`daily_revenue`, `flight_occupancy`, `route_popularity`, `report_snapshots`), giúp truy xuất Dashboard Admin nhanh chóng mà không ảnh hưởng hiệu năng đặt vé.

## 2.4 Bảo mật hệ thống phân tán và Tích hợp thanh toán

- **JWT RS256 và Quản lý phiên an toàn:** Chuẩn JSON Web Token (RFC 7519) [8] với thuật toán chữ ký bất đối xứng **RS256** cho phép *Identity Service* giữ khóa bí mật (*Private Key*) để ký phát token trong khi các thành phần xác minh chỉ cần khóa công khai (*Public Key*). Token được truyền qua cookie `HttpOnly` và `SameSite` giúp chống đánh cắp qua mã độc JavaScript (XSS), đồng thời kết hợp cơ chế **Double-Submit CSRF Token** (`X-CSRF-Token` khớp cookie `aero_csrf_token`) trên các request thay đổi trạng thái. Access Token có vòng đời ngắn (15 phút) và có thể thu hồi tức thì bằng danh sách đen `jti` lưu trên Redis.
- **OAuth 2.0 với PKCE:** Luồng đăng nhập Google sử dụng chuẩn OAuth 2.0 Authorization Code (RFC 6749) [9] tăng cường **PKCE** (RFC 7636) [10] nhằm chống tấn công đánh cắp authorization code, kết hợp `state` và `nonce` lưu một lần trên Redis gắn với định danh trình duyệt.
- **Bảo vệ giao dịch thanh toán:** Áp dụng **Fixed Price Snapshot** (máy chủ tự tính và khóa giá từ cơ sở dữ liệu nội bộ, từ chối mọi trường `amount` do client gửi), cơ chế **Idempotency-Key** (lưu kết quả theo dấu vân tay yêu cầu trong 24 giờ trên Redis), và xác thực **HMAC-SHA256** kèm kiểm tra cửa sổ thời gian (`300s`) đối với mọi Webhook/IPN từ Stripe Checkout [17] và MoMo Payment API v2 [18] để chống giả mạo và tấn công phát lại (*replay attack*).

## 2.5 Khả năng quan sát và Đóng gói triển khai

Hệ thống phân tán đòi hỏi khả năng giám sát tập trung (**Observability**) qua ba trụ cột: *Logs*, *Metrics* và *Health/Readiness Probes*. **Prometheus** [11] thu thập chỉ số thời gian thực theo mô hình *pull-based scraping* qua giao thức HTTP từ từng microservice, đánh giá quy tắc cảnh báo (*PromQL Alert Rules*) và chuyển tiếp cảnh báo qua **Alertmanager**. **Grafana** [12] trực quan hóa dữ liệu thời gian thực thành các bảng điều khiển (*dashboards*) tự động nạp (*provisioning*). Toàn bộ kiến trúc được đóng gói bằng **Docker** sử dụng kỹ thuật *multi-stage build* để tách môi trường biên dịch nặng khỏi ảnh thực thi tối giản, và điều phối mạng nội bộ cô lập thông qua **Docker Compose**.

## 2.6 Lựa chọn công nghệ thực tế trong AERO_SOA và đánh giá ưu nhược điểm

Toàn bộ danh mục công nghệ thực tế đang vận hành trong mã nguồn AERO_SOA được tổng hợp tại Bảng 2.1.

| Thành phần | Công nghệ / Ngôn ngữ | Framework & Thư viện chính | Lưu trữ & Giao tiếp |
| --- | --- | --- | --- |
| **API Gateway** | Nginx `1.27.5-alpine` | Reverse proxy, `auth_request`, `limit_req`, Swagger UI tĩnh | HTTP `:80`, `stub_status :8081` |
| **Web Client** | React `18.3.1` + Vite `6.0` | `axios`, `zustand`, `lucide-react`, `qrcode`, `socket.io-client` | REST `/api/v1`, WebSocket `/socket.io/` |
| **Web Admin** | React `18.3.1` + Vite `6.0` | `axios`, `zustand`, `lucide-react`, `chart.js`, `react-chartjs-2` | REST `/api/v1` (qua `/admin/`) |
| **Flight Catalog Service** | Go `1.27.1` | `Gin`, `GORM`, `google.golang.org/grpc`, `go-redis`, `amqp091-go`, `prometheus/client_golang` | PostgreSQL (`flight_db`), Redis cache, gRPC `:50051`, HTTP `:8081` |
| **Booking & Seat Service** | Java `21` (Temurin Alpine) | `Spring Boot 3.3.4`, Spring Data JPA/Mongo, `Redisson`, `Resilience4j`, `protobuf-maven-plugin`, Actuator/Micrometer | PostgreSQL (`booking_db`), MongoDB (`booking_mongo`), Redis Lua, HTTP `:8082`, gRPC client |
| **Payment Service** | PHP `8.2-fpm` + Nginx | `Laravel 12`, `php-amqplib` / `ext-amqp`, `ext-redis`, `promphp/prometheus_client_php` | PostgreSQL (`payment_db`), Redis idempotency, RabbitMQ worker/scheduler, HTTP `:8083` |
| **Loyalty & Voucher Service** | Python `3.11` | `FastAPI 0.110.0`, `SQLAlchemy` (asyncpg), `Motor` (`pymongo`), `aio-pika`, `prometheus-fastapi-instrumentator` | PostgreSQL (`loyalty_db`), MongoDB (`loyalty_mongo`), RabbitMQ, HTTP `:8084` |
| **Identity & Notification Service** | Node.js `22-alpine` | `Express 5`, `Sequelize`, `Mongoose`, `ioredis`, `amqplib`, `jsonwebtoken`, `bcryptjs`, `nodemailer`, `pdfkit`, `qrcode`, `socket.io`, `prom-client` | PostgreSQL (`identity_db`), MongoDB (`identity_mongo`), Redis, RabbitMQ, SMTP, HTTP `:8085` |
| **Analytics & Reporting Service** | Python `3.11` | `FastAPI`, `Motor`, `aio-pika`, `Pydantic v2`, `prometheus-fastapi-instrumentator` | MongoDB (`reporting_mongo`), RabbitMQ, HTTP `:8086` |
| **Hạ tầng & Giám sát** | Docker Compose | `postgres:15-alpine`, `mongo:6-jammy`, `redis:7-alpine`, `rabbitmq:3.12-management-alpine`, `mailpit`, `prometheus`, `grafana`, `alertmanager`, `cadvisor`, `node-exporter`, `nginx-exporter`, `ngrok` | Mạng nội bộ `aero-network` |

*Bảng 2.1: Công nghệ, framework và thư viện sử dụng theo từng thành phần.*

**Đánh giá ưu điểm và hạn chế của lựa chọn kiến trúc đa ngôn ngữ:**

- *Ưu điểm:* Cho phép chọn công nghệ phù hợp cho từng nhóm tải — Go/Gin tạo binary nhỏ và Docker image `66.2 MB` cho phân hệ tìm kiếm; Java/Spring Boot có sẵn các thư viện ổn định (`Redisson`, `Resilience4j`, `Spring Data`) cho vai trò Saga Orchestrator; PHP/Laravel thuận tiện tích hợp cổng thanh toán và queue worker; Python/FastAPI xử lý bất đồng bộ hiệu quả cho tính điểm và tổng hợp dữ liệu MongoDB; Node.js/Express phù hợp với tác vụ Socket.IO, OAuth2 và xuất PDF. Qua quá trình tích hợp, các hợp đồng REST/gRPC/AMQP hoạt động độc lập với ngôn ngữ cài đặt của từng dịch vụ.
- *Hạn chế:* Chi phí vận hành và bảo trì cao do phải duy trì 5 hệ sinh thái build khác nhau (`go mod`, `maven`, `composer`, `pip`, `npm`), tăng thời gian build Docker lần đầu, đòi hỏi lập trình viên nắm vững nhiều ngôn ngữ và chuẩn hóa nghiêm ngặt quy tắc log, metric, định dạng tiền tệ chuỗi thập phân (`NUMERIC(12,2)`) và thời gian UTC giữa các runtime.

\newpage

# CHƯƠNG 3 — PHÂN TÍCH YÊU CẦU HỆ THỐNG

## 3.1 Các bên liên quan và Tác nhân hệ thống

Hệ thống AERO_SOA phục vụ hai nhóm người dùng chính cùng các hệ thống ngoài tương tác trong quá trình xác thực và thanh toán, được tổng hợp tại Bảng 3.1.

| Tác nhân / Bên liên quan | Phân loại | Vai trò và Quyền hạn chính |
| --- | --- | --- |
| **Hành khách (Passenger)** | Tác nhân con người (chính) | Đăng ký/đăng nhập (Local hoặc Google OAuth2), tìm kiếm chuyến bay, chọn và khóa ghế tạm thời, áp dụng voucher, thanh toán trực tuyến, quản lý hồ sơ, tra cứu vé điện tử PNR/QR và đổi điểm Loyalty. Chỉ thao tác trên dữ liệu thuộc quyền sở hữu của mình (`userId` từ JWT). |
| **Quản trị viên (Admin)** | Tác nhân con người (quản trị) | Toàn quyền vận hành danh mục hàng không (sân bay, hãng bay, máy bay, chuyến bay), quản lý người dùng và trạng thái tài khoản, cấu hình quy tắc thăng hạng `tier_rules`, phát hành voucher, tạo chiến dịch email, hoàn tiền thủ công và theo dõi báo cáo CQRS, Grafana/Prometheus. |
| **Cổng thanh toán (MoMo / Stripe)** | Hệ thống ngoài | Tiếp nhận khởi tạo giao dịch từ Payment Service, hiển thị trang thanh toán cho hành khách và gửi thông báo kết quả bất đồng bộ qua IPN / Webhook kèm chữ ký HMAC. |
| **Google OAuth2 Provider** | Hệ thống ngoài | Xác thực định danh người dùng qua Authorization Code + PKCE và trả về thông tin email đã xác minh cho Identity Service. |
| **Hộp thư SMTP / Mailpit** | Hạ tầng giao tiếp ngoài | Tiếp nhận và phân phối email kích hoạt tài khoản, OTP thanh toán, vé điện tử PDF và email chiến dịch. |
| **Nhân viên vận hành cổng (`Operations Admin`)** | Tác nhân mở rộng (quyền `ADMIN`) | Nghiệp vụ xác thực vé PNR/QR và nâng hạng ghế tại cổng được mô tả trong biểu đồ phân tích luồng nghiệp vụ và cấp quyền thực thi thông qua vai trò `ADMIN`. |

*Bảng 3.1: Danh sách các bên liên quan và tác nhân hệ thống.*

## 3.2 Đặc tả yêu cầu chức năng (Functional Requirements)

Dựa trên đặc tả yêu cầu phần mềm (SRS), toàn bộ **32 yêu cầu chức năng (FR)** được chia thành 7 phân hệ nghiệp vụ dưới đây kèm ánh xạ tới thành phần hiện thực trong hệ thống.

### 3.2.1 Phân hệ Xác thực và Người dùng (`FR-AUTH`)

- **`FR-AUTH-01` — Đăng ký/Đăng nhập Local:** Cho phép hành khách đăng ký bằng email duy nhất và mật khẩu tối thiểu 8 ký tự (có chữ hoa, số, ký tự đặc biệt); mật khẩu được băm bằng `bcryptjs` cost factor 12 (theo `NFR-SEC-01`). Tài khoản mới mang trạng thái `PENDING_VERIFICATION` và nhận email kích hoạt qua Notification Service.
- **`FR-AUTH-02` — Đăng nhập qua Google OAuth2:** Hỗ trợ đăng nhập qua Google Authorization Code + PKCE (`S256`) và ID token; tự động tạo tài khoản trạng thái `ACTIVE` nếu email chưa tồn tại hoặc liên kết vào tài khoản Local cùng email.
- **`FR-AUTH-03` — Cấp phát và làm mới Token:** Access Token ký RS256 sống 15 phút, Refresh Token sống 7 ngày lưu dạng băm trên Redis kèm cơ chế xoay vòng, phát hiện tái sử dụng và thu hồi qua danh sách đen (`token:blacklist:{jti}`) khi đăng xuất.
- **`FR-AUTH-04` — Quản lý hồ sơ và bảo mật tài khoản:** Cập nhật họ tên, số điện thoại, ngày sinh, giấy tờ tùy thân (mã hóa AES-256-GCM at rest); đổi mật khẩu yêu cầu mật khẩu cũ; đổi email yêu cầu xác thực OTP gửi tới email mới.
- **`FR-AUTH-05` — Phân quyền RBAC:** Định nghĩa hai vai trò `PASSENGER` và `ADMIN` kiểm soát truy cập trên API Gateway và các microservice.

### 3.2.2 Phân hệ Danh mục Hàng không (`FR-CAT`)

- **`FR-CAT-01` — Quản lý sân bay (`Airport`):** CRUD sân bay với mã IATA (3 ký tự) và ICAO (4 ký tự) duy nhất, hỗ trợ vòng đời `ACTIVE`, `UNDER_MAINTENANCE`, `INACTIVE`; chặn tạo chuyến bay mới qua sân bay đang bảo trì hoặc ngừng hoạt động.
- **`FR-CAT-02` — Quản lý hãng bay (`Airline`):** Quản lý danh mục hãng hàng không với mã hãng duy nhất và trạng thái `ACTIVE`/`INACTIVE`, ngăn gán hãng đã khóa cho máy bay hoặc chuyến bay mới.
- **`FR-CAT-03` — Quản lý máy bay (`Plane`):** Quản lý sơ đồ khoang `cabin_layout` (JSONB) có tổng số ghế khớp `max_seats`; là dữ liệu nguồn để phát sự kiện sinh sơ đồ ghế cho mỗi chuyến bay.
- **`FR-CAT-04` — Quản lý chuyến bay (`Flight`):** Tạo và cập nhật lịch bay với vòng đời `SCHEDULED → DELAYED → BOARDING → DEPARTED → COMPLETED` (hoặc `CANCELLED` trước `DEPARTED`), ràng buộc sân bay đi khác đến, giờ hạ cánh sau giờ cất cánh, phát `FlightCreated` qua Outbox và cung cấp gRPC `VerifyFlightStatus`.
- **`FR-CAT-05` — Khóa dữ liệu khi chuyến bay khởi hành:** Khi chuyến bay chuyển sang `DEPARTED`, phát sự kiện `FlightDeparted` qua Outbox để Booking Service khóa toàn bộ ghế và vé chưa sử dụng, chặn thao tác đặt mới hoặc hủy vé.

### 3.2.3 Phân hệ Đặt chỗ, Ghế và Vé (`FR-BOOK`)

- **`FR-BOOK-01` — Tìm kiếm và chọn ghế:** Trả về sơ đồ ghế kèm trạng thái khóa tạm thời trên từng chỗ ngồi, cho phép hành khách chọn nhiều ghế trong cùng một phiên đặt vé.
- **`FR-BOOK-02` — Khóa ghế tạm thời:** Khóa phân tán trên Redis `lock:seat:{flight_id}:{seat_number}` với TTL 300 giây kết hợp Optimistic Locking (`version`, `lock_token`, `locked_until > clock_timestamp()`) tại PostgreSQL, giải phóng nguyên tử bằng Lua script qua `SeatLockManager`.
- **`FR-BOOK-03` — Tạo Booking:** Tạo đơn đặt vé ở trạng thái `PENDING_PAYMENT` gắn với danh sách ghế đã khóa, tổng tiền cố định phía máy chủ và `sagaId` duy nhất.
- **`FR-BOOK-04` — Xuất vé (Ticket Issuance):** Thiết lập quan hệ 1-1 giữa ghế và vé trong phạm vi booking; chỉ chuyển vé `LOCKED → ISSUED` sau khi nhận `PaymentCompleted`, sinh mã PNR duy nhất và chữ ký QR HMAC-SHA256.
- **`FR-BOOK-05` — Nhả ghế khi hết hạn khóa:** Sử dụng cột `locked_until` tại PostgreSQL kết hợp `BookingExpiryScheduler` quét định kỳ (mỗi 10 giây) để giải phóng khóa ghế `LOCKED → AVAILABLE` và chuyển booking quá hạn sang `EXPIRED`.

### 3.2.4 Phân hệ Thanh toán (`FR-PAY`)

- **`FR-PAY-01` — Khởi tạo thanh toán với giá cố định:** Khóa cứng số tiền thanh toán lấy từ Booking Service phía máy chủ, bảo đảm không tin cậy giá trị tiền từ phía client.
- **`FR-PAY-02` — Đồng bộ TTL với khóa ghế:** Giao dịch thanh toán có thời hạn tối đa 300 giây đồng bộ với `expires_at` của khóa ghế; hết hạn sẽ tự hủy qua `ExpirePaymentsCommand` và phát `PaymentExpired`.
- **`FR-PAY-03` — Chống trùng lặp giao dịch (`Idempotency-Key`):** Sử dụng `SET ... NX EX 86400` trên Redis để trả về kết quả gốc khi lặp request và trả mã lỗi xung đột `409` nếu khác tham số.
- **`FR-PAY-04` — Xác nhận và hoàn tất thanh toán:** Xác thực chữ ký Webhook/IPN (MoMo HMAC-SHA256, Stripe `Stripe-Signature`), phát `PaymentCompleted` qua Outbox và hỗ trợ đối soát qua `ReconciliationService`.
- **`FR-PAY-05` — Hoàn tiền (Refund):** Hỗ trợ hoàn tiền tự động trong luồng bồi hoàn Saga hoặc hoàn tiền thủ công bởi Admin qua cổng MoMo/Stripe, ghi nhận trạng thái vào bảng `refunds`.

### 3.2.5 Phân hệ Khách hàng thân thiết và Voucher (`FR-LOY`)

- **`FR-LOY-01` — Phân cấp thành viên:** Ba hạng `SILVER`, `GOLD`, `DIAMOND` cấu hình ngưỡng điểm và dặm bay động qua bảng `tier_rules`, tự động xét thăng hạng sau khi cộng điểm.
- **`FR-LOY-02` — Tặng voucher chào mừng:** Cấp phát voucher chào mừng `WELCOME10` cho hội viên mới qua sự kiện `UserRegistered` hoặc khi khởi tạo tài khoản hội viên.
- **`FR-LOY-03` — Đổi điểm lấy voucher:** Trừ điểm nguyên tử trên `loyalty_members` (`FOR UPDATE`) và phát hành vào ví `vouchers_members`, ghi nhật ký vào MongoDB `loyalty_transaction_history`.
- **`FR-LOY-04` — Áp dụng voucher khi đặt vé:** Đánh dấu `USED` khi booking sang `PENDING_PAYMENT` và hoàn lại `AVAILABLE` nếu booking hủy hoặc hết hạn (còn hạn sử dụng), bảo đảm idempotent qua `processed_commands` và `voucher_audit_trail`.
- **`FR-LOY-05` — Admin quản lý voucher:** Tạo voucher đơn lẻ hoặc phát hành hàng loạt, cập nhật trạng thái, gán voucher cho thành viên qua API quản trị.
- **`FR-LOY-06` — Tích điểm sau chuyến bay:** Lắng nghe sự kiện `FlightCompleted`, truy vấn danh sách vé đã sử dụng từ Booking và cộng điểm/dặm bay idempotent dựa trên bảng `loyalty_command_receipts`.
- **`FR-LOY-07` — Ràng buộc điểm không âm và hoàn điểm:** Áp đặt ràng buộc `CHECK (points_balance >= 0)` ngay ở tầng PostgreSQL và hỗ trợ điều chỉnh hoàn điểm (`REFUND`) kèm lưu vết bất biến trên MongoDB.

### 3.2.6 Phân hệ Thông báo (`FR-NOTI`)

- **`FR-NOTI-01` — Email kích hoạt tài khoản:** Gửi email kích hoạt qua SMTP/Mailpit kèm liên kết xác thực có thời hạn khi nhận sự kiện đăng ký.
- **`FR-NOTI-02` — OTP xác nhận thanh toán:** Sinh mã OTP 6 chữ số lưu dạng băm trên Redis (TTL tối đa 300 giây) và gửi thông báo qua email khi phiên thanh toán bắt đầu.
- **`FR-NOTI-03` — Gửi vé điện tử (E-ticket):** Lắng nghe `TicketIssued`, sinh tệp PDF vé điện tử hỗ trợ Unicode tiếng Việt kèm mã QR để gửi qua email và đẩy thông báo tức thời qua Socket.IO.
- **`FR-NOTI-04` — Email chiến dịch cá nhân hóa:** Cho phép Admin tạo chiến dịch thông báo theo phân khúc hạng thành viên (tích hợp dữ liệu từ Loyalty Service) và kích hoạt gửi bất đồng bộ qua RabbitMQ.

### 3.2.7 Phân hệ Báo cáo (`FR-REP`)

- **`FR-REP-01` — Dashboard tổng quan cho Admin:** Cung cấp các chỉ số tổng doanh thu, số lượt đặt vé thành công, tỷ lệ lấp đầy ghế (Load Factor) và phân bổ doanh thu theo ngày/hãng/tuyến đọc từ các Read Model denormalized trên `reporting_mongo` theo mô hình CQRS.

Bảng 3.2 tổng hợp danh mục các phân hệ yêu cầu chức năng cùng dịch vụ chịu trách nhiệm chính.

| Phân hệ | Số lượng FR | Mã yêu cầu | Service phụ trách chính | Cơ chế hiện thực tiêu biểu |
| --- | :---: | --- | --- | --- |
| Auth & User | 5 | `FR-AUTH-01..05` | `identity-notification-service`, `api-gateway` | `bcryptjs`, Google PKCE, JWT RS256, AES-256-GCM, RBAC |
| Flight & Catalog | 5 | `FR-CAT-01..05` | `flight-catalog` | CRUD PostgreSQL, gRPC Server, Redis cache `90s`, Outbox |
| Booking, Seats & Tickets | 5 | `FR-BOOK-01..05` | `booking-seat` | Redis Lua lock `300s`, PostgreSQL CAS, PNR/QR, Scheduler |
| Payment | 5 | `FR-PAY-01..05` | `payment` | Fixed price snapshot, Redis Idempotency `24h`, MoMo/Stripe HMAC |
| Loyalty & Vouchers | 7 | `FR-LOY-01..07` | `loyalty-voucher` | Dynamic `tier_rules`, ví voucher, `loyalty_command_receipts`, Mongo ledger |
| Notification | 4 | `FR-NOTI-01..04` | `identity-notification-service` | RabbitMQ retry `5s/30s/120s`, PDFKit/QRCode, Socket.IO |
| Reports | 1 | `FR-REP-01` | `analytics-reporting`, `web-admin` | CQRS Read Model (`reporting_mongo`), tổng hợp doanh thu & Load Factor |
| **Tổng cộng** | **32** | **32 FR** | **6 Microservices + Gateway + FE** | *Toàn bộ các phân hệ đã có thành phần hiện thực* |

*Bảng 3.2: Tổng hợp Yêu cầu Chức năng (FR) và thành phần hiện thực.*

## 3.3 Đặc tả yêu cầu phi chức năng (Non-Functional Requirements)

Đặc tả phi chức năng của hệ thống gồm 15 yêu cầu thuộc 3 nhóm: Hiệu năng (`NFR-PERF-01..04`), Bảo mật (`NFR-SEC-01..06`) và Tính khả dụng/Phục hồi (`NFR-AVAIL-01..05`). Bảng 3.3 tổng hợp chi tiết các cơ chế kỹ thuật đáp ứng trong hệ thống.

| Mã NFR | Mô tả yêu cầu | Cơ chế đáp ứng trong kiến trúc và mã nguồn |
| --- | --- | --- |
| `NFR-PERF-01` | Tìm kiếm chuyến bay (có cache) <= 300ms (P95); không cache <= 1.5s | Cache-Aside Redis `flight:search:*` (TTL `90s`) kết hợp index `idx_flights_search` trên PostgreSQL |
| `NFR-PERF-02` | Zero overbooking với >= 500 request khóa ghế đồng thời | Khóa hai lớp Redis Lua `SET NX PX 300000` + PostgreSQL `version` CAS, kèm kịch bản stress test `BookingDockerIntegrationTest` |
| `NFR-PERF-03` | Thời gian Saga đặt vé <= 3 giây (trừ gửi mail) | Giao tiếp nội bộ gRPC hiệu năng cao + Redis Lua + Outbox poll `1000ms` |
| `NFR-PERF-04` | Tách tải đọc/ghi báo cáo bằng CQRS | `analytics-reporting` đọc trực tiếp từ `reporting_mongo`, đồng bộ bất đồng bộ qua RabbitMQ |
| `NFR-SEC-01` | Băm mật khẩu Argon2 hoặc BCrypt cost >= 12 | Sử dụng `bcryptjs` với cost factor `12` cho toàn bộ mật khẩu người dùng |
| `NFR-SEC-02` | JWT RS256 xác minh tại API Gateway | Identity ký RSA-3072 RS256; Nginx Gateway xác minh tập trung qua `auth_request` `/api/v1/auth/verify` |
| `NFR-SEC-03` | CORS allowlist nghiêm ngặt | Nginx `$cors_origin` map kết hợp danh sách origin tường minh tại backend, không dùng wildcard `*` |
| `NFR-SEC-04` | Parameterized query / ORM chống SQL Injection | Sử dụng GORM, Spring JPA/Native bind, Eloquent, SQLAlchemy và Sequelize trên mọi truy vấn |
| `NFR-SEC-05` | HTTPS/TLS 1.2+ qua biên mạng không tin cậy | Hỗ trợ cấu hình HTTPS biên qua profile `ngrok` tunnel / reverse proxy ngoài; Nginx nội bộ phục vụ qua mạng cô lập |
| `NFR-SEC-06` | Mã hóa dữ liệu nhạy cảm at-rest & least privilege | Mã hóa AES-256-GCM cho giấy tờ tùy thân; phân quyền user/database riêng biệt từng service |
| `NFR-AVAIL-01` | Mục tiêu uptime >= 99.5%/tháng (Booking, Payment) | Chính sách `restart: unless-stopped`, healthcheck định kỳ và thiết kế stateless cho các service lõi |
| `NFR-AVAIL-02` | Retry Exponential Backoff + DLQ trên RabbitMQ | Cấu hình `aero.dlx` -> `dead.letter.queue`, retry `5s/30s/120s` (Identity) và cơ chế backoff tại các outbox worker |
| `NFR-AVAIL-03` | Saga Orchestrator tự phục hồi từ `saga_instance_states` | `BookingSagaRecoveryRunner` tự động đọc và phục hồi các trạng thái Saga dang dở khi khởi động |
| `NFR-AVAIL-04` | Stateless service phục vụ horizontal scaling | Phiên đăng nhập và khóa tập trung trên Redis; outbox worker sử dụng `FOR UPDATE SKIP LOCKED` tránh trùng lặp |
| `NFR-AVAIL-05` | Health check định kỳ & cảnh báo (Alerting) | Endpoint `/health`, `/ready`, 6 `/metrics`, Prometheus, Alertmanager -> Mailpit và 3 dashboard Grafana |

*Bảng 3.3: Tổng hợp Yêu cầu Phi chức năng (NFR) và cơ chế đáp ứng.*

## 3.4 Quy tắc nghiệp vụ cốt lõi (Business Rules)

Từ đặc tả yêu cầu, thiết kế cơ sở dữ liệu và hợp đồng giao dịch Saga, Bảng 3.4 hệ thống hóa 12 quy tắc nghiệp vụ trọng tâm của AERO_SOA.

| Mã BR | Quy tắc nghiệp vụ | Mã yêu cầu liên quan |
| --- | --- | --- |
| `BR-01` | Mã IATA (3 ký tự hoa) và ICAO (4 ký tự hoa) của sân bay là duy nhất; không tạo chuyến bay đi/đến cùng một sân bay hoặc đến sân bay đang bảo trì/ngừng hoạt động. | `FR-CAT-01`, `FR-CAT-04` |
| `BR-02` | Thời gian hạ cánh bắt buộc lớn hơn thời gian khởi hành; tổng số ghế trong `cabin_layout` phải bằng `max_seats`. | `FR-CAT-03`, `FR-CAT-04` |
| `BR-03` | Sau khi chuyến bay chuyển sang `DEPARTED`, mọi thao tác đặt mới, hủy vé hoặc nâng hạng trên chuyến bay đó đều bị khóa. | `FR-CAT-05` |
| `BR-04` | Thời gian giữ ghế tạm thời (Redis lock) và thời hạn giao dịch thanh toán đồng bộ ở mức tối đa **300 giây** (5 phút). | `FR-BOOK-02`, `FR-PAY-02` |
| `BR-05` | Quan hệ giữa ghế (`Seat`) và vé (`Ticket`) còn hiệu lực (chưa `VOIDED`, chưa soft-delete) là 1-1; không thể xuất vé `ISSUED` nếu thanh toán chưa `COMPLETED`. | `FR-BOOK-04` |
| `BR-06` | Giá thanh toán luôn được tính và khóa cứng phía máy chủ (*Fixed Price Snapshot*); từ chối hoặc bỏ qua mọi `amount` gửi từ client. | `FR-PAY-01` |
| `BR-07` | Mỗi `Idempotency-Key` (16–100 ký tự) có hiệu lực 24 giờ trên Redis; trùng khóa và trùng tham số trả lại kết quả cũ, khác tham số trả lỗi `409 IDEMPOTENCY_CONFLICT`. | `FR-PAY-03` |
| `BR-08` | Mỗi Payment chỉ được hoàn tiền tối đa 1 lần toàn bộ số tiền (`UNIQUE` trên `refunds.payment_id`). | `FR-PAY-05` |
| `BR-09` | Voucher chỉ áp dụng trước khi thanh toán; chuyển sang `USED` ngay khi booking vào `PENDING_PAYMENT` và chỉ hoàn lại `AVAILABLE` nếu vẫn còn hạn sử dụng. | `FR-LOY-04` |
| `BR-10` | Điểm dặm bay (`points_balance`, `flight_miles`) không bao giờ âm (`CHECK >= 0`); lịch sử điểm trên MongoDB là bất biến (append-only); cộng điểm chỉ chạy hậu kỳ sau sự kiện `FlightCompleted`. | `FR-LOY-06`, `FR-LOY-07` |
| `BR-11` | Mọi tiền tệ lưu ở định dạng số thập phân chính xác `NUMERIC(12,2)` (không dùng số thực dấu phẩy động) và thời gian chuẩn hóa UTC (`TIMESTAMPTZ` / ISO-8601). | Chuẩn dữ liệu & API |
| `BR-12` | Mọi thực thể nghiệp vụ áp dụng xóa mềm (`deleted_at`); chỉ các bảng audit/log/Saga giữ nguyên tính bất biến. | Chuẩn thiết kế CSDL |

*Bảng 3.4: Tổng hợp Quy tắc Nghiệp vụ cốt lõi (BR).*

## 3.5 Biểu đồ Use Case và Đặc tả Use Case tiêu biểu

Biểu đồ Use Case tổng thể của hệ thống AERO_SOA được trình bày tại Hình 3.1, thể hiện các nhóm chức năng của hành khách (`Passenger / Guest`), quản trị viên hệ thống (`System Admin`) và nhân viên vận hành cổng (`Operations Admin`).

![Hình 3.1: Biểu đồ Use Case tổng thể hệ thống AERO_SOA](images/3/fig-3-1-use-case-diagram.png)

*Hình 3.1: Biểu đồ Use Case tổng thể hệ thống AERO_SOA [DIAGRAM].*

Bảng 3.5 đặc tả tóm tắt 8 Use Case trọng tâm đại diện cho toàn bộ vòng đời tương tác trên hệ thống.

| Mã UC | Tên Use Case | Tác nhân | Luồng chính tóm tắt | Ngoại lệ tiêu biểu |
| --- | --- | --- | --- | --- |
| `UC-01` | Đăng ký và Xác thực tài khoản (`FR-AUTH-01`, `FR-NOTI-01`) | Passenger | Nhập email, mật khẩu mạnh, họ tên, SĐT -> Identity lưu `PENDING_VERIFICATION`, phát `UserRegistered` -> Mailpit nhận liên kết -> xác thực chuyển `ACTIVE`. | Email trùng (`409`); mật khẩu yếu (`400`); broker lỗi rollback soft-delete (`503`). |
| `UC-02` | Đăng nhập Google OAuth2 (`FR-AUTH-02`) | Passenger | Chuyển hướng kèm PKCE & `state` Redis -> Google callback -> trao đổi code + kiểm tra `nonce` -> cấp JWT RS256 qua HttpOnly cookie. | `state` hết hạn/sai trình duyệt (`401`); tài khoản đang `SUSPENDED` (`403`). |
| `UC-03` | Tìm kiếm chuyến bay (`FR-CAT-04`, `NFR-PERF-01`) | Passenger | Nhập sân bay đi/đến, ngày bay, số khách -> Flight Catalog kiểm tra Redis cache -> lọc tồn kho ghế từ Booking Service -> trả danh sách. | Thiếu ngày bay (`400`); không có chuyến phù hợp (trả danh sách rỗng). |
| `UC-04` | Chọn ghế và Đặt vé Saga (`FR-BOOK-01..04`, `FR-LOY-04`) | Passenger | Khóa ghế Redis Lua (`300s`) + PG CAS -> VerifyFlightStatus gRPC -> tạo Booking `PENDING_PAYMENT` -> (nếu có) `ApplyVoucherCommand` -> `InitiatePaymentCommand` -> trả `checkoutUrl`. | Ghế đã khóa (`409`); chuyến bay đã `DEPARTED` (`409`); voucher hết hạn (`422` + bồi hoàn ghế). |
| `UC-05` | Thanh toán Webhook & Xuất vé (`FR-PAY-04`, `FR-BOOK-04`, `FR-NOTI-03`) | MoMo / Stripe | Gửi Webhook/IPN có chữ ký HMAC -> Payment xác thực & ghi `COMPLETED` -> phát `PaymentCompleted` -> Booking xuất vé `ISSUED` (PNR + QR) -> phát `TicketIssued` -> Identity gửi PDF/Socket.IO. | Chữ ký sai (`401`); webhook lặp (idempotent `200`); quá TTL 5 phút (tự động hoàn tiền khi đối soát). |
| `UC-06` | Hủy đặt chỗ và Bồi hoàn (`FR-BOOK-05`, `FR-PAY-05`) | Passenger / Scheduler | Quá 5 phút chưa thanh toán hoặc khách bấm hủy ở `PENDING_PAYMENT` -> Booking phát `CancelPaymentCommand`, `RestoreVoucherCommand`, `ReleaseSeatLocksCommand` -> ghế về `AVAILABLE`. | Chuyến bay đã `DEPARTED` -> từ chối hủy; hoàn tiền cổng lỗi -> cần xử lý thủ công (`MANUAL_REVIEW`). |
| `UC-07` | Đổi điểm và Tích điểm sau chuyến bay (`FR-LOY-03`, `FR-LOY-06`) | Passenger / Admin | Passenger đổi điểm lấy voucher (`redeem`); Admin chuyển chuyến bay sang `COMPLETED` -> phát `FlightCompleted` -> Loyalty lấy `used-tickets` và cộng điểm/dặm bay, tự động xét nâng hạng. | Không đủ điểm đổi voucher (`422`); sự kiện `FlightCompleted` lặp -> bỏ qua nhờ `loyalty_command_receipts`. |
| `UC-08` | Quản trị danh mục và Theo dõi báo cáo (`FR-CAT-01..04`, `FR-REP-01`) | Admin | Tạo sân bay/hãng/máy bay/chuyến bay, đổi trạng thái, phát hành voucher, tạo chiến dịch email và xem báo cáo Dashboard CQRS. | Thiếu quyền `ADMIN` (`403`); khoảng thời gian báo cáo vượt quá 90 ngày (`400`). |

*Bảng 3.5: Đặc tả tóm tắt các Use Case trọng tâm.*

## 3.6 Quy trình nghiệp vụ, Biểu đồ hoạt động và Luồng dữ liệu

Luồng nghiệp vụ cốt lõi của hệ thống xoay quanh quy trình đặt vé, kiểm tra điều kiện chuyến bay, khóa ghế 5 phút, thanh toán và xử lý các kịch bản hủy/hết hạn/hoàn tiền được mô tả trực quan qua Biểu đồ hoạt động tại Hình 3.2.

![Hình 3.2: Biểu đồ hoạt động (Activity Diagram) quy trình đặt vé và điều phối Saga](images/3/fig-3-2-activity-saga-booking-flow.png)

*Hình 3.2: Biểu đồ hoạt động (Activity Diagram) quy trình đặt vé và điều phối Saga [DIAGRAM].*

Để làm rõ ranh giới trao đổi dữ liệu qua API Gateway và các kho lưu trữ theo từng cấp độ phân rã, các biểu đồ luồng dữ liệu DFD Mức 1 và DFD Mức 2 được trình bày tại Hình 3.3, Hình 3.4 và Hình 3.5.

![Hình 3.3: Biểu đồ luồng dữ liệu Mức 1 (DFD Level 1)](images/3/fig-3-3-dfd-level-1-overview.png)

*Hình 3.3: Biểu đồ luồng dữ liệu Mức 1 (DFD Level 1) [DIAGRAM].*

![Hình 3.4: Biểu đồ luồng dữ liệu Mức 2 — Quy trình Đặt vé và Thanh toán](images/3/fig-3-4-dfd-level-2-booking-payment.png)

*Hình 3.4: Biểu đồ luồng dữ liệu Mức 2 — Quy trình Đặt vé và Thanh toán [DIAGRAM].*

![Hình 3.5: Biểu đồ luồng dữ liệu Mức 2 — Quy trình Khách hàng thân thiết và Hậu kỳ](images/3/fig-3-5-dfd-level-2-loyalty-postflight.png)

*Hình 3.5: Biểu đồ luồng dữ liệu Mức 2 — Quy trình Khách hàng thân thiết và Hậu kỳ [DIAGRAM].*

## 3.7 Biểu đồ tuần tự (Sequence Diagrams)

Tương tác theo trục thời gian giữa các dịch vụ trong luồng đặt vé — thanh toán — bồi hoàn Saga được minh họa tại Hình 3.6, trong khi luồng đổi điểm và tích điểm hậu kỳ sau `FlightCompleted` được minh họa tại Hình 3.7.

![Hình 3.6: Biểu đồ tuần tự — Luồng Đặt vé, Thanh toán và Bồi hoàn Saga](images/3/fig-3-6-seq-booking-payment-saga.png)

*Hình 3.6: Biểu đồ tuần tự — Luồng Đặt vé, Thanh toán và Bồi hoàn Saga [DIAGRAM].*

![Hình 3.7: Biểu đồ tuần tự — Luồng Đổi điểm và Tích điểm sau chuyến bay](images/3/fig-3-7-seq-loyalty-redeem-earn.png)

*Hình 3.7: Biểu đồ tuần tự — Luồng Đổi điểm và Tích điểm sau chuyến bay [DIAGRAM].*

Ngoài hai luồng giao dịch chính trên, kịch bản nghiệp vụ mở rộng về Check-in và Nâng hạng tại cổng được minh họa ở mức phân tích tại Hình 3.8.

![Hình 3.8: Biểu đồ tuần tự — Luồng Check-in và Nâng hạng tại cổng (mô hình phân tích mở rộng)](images/3/fig-3-8-seq-gate-check-upgrade.png)

*Hình 3.8: Biểu đồ tuần tự — Luồng Check-in và Nâng hạng tại cổng (mô hình phân tích mở rộng) [DIAGRAM].*

## 3.8 Ràng buộc, giả định và xử lý ngoại lệ

**Ràng buộc và giả định:**

- Hệ thống giả định đồng hồ thời gian (UTC) giữa các container Docker được đồng bộ để so sánh chính xác mốc `locked_until`, `expires_at` và kiểm tra replay window (`300s`) của webhook thanh toán.
- Mạng nội bộ `aero-network` được xem là tin cậy; các backend service không mở cổng trực tiếp ra ngoài và xác thực lẫn nhau qua header `X-Internal-Service` + `X-Internal-Secret` (hoặc gRPC metadata).
- Giao dịch thanh toán trực tuyến sử dụng tài khoản Sandbox (MoMo test / Stripe test keys); trường hợp triển khai chạy webhook công khai từ Internet cần kích hoạt `ngrok` tunnel và cập nhật biến `MOMO_IPN_URL` / webhook URL tương ứng.

**Nguyên tắc xử lý ngoại lệ:**

- Mọi lỗi đầu vào từ người dùng trả về mã `400 VALIDATION_ERROR` hoặc `422 BUSINESS_RULE_VIOLATION` theo Response Envelope chuẩn.
- Lỗi tranh chấp tài nguyên đồng thời trả `409` (`SEAT_ALREADY_LOCKED`, `IDEMPOTENCY_CONFLICT`, `INVALID_STATUS_TRANSITION`).
- Khi RabbitMQ gián đoạn kết nối tạm thời, thông điệp được thử lại theo khoảng giãn cách tăng dần trước khi chuyển sang `dead.letter.queue`, tránh thất lạc sự kiện tài chính.

## 3.9 Ma trận truy vết yêu cầu tổng quát

Bảng 3.6 tóm tắt ánh xạ từ các phân hệ yêu cầu sang phần thiết kế, thành phần sở hữu và bộ kiểm thử tương ứng của hệ thống.

| Nhóm yêu cầu | Mục thiết kế | Service sở hữu chính | Bằng chứng kiểm thử |
| --- | --- | --- | --- |
| `FR-AUTH-01..05` | Mục 4.7 | `identity-notification-service`, `api-gateway` | `auth.test.js`, `user.test.js`, `phase1/2`, `test-new` L1 (#1–27) |
| `FR-CAT-01..05` | Mục 4.1, 4.4, 4.5 | `flight-catalog` | `service_test.go` (8 unit tests PASS), `test-new` L1 (#34–71) |
| `FR-BOOK-01..05` | Mục 4.3, 4.4 | `booking-seat` | 20 file Java tests, `test-new` L1 (#72–89) & L3 (#154–168) |
| `FR-PAY-01..05` | Mục 4.3, 4.4, 4.5 | `payment` (`fpm`, `worker`, `scheduler`) | 15 file PHPUnit tests, `test-new` L1 (#90–105) |
| `FR-LOY-01..07` | Mục 4.3, 4.4 | `loyalty-voucher` | 6 file Pytest tests, `test-new` L1 (#106–129) |
| `FR-NOTI-01..04` | Mục 4.3, 4.5 | `identity-notification-service` | `phase3/4/5/6.test.js`, `e2e-integration.test.mjs`, `test-new` L1 (#28–32) |
| `FR-REP-01` | Mục 4.4, 4.6 | `analytics-reporting`, `web-admin` | 4 file Pytest tests, `test-new` L1 (#130–138) |
| `NFR-PERF`, `NFR-SEC`, `NFR-AVAIL` | Mục 4.1, 4.3, 4.4, 4.7, 5.6 | Toàn hệ thống + Prometheus/Grafana/Nginx | `phase1/2/5`, `BookingDockerIntegrationTest`, `test_reports.py`, `alert-rules.yml` |

*Bảng 3.6: Ma trận truy vết yêu cầu tổng quát theo phân hệ.*

\newpage

# CHƯƠNG 4 — THIẾT KẾ HỆ THỐNG

## 4.1 Kiến trúc tổng thể và Phân rã Bounded Context

AERO_SOA áp dụng kiến trúc Microservices phân lớp kết hợp **DDD** và **Event-Driven Architecture**. Lưu lượng từ hai ứng dụng web phía client đi qua Nginx API Gateway ở lớp biên, sau đó được định tuyến vào 6 microservice độc lập về vòng đời dữ liệu và triển khai (Hình 4.1).

![Hình 4.1: Kiến trúc tổng thể hệ thống Microservices AERO_SOA](images/4/fig-4-1-microservices-architecture.png)

*Hình 4.1: Kiến trúc tổng thể hệ thống Microservices AERO_SOA [DIAGRAM].*

Sáu Bounded Context và ranh giới trách nhiệm của từng dịch vụ được phân định tại Bảng 4.1.

| Bounded Context (Service) | Aggregate Root chính | CSDL sở hữu | Giao tiếp vào / ra |
| --- | --- | --- | --- |
| **Flight Catalog Service** (`:8081`, gRPC `:50051`) | `Airport`, `Airline`, `Plane`, `Flight` | PostgreSQL `flight_db`, Redis (`90s` cache) | REST public/admin, gRPC Server (`VerifyFlightStatus`), Outbox -> RabbitMQ |
| **Booking & Seat Service** (`:8082`) | `Booking`, `Seat`, `Ticket`, `SagaInstanceState` | PostgreSQL `booking_db`, MongoDB `booking_mongo`, Redis Lua Lock (`300s`) | REST client/internal, gRPC Client, Saga Orchestrator (Consumer + Outbox) |
| **Payment Service** (`:8083`) | `Payment`, `PaymentTransaction`, `Refund` | PostgreSQL `payment_db`, Redis Idempotency (`86400s`) | REST + Webhook/IPN, gọi Booking kiểm tra giá, Consumer + Outbox RabbitMQ |
| **Loyalty & Voucher Service** (`:8084`) | `LoyaltyMember`, `TierRule`, `Voucher`, `VoucherMember` | PostgreSQL `loyalty_db`, MongoDB `loyalty_mongo` (ledger + audit) | REST client/admin/internal, gọi Booking/Flight hậu kỳ, Consumer + Producer RabbitMQ |
| **Identity & Notification Service** (`:8085`) | `User`, `NotificationLog`, `NotificationCampaign` | PostgreSQL `identity_db`, MongoDB `identity_mongo`, Redis Token/OTP | REST Auth/User/Noti, Gateway `auth_request`, Socket.IO, SMTP, Consumer + Producer RabbitMQ |
| **Analytics & Reporting Service** (`:8086`) | `DailyRevenue`, `FlightOccupancy`, `FlightDimension`, `ReportSnapshot` | MongoDB `reporting_mongo` | REST admin CQRS, RabbitMQ Event Consumer (`#`) + Rebuild Queue |

*Bảng 4.1: Phân rã Bounded Context và quyền sở hữu dữ liệu của 6 Microservice.*

Bên trong mỗi dịch vụ backend, cấu trúc mã nguồn tuân thủ nguyên tắc phân lớp rõ ràng: **Transport / Controller / Handler → Application / Service → Repository → Database / External Infrastructure**, trong đó tầng Controller chỉ xử lý định tuyến, kiểm tra hợp lệ đầu vào và ánh xạ DTO/Envelope mà không chứa logic nghiệp vụ.

## 4.2 Thiết kế thành phần và Sơ đồ lớp

Thiết kế chi tiết các lớp đối tượng, thành phần điều phối và quan hệ phụ thuộc nội bộ của 6 dịch vụ được thể hiện từ Hình 4.2 đến Hình 4.5.

![Hình 4.2: Biểu đồ lớp (Class Diagram) — Booking & Seat Service](images/4/fig-4-2-class-booking-seat-service.png)

*Hình 4.2: Biểu đồ lớp (Class Diagram) — Booking & Seat Service [DIAGRAM].*

![Hình 4.3: Biểu đồ lớp — Payment Service](images/4/fig-4-3-class-payment-service.png)

*Hình 4.3: Biểu đồ lớp — Payment Service [DIAGRAM].*

![Hình 4.4: Biểu đồ lớp — Loyalty & Voucher Service](images/4/fig-4-4-class-loyalty-voucher-service.png)

*Hình 4.4: Biểu đồ lớp — Loyalty & Voucher Service [DIAGRAM].*

![Hình 4.5: Biểu đồ lớp — Flight Catalog, Identity & Notification và Analytics Service](images/4/fig-4-5-class-flight-identity-analytics.png)

*Hình 4.5: Biểu đồ lớp — Flight Catalog, Identity & Notification và Analytics Service [DIAGRAM].*

## 4.3 Thiết kế giao dịch phân tán Saga Orchestration

`booking-seat-service` giữ vai trò **Saga Orchestrator**, tách biệt hoàn toàn máy trạng thái Saga trong collection MongoDB `saga_instance_states` (gồm `STARTED`, `SEATS_LOCKED`, `VOUCHER_APPLIED`, `PAYMENT_PROCESSING`, `PAYMENT_COMPLETED`, `TICKET_ISSUED`, `CONFIRMED`, `COMPENSATING`, `COMPENSATED`, `REFUND_PENDING`, `REFUNDED`, `MANUAL_REVIEW`) với cột trạng thái nghiệp vụ `bookings.status` trong PostgreSQL (`PENDING_PAYMENT`, `CONFIRMED`, `PAYMENT_FAILED`, `EXPIRED`, `CANCELLED`).

Mỗi bước tiến thuận trong quy trình đặt vé đều có hành động bồi hoàn đối ứng như Bảng 4.2.

| Bước | Dịch vụ thực thi | Giao dịch cục bộ (Forward Action) | Hành động bồi hoàn (Compensating Action) |
| --- | --- | --- | --- |
| 1 | `Booking & Seat` | Khóa ghế Redis (`300s`), CAS PostgreSQL `AVAILABLE → LOCKED`, tạo `Booking` (`PENDING_PAYMENT`) & `Ticket` (`LOCKED`) | `ReleaseSeatLocksCommand`: Lua script nhả khóa Redis nếu khớp owner token, chuyển ghế `AVAILABLE`, vé `VOIDED`, booking `CANCELLED`/`EXPIRED`/`PAYMENT_FAILED` |
| 2 | `Loyalty & Voucher` | *(Nếu có voucher)* `ApplyVoucherCommand`: kiểm tra hạn/chủ sở hữu, đánh dấu `USED`, trả `VoucherApplied` kèm `discountAmount` | `RestoreVoucherCommand`: khôi phục `USED → AVAILABLE` (hoặc `EXPIRED` nếu đã hết hạn) kèm ghi audit |
| 3 | `Payment` | `InitiatePaymentCommand`: tạo bản ghi `PROCESSING` theo giá cố định với TTL `300s`, tạo URL MoMo/Stripe | `CancelPaymentCommand` (khi chưa thu tiền) hoặc `RefundPaymentCommand` (hoàn tiền qua cổng nếu đã `COMPLETED`) |
| 4 | `Booking & Seat` | Nhận `PaymentCompleted`: kiểm tra đối chiếu số tiền, chuyển `Ticket → ISSUED` (PNR/QR), `Seat → SOLD`, `Booking → CONFIRMED`, phát `TicketIssued` | Nếu xuất vé thất bại hoặc nhận `PaymentCompleted` muộn sau khi hết hạn -> kích hoạt `RefundPaymentCommand` |
| 5 | `Identity & Notification` + `Analytics` | Tiêu thụ bất đồng bộ `TicketIssued`/`PaymentCompleted` để gửi email PDF/QR, push Socket.IO và dựng read model | Tác dụng phụ bất đồng bộ: lỗi gửi mail hoặc báo cáo thử lại rồi vào DLQ, **không** rollback booking đã xác nhận |

*Bảng 4.2: Ma trận hành động chính và hành động bồi hoàn trong Booking Saga.*

Cấu trúc hạ tầng hàng đợi RabbitMQ (`infrastructure/message-broker/definitions.json`) phục vụ điều phối Saga và xử lý sự kiện được thiết kế như Bảng 4.3.

| Exchange (Topic / Direct) | Queue | Routing Keys gắn kết | Cơ chế Retry & Dead Letter (`aero.dlx`) |
| --- | --- | --- | --- |
| `aero.saga.commands` (Topic) | `booking.commands.queue` | `booking.command.release_seat_locks` | `dead-letter.booking` -> `dead.letter.queue` |
| `aero.saga.commands` (Topic) | `payment.commands.queue` | `payment.command.*` | `dead-letter.payment` -> `dead.letter.queue` |
| `aero.saga.commands` (Topic) | `loyalty.commands.queue` | `loyalty.command.*` | `dead-letter.loyalty` -> `dead.letter.queue` |
| `aero.saga.commands` (Topic) | `flight.commands.queue` | `flight.command.#`, `flight.status.#` | `flight.dlq` -> `dead.letter.queue` |
| `aero.saga.events` (Topic) | `booking.saga.events.queue` | `payment.*`, `loyalty.*`, `flight.*`, `flight.status.changed`, `flight.departed` | Tối đa 4 lần thử (500ms * 2x) -> `dead-letter.booking` |
| `aero.saga.events` (Topic) | `loyalty.events.queue` | `flight.completed`, `identity.user.registered` | `dead-letter.loyalty` -> `dead.letter.queue` |
| `aero.saga.events` (Topic) | `notification.events.queue` | `ticket.issued`, `identity.user.registered`, `notification.campaign.send`, `loyalty.voucher.assigned`, `payment.started`, `payment.failed`, `flight.#`, `notification.retry.return` | Retry đa tầng qua `aero.notification.retry`: `5s` -> `30s` -> `120s` (tối đa 3 lần) -> `dead-letter.notification` |
| `aero.saga.events` (Topic) | `analytics.events.queue` | `#` (tất cả sự kiện trên exchange) | `dead-letter.analytics` -> `dead.letter.queue` |

*Bảng 4.3: Cấu trúc Topology RabbitMQ (Exchanges, Queues, Routing Keys và DLQ).*

## 4.4 Thiết kế Cơ sở dữ liệu (Polyglot Persistence)

Hệ thống tách biệt 5 cơ sở dữ liệu PostgreSQL vật lý độc lập trên cùng server quản trị (mỗi database có user riêng và bị `REVOKE CONNECT FROM PUBLIC`), kết hợp 5 database MongoDB và bộ khóa quy ước trên Redis. Các sơ đồ ERD quan hệ và mô hình lưu trữ Polyglot được trình bày tại Hình 4.6, Hình 4.7 và Hình 4.8.

![Hình 4.6: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu Flight và Booking](images/4/fig-4-6-erd-core-flight-booking.png)

*Hình 4.6: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu Flight và Booking [DIAGRAM].*

![Hình 4.7: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu Identity, Payment và Loyalty](images/4/fig-4-7-erd-identity-payment-loyalty.png)

*Hình 4.7: Mô hình thực thể kết hợp (ERD) — Cơ sở dữ liệu Identity, Payment và Loyalty [DIAGRAM].*

![Hình 4.8: Mô hình lưu trữ Polyglot — Các collection MongoDB và khóa Redis](images/4/fig-4-8-erd-polyglot-mongo-redis.png)

*Hình 4.8: Mô hình lưu trữ Polyglot — Các collection MongoDB và khóa Redis [DIAGRAM].*

Bảng 4.4 tổng hợp ánh xạ quyền sở hữu cơ sở dữ liệu đa mô hình trên PostgreSQL, MongoDB và Redis của từng microservice.

| Service | PostgreSQL Tables | MongoDB Collections | Redis Keys & TTL |
| --- | --- | --- | --- |
| **Identity & Notification** | `identity_db`: `users` | `identity_mongo`: `notification_logs`, `notification_campaigns`, `activity_logs` | `token:refresh:{userId}:{tokenId}` (`7d`), `token:blacklist:{jti}` (`15m`), `token:verify_email:{token}` (`24h`), `token:oauth:google:{state}` (`600s`), `payment:otp:{paymentId}` (`<=300s`) |
| **Flight Catalog** | `flight_db`: `airports`, `airlines`, `planes`, `flights`, `flight_outbox_events`, `flight_inbox_events` | `flight_mongo`: `flight_status_updates` | `flight:search:{ORIGIN}:{DEST}:{DATE}` (`90s`) |
| **Booking & Seat** | `booking_db`: `seats`, `bookings`, `tickets`, `booking_outbox_messages`, `booking_inbox_messages` | `booking_mongo`: `saga_instance_states` (`_id = sagaId`, optimistic `@Version`) | `lock:seat:{flightId}:{seatNumber}` (`300s`), `lock:owner:{lockId}` (`300s`) |
| **Payment** | `payment_db`: `payments`, `payment_transactions`, `refunds`, `outbox_events` | — | `idempotency:payment:{key}` (`86400s`), mapping Saga |
| **Loyalty & Voucher** | `loyalty_db`: `loyalty_members`, `tier_rules`, `vouchers`, `vouchers_members`, `loyalty_command_receipts` | `loyalty_mongo`: `loyalty_transaction_history`, `processed_commands`, `voucher_audit_trail`, `loyalty_flight_events` | — |
| **Analytics & Reporting** | — | `reporting_mongo`: `daily_revenue`, `flight_occupancy`, `flight_dimensions`, `route_popularity`, `processed_events`, `report_snapshots` | — |

*Bảng 4.4: Ánh xạ mô hình lưu trữ Polyglot Persistence (PostgreSQL, MongoDB, Redis).*

## 4.5 Thiết kế API và Hợp đồng giao tiếp

Mọi API công khai đều thống nhất tiền tố `/api/v1`, sử dụng ID UUIDv4 dạng chữ thường, thời gian ISO-8601 UTC và trả về cùng cấu trúc **Response Envelope** chuẩn hóa:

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

Khi xảy ra lỗi, `data` mang giá trị `null` và `error` chứa `code` cùng danh sách `details`. Toàn bộ hợp đồng REST và sự kiện được quản lý tập trung tại `shared/contracts/` (`gateway_contract.yaml`, `flight_contract.yaml`, `booking_contract.yaml`, `payment_contract.yaml`, `loyalty_contract.yaml`, `identity_contract.yaml`, `analytics_contract.yaml`, `flight_contract.proto`, `events/*.json`).

Bảng 4.5 tóm tắt quy ước định tuyến tại API Gateway và các chính sách bảo vệ tương ứng.

| Nhóm tiền tố URL | Dịch vụ đích | Xác thực tại Gateway | Giới hạn tốc độ (`limit_req`) |
| --- | --- | --- | --- |
| `/api/v1/auth` | Identity & Notification (`:8085`) | Công khai (`login`/`register`/`google`), `/logout` tự kiểm tra token | `60 req/min` (burst 60) |
| `/socket.io/`, `/ws/notifications` | Identity & Notification (`:8085`) | WebSocket Upgrade; xác thực JWT qua cookie `aero_access_token` | Không giới hạn req/min (timeout 3600s) |
| `/api/v1/flights/search`, `/api/v1/flights/{id}/seats` | Flight / Booking | Công khai | `100 req/min` |
| `/api/v1/flights`, `/api/v1/airports`, `/api/v1/tier-rules` | Flight / Loyalty | `/_auth_verify_optional` (hỗ trợ cả khách vãng lai và Admin) | `100 req/min` |
| `/api/v1/airlines`, `/api/v1/planes`, `/api/v1/users`, `/api/v1/notifications` | Flight / Identity | `/_auth_verify` (`ADMIN` RBAC kiểm tra tại service đích) | `100 req/min` |
| `/api/v1/seats`, `/api/v1/bookings`, `/api/v1/tickets` | Booking & Seat (`:8082`) | `/_auth_verify` (`PASSENGER` / `ADMIN` tại service đích) | `100 req/min` |
| `/api/v1/payments/momo-ipn`, `/stripe-webhook`, `/providers/*/callback` | Payment (`:8083`) | Không JWT (xác thực chữ ký HMAC tại Payment Service) | `60 req/min` |
| `/api/v1/payments`, `/api/v1/admin/payments` | Payment (`:8083`) | `/_auth_verify` (+ `Idempotency-Key` khi tạo payment) | `60 req/min` |
| `/api/v1/loyalty`, `/api/v1/vouchers` | Loyalty & Voucher (`:8084`) | `/_auth_verify` (kèm gọi lại `/api/v1/auth/verify` tại FastAPI) | `100 req/min` |
| `/api/v1/reports` | Analytics & Reporting (`:8086`) | `/_auth_verify` (yêu cầu `ADMIN`, kiểm tra tại FastAPI) | `60 req/min` |
| `/prometheus/`, `/grafana/` | Prometheus `:9090`, Grafana `:3000` | `/_auth_verify_admin` (chỉ `ADMIN`) | — |
| `/internal/`, `/api/v1/internal/` | — | Chặn hoàn toàn (`return 404;`) | — |

*Bảng 4.5: Quy ước định tuyến và kiểm soát truy cập tại API Gateway.*

## 4.6 Thiết kế UI/UX, Cây điều hướng và Trạng thái màn hình

Ứng dụng khách hàng (*Web Client*) được tổ chức thành cây trang đáp ứng đa thiết bị theo Hình 4.9, liên kết chặt chẽ với luồng đặt vé từng bước (tìm chuyến -> chọn ghế kèm đồng hồ đếm ngược 5 phút -> điền hành khách & chọn voucher -> thanh toán -> kết quả & mã QR vé điện tử).

![Hình 4.9: Cây điều hướng trang giao diện Web Client](images/4/fig-4-9-web-client-page-tree.png)

*Hình 4.9: Cây điều hướng trang giao diện Web Client [DIAGRAM].*

Bảng 4.6 liệt kê toàn bộ cây trang và các trạng thái màn hình thực tế trong `src/frontend/web-client` và `src/frontend/web-admin`.

| Ứng dụng | Tuyến đường (Route) | Thành phần trang (`src/pages/`) | Trạng thái chính của màn hình |
| --- | --- | --- | --- |
| **Web Client** | `/`, `/verify-email` | `HomePage`, `VerifyEmailPage` | Tìm kiếm chuyến bay, voucher chào mừng, tra cứu PNR, xác nhận kích hoạt email |
| **Web Client** | `/flights`, `/flights/search/*` | `FlightSearchPage` | Đang tải, có kết quả kèm bộ lọc hãng/giờ/hạng, hoặc không tìm thấy chuyến |
| **Web Client** | `/booking/seats*`, `/booking/passengers` | `SeatSelectionPage`, `PassengerBookingPage` | Khóa ghế, đếm ngược TTL `300s`, xung đột ghế `409`, nhập thông tin hành khách |
| **Web Client** | `/booking/payment*`, `/booking/result*` | `PaymentBookingPage`, `BookingResultPage` | Áp dụng voucher, modal chọn MoMo/Stripe, polling 3s + Socket.IO, hiển thị `CONFIRMED` + QR hoặc trạng thái bồi hoàn `FAILED`/`EXPIRED` |
| **Web Client** | `/me`, `/mybooking`, `/loyalty*`, `/promotions`, `/terms`... | `ProfilePage`, `PromotionsPage`, `PolicyPage` | Hồ sơ cá nhân, lịch sử đặt chỗ/hoàn tiền, hạng thành viên & đổi điểm, điều khoản |
| **Web Admin** | `/login`, `/dashboard` | `LoginPage`, `DashboardPage` | Chặn non-ADMIN; hiển thị KPI, biểu đồ đường doanh thu, biểu đồ tròn trạng thái booking, bảng chuyến bay |
| **Web Admin** | `/flights*`, `/airports*`, `/airlines*`, `/planes*` | `FlightsPage`, `AirportsPage`, `AirlinesPage`, `PlanesPage` | Bảng phân trang CRUD, chuyển trạng thái vòng đời (`DELAYED`, `BOARDING`, `DEPARTED`, `COMPLETED`, `CANCELLED`) |
| **Web Admin** | `/bookings*`, `/vouchers*`, `/tier-rules*`, `/users*`, `/campaigns*`, `/reports*` | `BookingsPage`, `VouchersPage`, `TierRulesPage`, `UsersPage`, `CampaignsPage`, `ReportsPage` | Xem chi tiết Saga steps, hủy/hoàn tiền, phát hành voucher, cấu hình tier, gửi campaign, xem báo cáo doanh thu/Load Factor/snapshots |

*Bảng 4.6: Cây trang và trạng thái màn hình Web Client & Web Admin.*

## 4.7 Thiết kế Xác thực, Phân quyền (RBAC) và Bảo mật

Cơ chế bảo mật nhiều lớp trong AERO_SOA được thiết kế nhằm thỏa mãn nhóm `NFR-SEC-01..06`:

1. **Xác thực Token RS256 & HttpOnly Cookies:** *Identity Service* tự sinh cặp khóa RSA-3072 tại `/run/aero-jwt` nếu chưa có khi khởi động container. Khi đăng nhập thành công, Access Token (hạn 15 phút) và Refresh Token (hạn 7 ngày, băm SHA-256 lưu Redis) được cấp qua cookie `HttpOnly` (`aero_access_token`, `aero_refresh_token`) nhằm ngăn JavaScript đọc trộm token. Đồng thời, cookie `aero_csrf_token` được gửi kèm để mọi yêu cầu thay đổi dữ liệu phải đính kèm header `X-CSRF-Token` trùng khớp.
2. **Xác thực tại Biên và Tin cậy Nội bộ:** Nginx API Gateway xóa toàn bộ các header giả mạo từ client (`X-User-Id`, `X-User-Roles`, `X-Token-Jti`, `X-Internal-Service`, `X-Internal-Secret`) trong `proxy_params.conf`, chuyển tiếp cookie thành Bearer header để gọi `auth_request` tới Identity `/api/v1/auth/verify` (kiểm tra chữ ký, hạn, Redis blacklist và trạng thái `ACTIVE` trong PostgreSQL), rồi mới ghi đè header định danh chính thức xuống service đích. Riêng hai service Python (`loyalty-voucher` và `analytics-reporting`) còn chủ động gọi lại `/api/v1/auth/verify` để phòng thủ sâu (*defense-in-depth*), không tin mù quáng header nội bộ nếu không hợp lệ.
3. **Bảo vệ dữ liệu nhạy cảm và Tài chính:** Mật khẩu băm `bcryptjs` cost 12; giấy tờ tùy thân hành khách (`identityDocument`) trong cả `identity_db` và `booking_db` đều được mã hóa **AES-256-GCM** ở tầng ứng dụng trước khi ghi xuống PostgreSQL; các nhật ký giao dịch thô (`raw_response`) và `activity_logs` đi qua bộ lọc che giấu thông tin nhạy cảm (`SanitizeLogProcessor`, `SensitiveDataMasker`, `redactSensitiveData`).

## 4.8 Thiết kế xử lý lỗi và Các quyết định thiết kế quan trọng

Hệ thống áp dụng chiến lược không làm sập dây chuyền (*Graceful Degradation*): gRPC `FlightCatalogGrpcClient` bọc **Resilience4j Circuit Breaker** (ngưỡng lỗi 50%, mở mạch 30 giây, timeout 3 giây); lỗi từ Notification hoặc Analytics tách biệt khỏi luồng Saga đặt vé; mọi thao tác xuất bản sự kiện ở Flight, Booking và Payment đều đi qua bảng Outbox ghi chung transaction với dữ liệu nghiệp vụ.

Bảng 4.7 tổng kết các quyết định kiến trúc quan trọng (ADR) và những đánh đổi kỹ thuật tương ứng của dự án.

| Quyết định thiết kế | Phương án đã chọn | Phương án thay thế | Lý do và Đánh đổi |
| --- | --- | --- | --- |
| Điều phối Saga | **Saga Orchestration** đặt trong `booking-seat-service` | Saga Choreography thuần sự kiện | Dễ theo dõi luồng đặt vé phức tạp, quản lý tập trung `saga_instance_states` trên MongoDB và chủ động bồi hoàn khi timeout 5 phút; nhược điểm là `booking-seat` có thêm logic điều phối. |
| Chống Overbooking | **Redis Lua Lock (`300s`) + PostgreSQL `version` CAS** | Chỉ dùng Redis Lock hoặc chỉ dùng DB Pessimistic Lock (`SELECT FOR UPDATE`) | Kết hợp ưu điểm tốc độ chặn tranh chấp trên Redis mà vẫn giữ PostgreSQL làm nguồn sự thật cuối cùng ngay cả khi Redis hết hạn bất ngờ. |
| Thanh toán Webhook | **MoMo/Stripe IPN có xác thực HMAC + Scheduled Reconciliation** | Chỉ dựa vào URL redirect trình duyệt | Tránh giả mạo thanh toán từ phía client; bổ sung job đối soát 5 phút một lần phòng trường hợp mất gói tin webhook. |
| Xác thực Gateway | **Nginx `auth_request` gọi Identity `/auth/verify`** | Nginx Lua tự parse JWT Public Key cục bộ | Giảm phụ thuộc OpenResty/LuaJIT và bảo đảm kiểm tra tức thì cả Redis blacklist lẫn trạng thái khóa tài khoản trong DB; đánh đổi một hop nội bộ nhẹ mỗi request. |
| Kiến trúc Đa ngôn ngữ | **Go + Java + PHP + Python + Node.js** | Một ngôn ngữ đồng nhất (ví dụ toàn bộ Java hoặc Node.js) | Phù hợp mục tiêu học thuật kiểm chứng tính tương thích liên dịch vụ qua chuẩn REST/gRPC/AMQP; đánh đổi độ phức tạp về toolchain build và bảo trì đa môi trường. |

*Bảng 4.7: Các quyết định kiến trúc quan trọng và đánh đổi kỹ thuật.*

\newpage

# CHƯƠNG 5 — TRIỂN KHAI VÀ HIỆN THỰC

## 5.1 Cấu trúc thư mục thực tế của Monorepo

Kho mã nguồn AERO_SOA được tổ chức dưới dạng monorepo theo từng miền chức năng và tầng hạ tầng, bao gồm các khu vực chính sau:

- `src/gateway/api-gateway/`: Cổng Nginx API Gateway đang hoạt động (`nginx.conf`, `proxy_params.conf`, `swagger/`).
- `src/frontend/web-client/` và `src/frontend/web-admin/`: Hai ứng dụng React 18 + Vite phục vụ hành khách và quản trị viên.
- `src/backend/`: Chứa mã nguồn của 6 microservice đang hoạt động trong `docker-compose.yml`, gồm `flight-catalog/`, `booking-seat/`, `payment/`, `loyalty-voucher/`, `identity-notification-service/` và `analytics-reporting/`.
- `shared/contracts/`: Thư mục chứa các hợp đồng giao tiếp OpenAPI, Protobuf và JSON Schema sự kiện dùng chung giữa các dịch vụ.
- `infrastructure/`: Cấu hình Docker hạ tầng dùng chung (`docker-compose.yml`), scripts khởi tạo 5 database PostgreSQL + MongoDB (`init-db/`), dữ liệu mẫu (`seed-data/`), cấu hình RabbitMQ (`message-broker/definitions.json`) và Prometheus/Grafana/Alertmanager.
- `test-new/`: Bộ kiểm thử API xuyên hệ thống gồm 8 Postman collections (168 kịch bản) chia thành 3 tầng (`1-isolated-service/`, `2-contract/`, `3-end-to-end/`).

## 5.2 Môi trường phát triển, Đóng gói Docker và Hạ tầng

Toàn bộ dịch vụ được đóng gói bằng kỹ thuật **multi-stage build** trong từng `Dockerfile`, chạy dưới user không có quyền root (`app` UID `10001`, `node`, `www-data`), và điều phối qua file gốc `docker-compose.yml` (sử dụng `include: ./infrastructure/docker-compose.yml`). Kích thước các Docker image thực tế trên nền tảng `linux/amd64` sau tối ưu hóa được ghi nhận tại Bảng 5.1. Khi chạy với profile mặc định `COMPOSE_PROFILES=full`, Docker Compose khởi tạo **16 container ứng dụng và hạ tầng** cùng 5 container giám sát (*Prometheus, Grafana, Alertmanager, cAdvisor, Node/Nginx Exporter*), cộng thêm profile tùy chọn `tunnel` (`ngrok`) để cấp đường dẫn HTTPS công khai khi kiểm thử Webhook MoMo/Stripe và Google OAuth2 từ Internet.

| Image Docker | Container | Kích thước đo thực tế | Kỹ thuật tối ưu hóa đã áp dụng |
| --- | --- | --- | --- |
| `aero/flight-catalog-service:local` | `flight-catalog-service` | `66.2 MB` (`63.11 MiB`) | Multi-stage `golang:1.27.1-alpine` -> `alpine:3.22`, binary tĩnh `-trimpath -ldflags="-s -w"` |
| `aero/payment-service:http-local` | `payment-service` | `74.2 MB` (`70.73 MiB`) | `nginx:1.25-alpine`, chỉ chứa `/var/www/payment/public` |
| `aero/web-admin:local` | `web-admin` | `75.4 MB` (`71.91 MiB`) | `node:22-alpine` (`npm ci`) -> `nginx:1.27.5-alpine` |
| `aero/api-gateway:local` | `api-gateway` | `76.9 MB` (`73.38 MiB`) | `nginx:1.27.5-alpine` + static Swagger UI |
| `aero/web-client:local` | `web-client` | `103 MB` (`98.2 MiB`) | `node:22-alpine` (`npm ci`) -> `nginx:1.27.5-alpine` |
| `aero/payment-service:fpm-local` | `payment-fpm`, `payment-worker`, `payment-scheduler` | `183 MB` (`174.83 MiB`) | `php:8.2-fpm-alpine`, tách `.build-deps`, bỏ Supervisor |
| `aero/analytics-reporting-service:local` | `analytics-reporting-service` | `245 MB` (`233.41 MiB`) | `python:3.11-slim`, lọc bỏ `pytest*`, `pip`/`wheel`/`__pycache__` khỏi runtime |
| `aero/loyalty-voucher-service:local` | `loyalty-voucher-service` | `276 MB` (`262.84 MiB`) | `python:3.11-slim`, bỏ `fastapi[all]`, loại bỏ dev packages khi copy `/opt/venv` |
| `aero/booking-seat-service:local` | `booking-seat-service` | `310 MB` (`295.21 MiB`) | `eclipse-temurin:21-jdk-alpine` + `jlink` custom runtime + Spring Boot layered JAR trên `alpine:3.21` |
| `aero/identity-notification-service:local` | `identity-notification-service` | `359 MB` (`342.47 MiB`) | `node:22-alpine`, `npm ci --omit=dev`, chạy bằng user `node` |

*Bảng 5.1: Kích thước Docker Image sau tối ưu hóa Multi-stage Build.*

### 5.2.1 Tự động khởi tạo cơ sở dữ liệu (Init-DB), Seed Data và Kiểm chứng Health/Readiness

Hệ thống tự động hóa việc khởi tạo schema và dữ liệu mẫu ngay trong lần chạy đầu tiên qua thư mục `infrastructure/init-db/` và `infrastructure/seed-data/`:
- **PostgreSQL (`00_init_roles.sh` → `01..05_*.sql` → `99_grant_permissions.sh`):** Tạo 5 database riêng biệt (`flight_db`, `booking_db`, `loyalty_db`, `identity_db`, `payment_db`), thu hồi quyền `PUBLIC`, khởi tạo các kiểu `ENUM`, bảng, partial index và chuyển quyền sở hữu toàn bộ schema/bảng/sequence/enum về user riêng của từng service.
- **MongoDB (`06_init_mongo.js`, `seed_06_mongo.js`, `seed_07_analytics_charts.js`):** Khởi tạo collection, index và user phân quyền riêng cho `booking_mongo`, `identity_mongo`, `loyalty_mongo`, `flight_mongo` và `reporting_mongo`, đồng thời nạp dữ liệu mẫu phục vụ tìm kiếm, tài khoản demo (`admin@aero.vn`, `passenger@aero.vn`) và biểu đồ thống kê ban đầu.
- **Kiểm chứng vận hành:** Lệnh `docker compose up -d --wait` với volume sạch đưa toàn bộ **16/16 container** ứng dụng và hạ tầng lõi lên trạng thái `Up (healthy)`, đồng thời `GET /health` và `GET /ready` tại Gateway đều trả HTTP `200`.

## 5.3 Triển khai API Gateway (Nginx)

API Gateway được cấu hình trong `src/gateway/api-gateway/nginx.conf`, `proxy_params.conf`, `render-config.sh` và bộ kiểm tra sẵn sàng `readiness-server.sh` / `readiness-response.sh`:

- **Chống giả mạo định danh và truy vết (`proxy_params.conf`):** Nginx chuyển đổi cookie `aero_access_token` thành header `Authorization: Bearer ...` nội bộ nếu client không gửi Bearer header, đồng thời ép xóa trắng (`""`) mọi header nhạy cảm do client tự chèn (`X-User-Id`, `X-User-Roles`, `X-Token-Jti`, `X-Internal-Service`, `X-Internal-Secret`) trước khi định tuyến.
- **Xác thực qua `auth_request`:** Các tuyến bảo vệ gọi nội bộ `/_auth_verify` tới `identity-notification-service:8085/api/v1/auth/verify` (hoặc `/_auth_verify_admin` cho `/prometheus/` và `/grafana/`), nhận về các header đã xác thực để truyền xuống dịch vụ đích.
- **Chặn route nội bộ & Chuẩn hóa lỗi:** `location ^~ /internal/` và `location ^~ /api/v1/internal/` trả thẳng `404`; các lỗi `401`, `403`, `429`, `500–504` trả về JSON theo chuẩn Response Envelope. Endpoint `GET /ready` sử dụng dịch vụ BusyBox `nc` tại `127.0.0.1:8080` để kiểm tra TCP tới `web-client:80`, 6 backend (`8081`–`8086`) và `message-broker:5672`.

## 5.4 Triển khai chi tiết 6 Microservice Backend

### 5.4.1 Flight Catalog Service (Go / Gin + gRPC)

Service được hiện thực trong `src/backend/flight-catalog/` theo cấu trúc `cmd/server/main.go` -> `internal/router/router.go` -> `internal/controller/*` -> `internal/service/*` -> `internal/repository/{postgres,redis}/*`:

- **HTTP & gRPC song song:** Mở cổng REST `:8081` và cổng gRPC `:50051` (`internal/grpc/server/flight_grpc_server.go`) bảo vệ bởi interceptor kiểm tra metadata `x-internal-service` và `x-internal-secret` theo thời gian hằng (`crypto/subtle`). Cung cấp `VerifyFlightStatus` (trả về trạng thái và giá `Money` chính xác theo minor-unit không dùng float) và `GetFlightSeats`.
- **Tìm kiếm và Redis Cache:** `internal/service/flight/service.go` sử dụng `redis.GetOrSet` với TTL `90s` cho khóa `flight:search:{ORIGIN}:{DEST}:{DATE}[:s_{sort}]`, sau đó truy vấn đồng bộ sang Booking Service (`GET /api/v1/flights/{id}/seats?includeTemporaryLocks=true`) để lọc số ghế trống thực tế theo `passengers` và `cabinClass`. Mọi thao tác cập nhật/xóa sân bay, hãng, máy bay, chuyến bay đều gọi `InvalidateAllSearch` (`SCAN` + `DEL`).
- **Outbox & Worker:** Tạo chuyến bay (`CreateWithOutbox`) và đổi trạng thái (`UpdateStatusWithOutbox`) ghi sự kiện (`FlightCreated`, `FlightStatusChanged`, `FlightDeparted`, `FlightCompleted`) vào `flight_outbox_events` trong cùng transaction PostgreSQL. Worker `internal/worker/boarding/scheduler.go` chạy chu kỳ 30 giây thực hiện `MoveDueFlightsToBoarding`, `MoveDueFlightsToCompleted` và giải phóng outbox bằng cơ chế lease `FOR UPDATE SKIP LOCKED`.

### 5.4.2 Booking & Seat Service (Java 21 / Spring Boot 3.3 — Saga Orchestrator)

`booking-seat-service` (`src/backend/booking-seat/`) đảm nhiệm vai trò điều phối giao dịch Saga (`SERVER_PORT=8082` trong Docker; cấu hình mặc định trong `application.yml` là `8081` khi chạy ngoài Docker):

- **Khóa ghế hai lớp chống Overbooking:** `SeatLockManager.java` sử dụng thư viện Redisson với `retryAttempts = 0` để tránh lặp lại lệnh khóa không chắc chắn. Khi giữ ghế (`POST /api/v1/seats/locks` hoặc `POST /api/v1/bookings/initiate`), Lua script nguyên tử kiểm tra toàn bộ ghế yêu cầu trước khi thực hiện `psetex` đồng loạt với TTL `300s`:

```lua
-- Trích từ SeatLockManager.java (ACQUIRE_SCRIPT)
for i = 1, #KEYS do
  if redis.call('exists', KEYS[i]) == 1 then
    return 0
  end
end
for i = 1, #KEYS do
  redis.call('psetex', KEYS[i], ARGV[2], ARGV[1])
end
return 1
```

Ngay sau khi giữ khóa Redis, `SeatRepository.java` chốt quyền sở hữu tại PostgreSQL bằng câu lệnh CAS kiểm tra `status = 'AVAILABLE'`, `version = :expectedVersion` và `:lockedUntil > clock_timestamp()`. Khi nhả khóa (`RELEASE_SCRIPT`), Lua script xác minh đúng `lockToken` (`ARGV[1]`) mới gọi `del`.

- **Saga Orchestrator & Outbox/Inbox:** `BookingSagaOrchestrator.java` lưu tiến trình tại MongoDB `saga_instance_states` (dùng `@Version` lạc quan), phát lệnh qua `booking_outbox_messages` (`BookingSagaOutboxPublisher` poll mỗi `1000ms` với `claim_token` và lease `180s`) và chống trùng lặp sự kiện đầu vào qua `booking_inbox_messages` (`ON CONFLICT DO NOTHING`). Khi nhận `PaymentCompleted`, service chuyển `Ticket` sang `ISSUED`, sinh PNR 10 ký tự hoa và chữ ký QR HMAC-SHA256 (`TicketQrCodeService`), chuyển `Seat` sang `SOLD` và phát `TicketIssued`.
- **Scheduler & Recovery:** `BookingExpiryScheduler` quét mỗi `10000ms` các đơn `PENDING_PAYMENT` quá `expiresAt` để phát chuỗi bồi hoàn (`ReleaseSeatLocksCommand`, `RestoreVoucherCommand`, `CancelPaymentCommand`). `BookingSagaRecoveryRunner` tự động phục hồi các Saga còn dang dở khi service khởi động lại.

### 5.4.3 Payment Service (PHP 8.2 / Laravel 12)

Triển khai dưới dạng 3 container tách biệt cùng một image (`payment-fpm`, `payment-service` Nginx `:8083`, `payment-worker` chạy `artisan payments:consume-commands` và `payment-scheduler` chạy `artisan schedule:work`):

- **Cố định giá và Idempotency:** `PaymentController::store` và `InitiatePaymentCommandHandler` không nhận `amount` từ client mà gọi `BookingServiceClient` xác minh `totalAmount` từ Booking và giới hạn `expires_at` không vượt quá `now() + 300s`. Middleware `EnsureIdempotency` và `IdempotencyRepository` dùng `Redis::set(..., 'EX', 86400, 'NX')` lưu dấu vân tay SHA-256 theo cặp `bookingId|method`.
- **Tích hợp MoMo v2 & Stripe Checkout:** `MoMoGateway.php` và `StripeGateway.php` xây dựng URL thanh toán, kiểm tra replay window `300s` và xác thực chữ ký HMAC-SHA256 bằng `hash_equals()` trên `/api/v1/payments/momo-ipn`, `/stripe-webhook` và `/providers/{provider}/callback`. Mọi payload thô từ cổng được lọc qua `SensitiveDataMasker::maskArray` trước khi ghi vào `payment_transactions`.
- **Outbox & Đối soát:** `OutboxService.php` chỉ đẩy sự kiện lên `aero.saga.events` sau `DB::afterCommit()`, kết hợp `PublishOutboxCommand` dùng `FOR UPDATE SKIP LOCKED`. Các lệnh nền `payments:expire` (mỗi phút) và `payments:reconcile` (mỗi 5 phút qua `ReconciliationService`) tự động hủy thanh toán quá hạn hoặc đối soát/hoàn tiền các webhook đến muộn.

### 5.4.4 Loyalty & Voucher Service (Python 3.11 / FastAPI)

Triển khai bất đồng bộ bằng `FastAPI` + `SQLAlchemy (asyncpg)` + `Motor` + `aio-pika` tại `src/backend/loyalty-voucher/`:

- **Quản lý Hạng & Đổi điểm:** `LoyaltyService` hỗ trợ 3 hạng `SILVER < GOLD < DIAMOND` kiểm tra động theo bảng `tier_rules` (chỉ thăng hạng, không hạ hạng). Thao tác `redeem_voucher` trừ `points_balance` nguyên tử theo giá `points_cost` trong DB (có `FOR UPDATE`), phát hành `VoucherMember` và ghi sổ cái bất biến `loyalty_transaction_history`.
- **Xử lý Saga & Hậu kỳ:** `saga_handlers.py` tiêu thụ `ApplyVoucherCommand`, `RestoreVoucherCommand` (lưu kết quả idempotent vào `processed_commands` và kiểm toán vào `voucher_audit_trail`), `UserRegistered` (tặng `WELCOME10`), và `FlightCompleted` (truy vấn `GET /internal/v1/flights/{id}/used-tickets` từ Booking cùng chi tiết chuyến bay để tính `1x` Economy / `2x` Business điểm và dặm bay, đảm bảo duy nhất nhờ bảng `loyalty_command_receipts`).

### 5.4.5 Identity & Notification Service (Node.js 22 / Express 5 + Socket.IO)

Triển khai tại `src/backend/identity-notification-service/` (`:8085`):

- **Auth, OAuth2 & Mã hóa:** `AuthService` và `TokenService` ký JWT RS256 (15 phút / 7 ngày), phát hành cookies `HttpOnly` + CSRF token, lưu refresh token SHA-256 trên Redis kèm cơ chế phát hiện tái sử dụng (*reuse detection*). `GoogleOAuthService` hiện thực PKCE S256 + `nonce` + Lua atomic state check. `UserService` mã hóa giấy tờ tùy thân bằng AES-256-GCM trước khi lưu PostgreSQL.
- **Thông báo đa kênh, PDF & Retry 3 tầng:** `userRegistered.consumer.js` và các consumer tương ứng xử lý bất đồng bộ `identity.user.registered`, `ticket.issued`, `payment.started`, `payment.failed`, `loyalty.voucher.assigned`, `notification.campaign.send` và `flight.#`. `ETicketService` dùng `pdfkit` nhúng font Unicode (`DejaVuSans.ttf`/`arial.ttf`) và thư viện `qrcode` tạo vé PDF tiếng Việt gửi qua Nodemailer/Mailpit. `WebSocketService` xác thực JWT qua cookie `aero_access_token` trên `/socket.io/` để đẩy thông báo tới phòng `user:{userId}`. Lỗi gửi tạm thời đi qua 3 hàng đợi delay `5s → 30s → 120s` trước khi vào `dead.letter.queue`.

### 5.4.6 Analytics & Reporting Service (Python 3.11 / FastAPI — CQRS)

Triển khai tại `src/backend/analytics-reporting/` (`:8086`):

- **Chiếu Read Model CQRS:** `consumer.py` lắng nghe `#` trên `aero.saga.events`, lưu vết nhật ký sự kiện `processed_events` với khóa duy nhất `event_id` và `business_key`, đồng thời sử dụng biến đếm đơn điệu `projection_version` để tránh sự kiện cũ ghi đè kết quả mới. Hệ thống cập nhật các collection `flight_dimensions`, `daily_revenue`, `route_popularity`, `flight_occupancy` (cộng/trừ số liệu khi `PaymentCompleted` hoặc `PaymentRefunded`/`BookingCancelled`), và có bộ `reconcile_pending_events()` chạy nền mỗi 5 giây để xử lý các sự kiện đến sai thứ tự.
- **Truy vấn Báo cáo & Rebuild:** `api/v1/reports.py` xác thực quyền `ADMIN` trực tiếp qua `Identity` `/api/v1/auth/verify`, giới hạn khoảng ngày truy vấn tối đa `90` ngày UTC (`from <= to`), cung cấp các API `/dashboard`, `/revenue` (`day|route|airline`), `/load-factor`, `/snapshots` và `/snapshots/rebuild` (đẩy tác vụ nền qua `analytics.snapshots.rebuild.queue`).

## 5.5 Triển khai Frontend (Web Client & Web Admin)

### 5.5.1 Web Client (`src/frontend/web-client`)

Ứng dụng *Web Client* được xây dựng bằng React 18, Vite 6, Zustand (4 store: `useAuthStore`, `useSearchStore`, `useBookingStore`, `useToastStore`) và Axios interceptor tự động gắn `X-Request-Id`, `X-CSRF-Token` và tự làm mới token khi gặp `401`. Các tính năng trọng tâm gồm: `FlightSearchWidget` trên `HomePage`, bộ lọc kết quả tại `FlightSearchPage`, sơ đồ thân máy bay `SeatMapFuselage` kèm `SeatLockCountdown` 5 phút tại `SeatSelectionPage`, modal thanh toán `PaymentQrModal` (liên kết checkout MoMo/Stripe, polling 3 giây kết hợp lắng nghe sự kiện Socket.IO `aero:notification`), màn hình vé điện tử QR (`qrcode`) tại `BookingResultPage` và tra cứu mã PNR ngay từ trang chủ.

### 5.5.2 Web Admin (`src/frontend/web-admin`)

Ứng dụng *Web Admin* phục vụ dưới đường dẫn `/admin/` (hoặc cổng host `:3001`) dành riêng cho tài khoản `ADMIN`, sử dụng `chart.js` và `react-chartjs-2` để vẽ biểu đồ đường doanh thu, biểu đồ tròn trạng thái booking và biểu đồ cột top chặng bay trên `DashboardPage`. Cung cấp đầy đủ các trang CRUD quản trị sân bay, hãng bay, máy bay, chuyến bay, người dùng, voucher, `tier_rules`, chiến dịch email, màn hình theo dõi trạng thái từng bước Saga (`BookingsPage`) cùng thao tác hoàn tiền, và trang báo cáo (`ReportsPage`).

## 5.6 Triển khai Hệ thống Giám sát (Observability)

Hệ thống tích hợp đồng bộ ngăn xếp giám sát trong `infrastructure/docker-compose.yml`, `infrastructure/prometheus/` và `infrastructure/grafana/`:

- **Thu thập Metrics:** Cả 6 microservice backend đều mở endpoint `/metrics` (hoặc `/actuator/prometheus` ở Java), kết hợp `nginx-exporter` (`:9113`), `node-exporter` (`:9100`), `cadvisor` (`:8080`) và RabbitMQ exporter (`:15692`) cho **Prometheus** (`:9090`) thu thập mỗi 15 giây.
- **Cảnh báo tự động (`alert-rules.yml`):** Định nghĩa 5 luật cảnh báo gồm `AeroServiceDown` (critical, `up == 0` > 30s), `AeroHigh5xxErrorRatio` (warning, > 5% trong 2 phút), `AeroHighP95Latency` (warning, P95 > 1.0s), `AeroRabbitMQQueueDepthHigh` (> 100 message) và `AeroRabbitMQDeadLetterNonEmpty` (critical, có message vào `dead.letter.queue`). Cảnh báo được **Alertmanager** (`:9093`) gửi trực tiếp về hộp thư **Mailpit** (`:1025` / UI `:8025`).
- **Trực quan hóa Grafana (`:3000`):** Tự động nạp sẵn 3 dashboard trong thư mục `AERO_SOA`: *Microservices Overview*, *RabbitMQ & Saga Messaging* và *Infrastructure & Containers*.

## 5.7 Minh họa giao diện và Kết quả vận hành

Các vị trí minh họa giao diện và trạng thái vận hành của hệ thống được bố trí theo từng nhóm màn hình dưới đây (hiện gắn sẵn ảnh giữ chỗ trong `images/5/` để thay thế bằng ảnh chụp thực tế khi chạy Docker Compose):

- **Nhóm giao diện *Web Client*:** gồm trang chủ (**Hình 5.1**), kết quả tìm kiếm (**Hình 5.2**), sơ đồ ghế và bộ đếm ngược (**Hình 5.3**), trang hành khách, voucher và thanh toán MoMo/Stripe (**Hình 5.4**), kết quả đặt chỗ cùng vé điện tử QR (**Hình 5.5**) và trang hồ sơ, điểm thưởng Loyalty (**Hình 5.6**).
- **Nhóm giao diện *Web Admin*:** gồm bảng điều khiển biểu đồ (**Hình 5.7**) và màn hình quản lý chuyến bay, trạng thái Saga (**Hình 5.8**).
- **Nhóm hạ tầng và giám sát:** gồm RabbitMQ Management (**Hình 5.9**), Mailpit E-ticket PDF (**Hình 5.10**), Grafana Dashboard (**Hình 5.11**), Swagger UI (**Hình 5.12**), trạng thái container Docker Compose và Health/Readiness (**Hình 5.13**) cùng Prometheus Targets và Alert Rules (**Hình 5.14**).

![Hình 5.1: Giao diện Trang chủ và Tìm kiếm chuyến bay (Web Client)](images/5/fig-5-1-web-client-home.png)

*Hình 5.1: Giao diện Trang chủ và Tìm kiếm chuyến bay (Web Client) [SCREENSHOT].*

![Hình 5.2: Giao diện Danh sách kết quả tìm kiếm và Lọc chuyến bay](images/5/fig-5-2-flight-search.png)

*Hình 5.2: Giao diện Danh sách kết quả tìm kiếm và Lọc chuyến bay [SCREENSHOT].*

![Hình 5.3: Giao diện Chọn ghế ngồi tương tác và Đồng hồ đếm ngược giữ ghế](images/5/fig-5-3-seat-map.png)

*Hình 5.3: Giao diện Chọn ghế ngồi tương tác và Đồng hồ đếm ngược giữ ghế [SCREENSHOT].*

![Hình 5.4: Giao diện Nhập thông tin hành khách, Áp dụng voucher và Thanh toán](images/5/fig-5-4-payment-checkout.png)

*Hình 5.4: Giao diện Nhập thông tin hành khách, Áp dụng voucher và Thanh toán [SCREENSHOT].*

![Hình 5.5: Giao diện Kết quả đặt vé, Mã PNR và Vé điện tử QR Code](images/5/fig-5-5-booking-result-eticket.png)

*Hình 5.5: Giao diện Kết quả đặt vé, Mã PNR và Vé điện tử QR Code [SCREENSHOT].*

![Hình 5.6: Giao diện Hồ sơ cá nhân, Lịch sử đặt vé và Ví điểm thưởng Loyalty](images/5/fig-5-6-profile-loyalty.png)

*Hình 5.6: Giao diện Hồ sơ cá nhân, Lịch sử đặt vé và Ví điểm thưởng Loyalty [SCREENSHOT].*

![Hình 5.7: Giao diện Bảng điều khiển Quản trị (Web Admin Dashboard)](images/5/fig-5-7-web-admin-dashboard.png)

*Hình 5.7: Giao diện Bảng điều khiển Quản trị (Web Admin Dashboard) [SCREENSHOT].*

![Hình 5.8: Giao diện Quản lý Chuyến bay và Trạng thái Saga Bookings (Web Admin)](images/5/fig-5-8-web-admin-saga-flights.png)

*Hình 5.8: Giao diện Quản lý Chuyến bay và Trạng thái Saga Bookings (Web Admin) [SCREENSHOT].*

![Hình 5.9: Giao diện RabbitMQ Management hiển thị Exchanges, Queues và DLQ](images/5/fig-5-9-rabbitmq-management.png)

*Hình 5.9: Giao diện RabbitMQ Management hiển thị Exchanges, Queues và DLQ [SCREENSHOT].*

![Hình 5.10: Giao diện Mailpit hiển thị Email vé điện tử PDF đính kèm](images/5/fig-5-10-mailpit-eticket.png)

*Hình 5.10: Giao diện Mailpit hiển thị Email vé điện tử PDF đính kèm [SCREENSHOT].*

![Hình 5.11: Giao diện Grafana Dashboard giám sát Microservices và RabbitMQ](images/5/fig-5-11-grafana-dashboard.png)

*Hình 5.11: Giao diện Grafana Dashboard giám sát Microservices và RabbitMQ [SCREENSHOT].*

![Hình 5.12: Giao diện Swagger UI (`/docs/`) tổng hợp đặc tả OpenAPI](images/5/fig-5-12-swagger-ui.png)

*Hình 5.12: Giao diện Swagger UI (`/docs/`) tổng hợp đặc tả OpenAPI [SCREENSHOT].*

![Hình 5.13: Trạng thái vận hành container Docker Compose và kiểm tra Health/Readiness](images/5/fig-5-13-docker-compose-health.png)

*Hình 5.13: Trạng thái vận hành container Docker Compose và kiểm tra Health/Readiness [SCREENSHOT].*

![Hình 5.14: Giao diện Prometheus Targets và trạng thái Alert Rules](images/5/fig-5-14-prometheus-alerts.png)

*Hình 5.14: Giao diện Prometheus Targets và trạng thái Alert Rules [SCREENSHOT].*

## 5.8 Các khó khăn kỹ thuật và Giải pháp khắc phục

Trong quá trình cài đặt và tích hợp các dịch vụ trên Docker, một số sự cố kỹ thuật phát sinh đã được xử lý và tổng hợp tại Bảng 5.2.

| Vấn đề kỹ thuật phát sinh | Nguyên nhân gốc rễ | Giải pháp đã áp dụng trong mã nguồn / cấu hình |
| --- | --- | --- |
| Lỗi phân quyền PostgreSQL (`SQLSTATE 42501`) khi `flight-catalog` chạy GORM `AutoMigrate()` | Script `01_flight_db.sql` chạy bằng superuser `postgres` nên bảng/enum tạo ra thuộc sở hữu `postgres` thay vì `flight_user` | Cập nhật `infrastructure/init-db/99_grant_permissions.sh` chuyển quyền `OWNER TO` cho `SCHEMA public`, toàn bộ bảng, sequence và enum về đúng user từng service |
| Lỗi `SanitizeLogProcessor` gây tràn RAM (`~63 MB`) & sai target container trên Payment Service | Log context serialize cả object lớn khi chạy artisan/worker và `payment-worker` từng chạy dưới user `root` với sai đường dẫn Nginx root | Chuẩn hóa `SanitizeLogProcessor.php` + `SensitiveDataMasker`, tách multi-stage `payment-fpm`/`payment-nginx`/`payment-worker`, đồng bộ port `8083` và root `/var/www/payment/public` |
| Xung đột `jlink` và Spring Boot 3.3 layered JAR trong `booking-seat` | `builder` khác kiến trúc thư viện với Alpine `musl`, thiếu `java.desktop` cho `PropertyEditorSupport` và `JarLauncher` bị thay thế ở Spring Boot 3.3 | Thống nhất `eclipse-temurin:21-jdk-alpine`, thêm `gcompat`/`libstdc++` cho `protoc`, giữ `java.desktop` trong `jlink` và dùng `ENTRYPOINT ["java", "-jar", "application.jar"]` |
| Lỗi kế thừa `proxy_set_header` và trùng `location` tại Nginx API Gateway | Trong Nginx, khai báo `proxy_set_header` ở cấp `location` ghi đè toàn bộ block ở cấp cha; đồng thời từng trùng `location = /api/v1/airports` | Tách cấu hình chuẩn vào `proxy_params.conf` để `include` nhất quán, thêm `/_auth_verify_admin` cho Prometheus/Grafana và xóa block trùng lặp |
| Lỗi BuildKit cache Go module (`emptyGoModHash`) và `npm install` trên Frontend | BuildKit cache chung giữ file `.mod` rỗng cho Go; `npm install` trên registry kéo phiên bản `oxlint@1.94.0` gặp `404` | Cô lập cache mount `id=aero-flight-go-mod` kèm bước dọn file rỗng; chuyển Dockerfile frontend sang `npm ci --no-audit --no-fund` theo `package-lock.json` |
| Lỗi `BookingExpiryScheduler` crash do dữ liệu seed MongoDB thiếu đồng bộ | Tài liệu seed MongoDB thiếu/lệch trường `seatLockOwner` và thiếu index hỗ trợ truy vấn quét | Bổ sung `004_booking_saga_mongo_indexes.js` và chuẩn hóa xử lý trường `seatLockOwner` trong `BookingSagaOrchestrator` |

*Bảng 5.2: Các vấn đề kỹ thuật phát sinh và giải pháp khắc phục.*

\newpage

# CHƯƠNG 6 — KIỂM THỬ VÀ ĐÁNH GIÁ

## 6.1 Mục tiêu và Chiến lược kiểm thử

Chiến lược kiểm thử của AERO_SOA được thiết kế theo mô hình kim tự tháp nhiều tầng nhằm bảo đảm tính đúng đắn ở cả cấp độ đơn vị dịch vụ lẫn giao dịch phân tán liên dịch vụ:

1. **Kiểm thử Đơn vị và Tích hợp nội bộ (Unit & Service Integration Tests):** Nằm trực tiếp trong từng microservice (`go test`, `JUnit 5 / Mockito / Testcontainers`, `PHPUnit`, `Pytest`, `Node.js node:test / Supertest`, `Vitest`), tập trung vào quy tắc nghiệp vụ, tiền tệ chính xác, xác thực HMAC, lua script khóa ghế và xử lý message idempotent.
2. **Kiểm thử Cô lập theo Dịch vụ (Tầng 1 — L1 Isolated Service, `test-new/1-isolated-service/`):** Kiểm tra từng nhóm API công khai/quản trị qua API Gateway, bao gồm phân quyền RBAC (`401`/`403`), kiểm tra đầu vào (`400`/`422`) và phát hiện xung đột (`409`).
3. **Kiểm thử Hợp đồng và Lược đồ (Tầng 2 — L2 Contract, `test-new/2-contract/`):** Xác minh Response Envelope thống nhất, mã `requestId`, các trường dữ liệu bắt buộc và kiểu dữ liệu chuẩn theo `shared/contracts/*.yaml`.
4. **Kiểm thử Toàn trình Liên dịch vụ (Tầng 3 — L3 End-to-End Saga, `test-new/3-end-to-end/`):** Kiểm thử kịch bản đặt vé thành công (Happy Path -> `PaymentCompleted` -> `TicketIssued`) và kịch bản thất bại kích hoạt bồi hoàn (Compensation -> `PaymentFailed` -> nhả khóa ghế trở về `AVAILABLE`).
5. **Kiểm thử Tải và Tranh chấp đồng thời (Concurrency & Benchmark):** Kiểm chứng khả năng chống overbooking với 500 yêu cầu đồng thời (`BookingDockerIntegrationTest.java`) và hiệu năng truy vấn CQRS trên 10.000 chuyến bay (`test_reports.py`).

## 6.2 Môi trường kiểm thử và Bộ dữ liệu

Hệ thống kiểm thử API được định nghĩa đồng bộ trong `test-new/AERO_SOA.postman_environment.json`, `test-new/docker-compose.tests.yml` và các tập dữ liệu khởi tạo mẫu trong `infrastructure/seed-data/` (gồm tài khoản mẫu `admin@aero.vn` / `Admin@123456` và `passenger@aero.vn` / `Passenger@123456`, dữ liệu sân bay `HAN`, `SGN`, `DAD`, chuyến bay `VN123` và chuỗi dữ liệu Analytics). Các kịch bản thanh toán tự động trong môi trường cục bộ sử dụng endpoint mô phỏng nội bộ `/api/v1/payments/mock-simulate` (chỉ bật khi `APP_ENV` là `local`/`testing`).

## 6.3 Kết quả kiểm thử và xác minh

Kết quả xác minh trực tiếp cấu trúc bộ kiểm thử Postman và unit test độc lập cùng phạm vi thực thi trong môi trường container Docker của từng dịch vụ được tổng hợp tại Bảng 6.1.

| Thành phần | Bộ kiểm thử hiện có trong Repo | Trạng thái xác minh hiện tại | Phạm vi kiểm chứng chính |
| --- | --- | --- | --- |
| **Postman Contract Matrix** (`test-new/`) | `validate-postman.js` + 8 collection (168 requests) | **PASS** (`Validated 8 Postman v2.1 collections, 168 requests, environment and matrix`) | Xác nhận tính hợp lệ cấu trúc L1/L2/L3; thực thi live qua Newman trên cụm Docker |
| **Flight Catalog** (`go test`) | 5 file test (`money_test.go`, `publisher_test.go`, `flight_grpc_server_test.go`, `scheduler_test.go`, `service_test.go`) | **PASS (8/8 unit tests)** trên 5 package | Kiểm thử tiền tệ chính xác, gRPC `VerifyFlightStatus`, cache invalidation, outbox lease và scheduler |
| **Booking & Seat** (`booking-seat`) | 20 file Java test (gồm `BookingSagaOrchestratorTest`, `SeatServiceTest`, `BookingDockerIntegrationTest` 500 luồng...) | Chạy trong môi trường JDK 21 / Docker (`mvn test`) | Kiểm thử máy trạng thái Saga, khóa Lua 500 luồng tranh chấp, Outbox/Inbox và `BookingExpiryScheduler` |
| **Payment** (`payment`) | 15 file PHPUnit (`Feature/` và `Unit/`) | Chạy trong container `payment-fpm` (`php artisan test`) | Kiểm thử MoMo/Stripe HMAC, Idempotency Redis 24h, Outbox, Refund và `ReconciliationService` |
| **Loyalty & Voucher** (`loyalty-voucher`) | 6 file Pytest (`conftest.py`, `test_tier_rules.py`, `test_loyalty_service.py`, `test_phase4_loyalty.py`, `test_vouchers.py`, `test_concurrency_real.py`) | Chạy trong container Docker (`pytest`) | Kiểm thử thăng hạng, `WELCOME10`, cộng điểm `FlightCompleted`, `ApplyVoucher`/`RestoreVoucher` và concurrency |
| **Identity & Notification** (`identity-notification-service`) | 14 file test (`node:test` + Supertest + Socket.IO + E2E) | Chạy trong container / Node với dependencies (`npm test`) | Kiểm thử JWT RS256, Google PKCE, CSRF, RBAC, PDF E-ticket, Socket.IO và retry 3 tầng/DLQ |
| **Analytics & Reporting** (`analytics-reporting`) | 4 file Pytest (`test_health.py`, `test_reports_unit.py`, `test_compensation_events.py`, `test_reports.py`) | Chạy trong container Docker (`pytest`) | Kiểm thử CQRS projection, hoàn tiền âm, lọc 90 ngày UTC và benchmark 10.000 chuyến bay |
| **Web Client** (`web-client`) | Vitest + React Testing Library (`PaymentBookingPage.test.jsx`) | Chạy với Node `node_modules` (`npm test -- --run`) | Kiểm thử lọc sự kiện `TicketIssued` qua Socket.IO và modal thanh toán Stripe/MoMo |

*Bảng 6.1: Danh mục bộ kiểm thử và kết quả xác minh.*

Ảnh chụp kết quả thực thi bộ kiểm thử Newman E2E (168 kịch bản) và bộ kiểm thử đơn vị/tích hợp backend trong cụm Docker sau khi khởi động `docker compose up -d --wait` được bố trí minh họa tại **Hình 6.1** và **Hình 6.2** (hiện gắn sẵn ảnh giữ chỗ trong `images/6/` để thay bằng ảnh kết quả thực tế khi nghiệm thu).

![Hình 6.1: Kết quả thực thi bộ kiểm thử hợp đồng và E2E Newman/Postman trên Docker](images/6/fig-6-1-newman-e2e-results.png)

*Hình 6.1: Kết quả thực thi bộ kiểm thử hợp đồng và E2E Newman/Postman trên Docker [SCREENSHOT].*

![Hình 6.2: Kết quả kiểm thử Unit/Integration backend trong môi trường Docker](images/6/fig-6-2-backend-test-results.png)

*Hình 6.2: Kết quả kiểm thử Unit/Integration backend trong môi trường Docker [SCREENSHOT].*

## 6.4 Tổng hợp mức độ đáp ứng yêu cầu hệ thống

Tổng hợp mức độ đáp ứng toàn bộ **32 Yêu cầu Chức năng (FR)** và **15 Yêu cầu Phi chức năng (NFR)** theo các thành phần kiến trúc của hệ thống được trình bày tại Bảng 6.2.

| Phân hệ / Nhóm yêu cầu | Phạm vi mã yêu cầu | Thành phần đáp ứng chính | Đánh giá tổng quát |
| --- | --- | --- | --- |
| Xác thực, Hồ sơ & RBAC | `FR-AUTH-01..05` | `identity-notification-service`, `api-gateway` | Đáp ứng đầy đủ đăng ký/đăng nhập Local, Google OAuth2 PKCE, RS256 cookies, CSRF và RBAC |
| Danh mục Hàng không | `FR-CAT-01..05` | `flight-catalog` (HTTP + gRPC + Outbox) | Đáp ứng CRUD hạ tầng bay, vòng đời chuyến bay, tìm kiếm Redis cache và khóa `FlightDeparted` |
| Đặt chỗ, Giữ ghế & Xuất vé | `FR-BOOK-01..05` | `booking-seat` (Orchestrator + Redisson + PG CAS) | Đáp ứng khóa ghế `300s`, Saga booking, xuất vé 1-1 PNR/QR và scheduler thu hồi hết hạn |
| Thanh toán & Hoàn tiền | `FR-PAY-01..05` | `payment` (`fpm`, `worker`, `scheduler`) | Đáp ứng cố định giá server, `Idempotency-Key`, Webhook HMAC MoMo/Stripe, hoàn tiền và đối soát |
| Khách hàng thân thiết & Voucher | `FR-LOY-01..07` | `loyalty-voucher` (FastAPI + PG + MongoDB) | Đáp ứng cấu hình `tier_rules`, voucher chào mừng, đổi/áp dụng/hoàn voucher, cộng điểm hậu kỳ |
| Thông báo | `FR-NOTI-01..04` | `identity-notification-service` (SMTP + Socket.IO) | Đáp ứng email kích hoạt, OTP thanh toán, gửi PDF vé điện tử tiếng Việt, chiến dịch và retry/DLQ |
| Báo cáo & Thống kê CQRS | `FR-REP-01` | `analytics-reporting`, `web-admin` | Đáp ứng Read Model `reporting_mongo` đồng bộ từ RabbitMQ và API thống kê cho Admin |
| Yêu cầu Phi chức năng | `NFR-PERF`, `NFR-SEC`, `NFR-AVAIL` (`15` mã) | Toàn hệ thống + Prometheus/Grafana/Nginx | Đáp ứng cơ chế khóa đồng thời, bảo mật đa tầng, Outbox/Inbox, tự phục hồi Saga và giám sát |

*Bảng 6.2: Thống kê mức độ đáp ứng yêu cầu theo từng phân hệ.*

## 6.5 Đánh giá tổng thể

Hệ thống AERO_SOA đã hoàn thiện kiến trúc gồm 6 microservice đa ngôn ngữ giao tiếp qua Nginx Gateway, gRPC, RabbitMQ Topic Exchange và mô hình Polyglot Persistence trong Docker Compose. Các cơ chế xử lý đồng thời và giao dịch phân tán trọng tâm (Saga Orchestration, khóa ghế Redis Lua kết hợp Optimistic Locking, Payment Idempotency và giám sát Prometheus/Grafana) đều đã được cài đặt, đóng gói container và gắn với các bộ kiểm thử đơn vị, hợp đồng Postman.

\newpage

# CHƯƠNG 7 — KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 7.1 Kết quả đạt được

Đề tài **AERO_SOA — Hệ thống Đặt vé Máy bay và Khách hàng Thân thiết** đã đạt được các kết quả chính sau:

1. **Bộ đặc tả và hợp đồng tích hợp:** Xây dựng đặc tả yêu cầu hệ thống, thiết kế CSDL Polyglot, hợp đồng REST/gRPC/Event (`shared/contracts/`), luồng giao dịch Saga và 17 sơ đồ thiết kế kiến trúc.
2. **Kiến trúc Microservices đa ngôn ngữ:** Triển khai 6 backend service (`Go/Gin`, `Java 21/Spring Boot 3`, `PHP 8.2/Laravel 12`, 2 service `Python/FastAPI`, `Node.js/Express + Socket.IO`), *Nginx API Gateway* và 2 giao diện *React/Vite* (*Web Client*, *Web Admin*).
3. **Xử lý giao dịch và tranh chấp phân tán:** Cài đặt cơ chế **Saga Orchestration** kèm **Transactional Outbox/Inbox**, khóa ghế hai lớp bằng **Redis Lua Script (`300s`) + PostgreSQL Optimistic Locking**, thanh toán idempotent `24h` có xác thực HMAC MoMo/Stripe, tích điểm hậu kỳ sau `FlightCompleted` và mô hình đọc/ghi **CQRS** trên MongoDB.
4. **Đóng gói triển khai và giám sát:** Xây dựng multi-stage Dockerfiles cho từng runtime (Go `66.2 MB`, Java `310 MB`, PHP `183 MB`, React `75–103 MB`), script khởi tạo phân quyền 5 DB PostgreSQL + 5 DB MongoDB, cùng hệ thống Prometheus, Grafana (3 dashboards), Alertmanager, Mailpit và profile `ngrok`.

## 7.2 Mức độ đáp ứng mục tiêu

Đối chiếu với mục tiêu đề ra ở Chương 1, hệ thống đã bao phủ về mặt thiết kế kiến trúc, đóng gói container và cài đặt nghiệp vụ cho **47 yêu cầu** (`32 FR` và `15 NFR`). Bên cạnh đó, bộ 168 kịch bản kiểm thử hợp đồng Postman (L1/L2/L3) và các unit/integration test tại từng dịch vụ đã được xây dựng để kiểm chứng khi vận hành trên cụm Docker.

## 7.3 Hạn chế của đề tài

Do giới hạn về thời gian và phạm vi triển khai đồ án môn học trên hạ tầng cục bộ, hệ thống chủ yếu vận hành trên môi trường Sandbox thanh toán (MoMo Test / Stripe Test Mode), hộp thư kiểm thử Mailpit và mạng nội bộ Docker Compose; các tích hợp hạ tầng thương mại thực tế (cổng SMS viễn thông, hệ thống GDS hàng không, chứng chỉ mTLS nội bộ và kiểm thử tải quy mô lớn) sẽ được đặt làm trọng tâm cho giai đoạn phát triển tiếp theo.

## 7.4 Hướng phát triển thực tế

Để mở rộng và nâng cấp hệ thống AERO_SOA hướng tới môi trường vận hành thực tế (*production*), nhóm đề xuất các hạng mục cải tiến sau:

1. **Mở rộng kênh thông báo và tự động hóa chiến dịch:** Tích hợp thêm nhà cung cấp SMS gateway cho OTP thanh toán bên cạnh kênh Email và bổ sung bộ lập lịch nền tự động kích hoạt các chiến dịch email theo đúng mốc `scheduledAt`.
2. **Hoàn thiện Transactional Outbox cho `loyalty-voucher-service`:** Đồng bộ hóa toàn bộ thao tác biến động voucher (`ApplyVoucher`, `RestoreVoucher`, đổi điểm) qua mô hình Transactional Outbox nhằm nâng cao mức độ nhất quán khi broker gián đoạn.
3. **Bổ sung kiểm thử tải `k6` và đường ống CI/CD:** Xây dựng bộ kịch bản đo tải `k6` (`load-test.js`) đánh giá trực tiếp thông lượng hệ thống và ngưỡng P95, đồng thời cấu hình GitHub Actions tự động hóa kiểm tra lint, build multi-stage Docker và chạy bộ test E2E.
4. **Nâng cấp bảo mật và triển khai đám mây (Kubernetes & mTLS):** Đóng gói triển khai lên Kubernetes (Helm charts) kết hợp Service Mesh (Istio/Linkerd) để bật mã hóa mTLS tự động giữa các microservice và tự động co giãn (*Horizontal Pod Autoscaler*) theo tải thực tế.

\newpage

# TÀI LIỆU THAM KHẢO

*(Trình bày theo chuẩn trích dẫn IEEE)*

[1] S. Newman, *Building Microservices: Designing Fine-Grained Systems*, 2nd ed. Sebastopol, CA, USA: O'Reilly Media, 2021.

[2] J. Lewis and M. Fowler, "Microservices: a definition of this new architectural term," *martinfowler.com*, Mar. 25, 2014. [Online]. Available: https://martinfowler.com/articles/microservices.html

[3] E. Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software*. Boston, MA, USA: Addison-Wesley Professional, 2003.

[4] C. Richardson, *Microservices Patterns: With Examples in Java*. Shelter Island, NY, USA: Manning Publications, 2018.

[5] gRPC Authors, "gRPC Documentation: A High Performance, Open Source Universal RPC Framework," 2026. [Online]. Available: https://grpc.io/docs/

[6] Broadcom Inc., "RabbitMQ Documentation: AMQP 0-9-1 Model, Publisher Confirms and Dead Letter Exchanges," 2026. [Online]. Available: https://www.rabbitmq.com/docs

[7] H. Garcia-Molina and K. Salem, "Sagas," in *Proc. ACM SIGMOD Int. Conf. Management of Data*, San Francisco, CA, USA, May 1987, pp. 249–259, doi: 10.1145/38713.38742.

[8] M. Jones, J. Bradley, and N. Sakimura, "JSON Web Token (JWT)," Internet Engineering Task Force (IETF), RFC 7519, May 2015. [Online]. Available: https://datatracker.ietf.org/doc/html/rfc7519

[9] D. Hardt, "The OAuth 2.0 Authorization Framework," Internet Engineering Task Force (IETF), RFC 6749, Oct. 2012. [Online]. Available: https://datatracker.ietf.org/doc/html/rfc6749

[10] N. Sakimura, J. Bradley, and N. Agarwal, "Proof Key for Code Exchange by OAuth Public Clients," Internet Engineering Task Force (IETF), RFC 7636, Sep. 2015. [Online]. Available: https://datatracker.ietf.org/doc/html/rfc7636

[11] Prometheus Authors, "Prometheus: Monitoring System and Time Series Database Documentation," 2026. [Online]. Available: https://prometheus.io/docs/introduction/overview/

[12] Grafana Labs, "Grafana: Observability Dashboards and Provisioning Documentation," 2026. [Online]. Available: https://grafana.com/docs/grafana/latest/

[13] Redis Ltd., "Distributed Locks with Redis (Redlock) and Lua Scripting," *Redis Documentation*, 2026. [Online]. Available: https://redis.io/docs/latest/develop/use/patterns/distributed-locks/

[14] The PostgreSQL Global Development Group, "PostgreSQL 15 Documentation: Concurrency Control and Row-Level Locks," 2026. [Online]. Available: https://www.postgresql.org/docs/15/mvcc.html

[15] MongoDB Inc., "MongoDB 6.0 Manual: Atomicity, Indexes and Read Models," 2026. [Online]. Available: https://www.mongodb.com/docs/v6.0/

[16] NGINX, Inc., "NGINX Reverse Proxy, auth_request and Rate Limiting Documentation," 2026. [Online]. Available: https://nginx.org/en/docs/

[17] Stripe Inc., "Stripe Checkout Sessions, Webhooks Signature Verification and Idempotent Requests," *Stripe API Documentation*, 2026. [Online]. Available: https://docs.stripe.com/api

[18] MoMo Payment Gateway, "MoMo Payment API v2 Specification (CaptureWallet, IPN & Refund HMAC-SHA256)," *MoMo Developers*, 2026. [Online]. Available: https://developers.momo.vn/

\newpage

# PHỤ LỤC

## Phụ lục A — Danh mục API Endpoints

Bảng A.1 tổng hợp các nhóm API công khai (`/api/v1/*`) và nội bộ thực tế đã cài đặt trong mã nguồn 6 microservice.

| Service | Method & Endpoint | Quyền hạn | Ghi chú thực tế |
| --- | --- | --- | --- |
| **Gateway** | `GET /health`, `GET /ready`, `GET /docs/` | Public | Healthcheck, kiểm TCP upstreams, Swagger UI |
| **Identity** | `POST /api/v1/auth/register`, `/verify-email`, `/login`, `/google`, `/refresh`, `/logout` | Public / Cookie | OAuth hỗ trợ cả `GET /google` redirect PKCE & `POST /google` |
| **Identity** | `GET /api/v1/auth/verify`, `/verify/admin` | Internal / Gateway | Dùng cho Nginx `auth_request` và Python AuthMiddleware |
| **Identity** | `GET|PATCH /api/v1/users/me`, `POST /change-password`, `/change-email`, `/verify-email-change` | `PASSENGER`/`ADMIN` | Đổi email dùng OTP 6 số (Redis TTL 300s) |
| **Identity** | `GET /api/v1/users`, `GET /:id`, `PATCH /:id/role`, `PATCH /:id/status`, `DELETE /:id` | `ADMIN` | Soft delete, không cho phép tự gán `ADMIN` qua `/role` |
| **Identity** | `GET /api/v1/notifications`, `GET /:id`, `GET|POST /campaigns`, `POST /campaigns/:id/send` | Bearer / `ADMIN` | Notification ID dùng `ObjectId`; chiến dịch hỗ trợ `EMAIL` |
| **Flight** | `GET /api/v1/flights/search`, `GET /flights/:id`, `GET /flights/:id/availability` | Public | Redis cache `90s` + lọc ghế trống từ Booking |
| **Flight** | CRUD `/api/v1/airports`, `/airlines`, `/planes`, `/flights` + `PATCH /*/status` | `ADMIN` *(GET airports Public)* | Soft delete; phát Outbox khi tạo và đổi trạng thái chuyến bay |
| **Flight (gRPC)** | `VerifyFlightStatus`, `GetFlightSeats` (`:50051`) | Internal Secret | `x-internal-service` + `x-internal-secret` |
| **Booking** | `GET /api/v1/flights/{id}/seats`, `POST /api/v1/seats/locks`, `DELETE /api/v1/seats/locks/{lockId}` | Public / `PASSENGER` | Khóa ghế Redis Lua `300s` + PostgreSQL CAS |
| **Booking** | `POST /api/v1/bookings`, `POST /bookings/initiate`, `GET /bookings`, `GET /{id}`, `/{id}/status`, `POST /{id}/cancel` | Bearer / Owner / `ADMIN` | `/initiate` gộp lock ghế + tạo booking + chạy Saga |
| **Booking** | `GET /api/v1/tickets`, `GET /tickets/{id}`, `GET /tickets/pnr/{pnrCode}` | Bearer / Owner / `ADMIN` | Trả kèm chuỗi QR đã ký HMAC |
| **Booking (Internal)** | `GET /internal/v1/flights/{id}/{confirmed-bookings,affected-passengers,used-tickets}`, `/internal/v1/bookings/{id}` | Internal Secret | Phục vụ Flight, Identity và Loyalty |
| **Payment** | `POST /api/v1/payments`, `/create-url`, `GET /payments/{id}`, `GET /bookings/{id}/payment`, `POST /{id}/cancel`, `/{id}/refund` | Bearer / `ADMIN` | Bắt buộc `Idempotency-Key` (16–100 ký tự) khi tạo mới |
| **Payment** | `POST /api/v1/payments/momo-ipn`, `/stripe-webhook`, `/providers/{provider}/callback` | Provider HMAC | Xác thực `Stripe-Signature` hoặc MoMo HMAC + tolerance `300s` |
| **Payment (Admin/Internal)** | `GET /api/v1/admin/payments/summary`, `POST /admin/payments/reconcile`, `GET /internal/payments/verify-reference/{ref}` | `ADMIN` / Internal Secret | Đối soát & thống kê dòng tiền |
| **Loyalty** | `GET /api/v1/loyalty/me`, `/me/history`, `GET /users/{id}`, `POST /users/{id}/adjustments` | Bearer / `ADMIN` | Lịch sử append-only trên MongoDB |
| **Loyalty** | `GET /api/v1/vouchers`, `/me`, `/{id}`, `POST /validate`, `/{id}/redeem`, `POST|PATCH|DELETE` quản trị, `POST /apply`, `/{id}/restore`, `GET /internal/members/by-tiers` | Bearer / `ADMIN` / Internal | `/apply` và `/restore` chỉ nhận Internal Secret |
| **Loyalty** | `GET|POST|PATCH|DELETE /api/v1/tier-rules` + `PATCH /{id}/status` | Public (`GET`) / `ADMIN` | Cấu hình động ngưỡng `SILVER`, `GOLD`, `DIAMOND` |
| **Analytics** | `GET /api/v1/reports/{dashboard,revenue,load-factor,snapshots}`, `POST /snapshots/rebuild` | `ADMIN` | Đọc từ `reporting_mongo`; giới hạn tối đa 90 ngày UTC |

*Bảng A.1: Danh mục API Endpoints công khai và nội bộ đã triển khai.*

## Phụ lục B — Danh mục Bảng PostgreSQL, Collection MongoDB và Khóa Redis

Bảng B.1 liệt kê các bảng PostgreSQL và quan hệ sở hữu theo từng database vật lý.

| Database PostgreSQL | Danh sách bảng | Khóa ngoại nội bộ / Ràng buộc nổi bật |
| --- | --- | --- |
| `identity_db` | `users` | Unique active `email`, `google_id`; enum `user_role`, `user_status`; `identity_document_encrypted` |
| `flight_db` | `airports`, `airlines`, `planes`, `flights`, `flight_outbox_events`, `flight_inbox_events` | `planes.airline_id -> airlines`, `flights -> airlines/planes/airports`; `CHECK (arrival_time > departure_time)` |
| `booking_db` | `seats`, `bookings`, `tickets`, `booking_outbox_messages`, `booking_inbox_messages` | `tickets -> bookings/seats`; partial unique `uq_tickets_seat_active` (`status <> 'VOIDED'`); `seats.version` |
| `payment_db` | `payments`, `payment_transactions`, `refunds`, `outbox_events` | `payment_transactions.payment_id -> payments`; `refunds.payment_id -> payments` (1-1 unique) |
| `loyalty_db` | `loyalty_members`, `tier_rules`, `vouchers`, `vouchers_members`, `loyalty_command_receipts` | `vouchers_members.voucher_id -> vouchers`; `CHECK (points_balance >= 0)` |

*Bảng B.1: Danh mục bảng PostgreSQL và quan hệ sở hữu.*

Bảng B.2 tổng hợp các collection MongoDB và quy ước khóa Redis đang hoạt động thực tế.

| Nền tảng | Database / Tiền tố | Collection / Khóa | Mục đích và Chính sách tồn tại |
| --- | --- | --- | --- |
| **MongoDB** | `identity_mongo` | `notification_logs`, `notification_campaigns`, `activity_logs` | Nhật ký gửi thông báo (unique `event_id+channel`), chiến dịch, lịch sử thao tác |
| **MongoDB** | `booking_mongo` | `saga_instance_states` | Lưu trạng thái phục hồi Saga Orchestrator (`_id = sagaId`, `@Version`) |
| **MongoDB** | `loyalty_mongo` | `loyalty_transaction_history`, `processed_commands`, `voucher_audit_trail`, `loyalty_flight_events` | Sổ cái điểm bất biến, idempotency Saga voucher, trạng thái `FlightCompleted` |
| **MongoDB** | `reporting_mongo` | `daily_revenue`, `flight_occupancy`, `flight_dimensions`, `route_popularity`, `processed_events`, `report_snapshots` | Read Model CQRS phục vụ báo cáo tổng hợp và rebuild |
| **Redis** | `token:*`, `payment:otp:*` | `token:refresh:{user}:{id}`, `token:blacklist:{jti}`, `token:oauth:google:{state}`, `payment:otp:{id}` | Quản lý phiên JWT RS256, PKCE state (`600s`), OTP hash (`<=300s`) |
| **Redis** | `flight:search:*` | `flight:search:{ORIGIN}:{DEST}:{DATE}` | Cache-Aside danh mục chuyến bay (`90s`) |
| **Redis** | `lock:seat:*`, `lock:owner:*` | `lock:seat:{flightId}:{seatNumber}`, `lock:owner:{lockId}` | Khóa ghế phân tán Lua nguyên tử (`300s`) |
| **Redis** | `idempotency:payment:*` | `idempotency:payment:{key}`, `idempotency:payment:payment:saga:{id}` | Chống lặp thanh toán (`86400s`) |

*Bảng B.2: Danh mục Collection MongoDB và khóa Redis.*

## Phụ lục C — Hướng dẫn Cài đặt và Vận hành

Các bước khởi chạy toàn bộ hệ thống AERO_SOA ở môi trường cục bộ sử dụng Docker Compose (yêu cầu Docker Compose v2.20.3+ và BuildKit bật sẵn):

```powershell
# 1. Tạo tệp biến môi trường từ mẫu
Copy-Item .env.example .env

# 2. Khởi chạy toàn bộ 16+ container (backend, frontend, gateway, DBs, broker, observability)
docker compose up -d --build --wait

# 3. Kiểm tra trạng thái sức khỏe gateway và danh sách container
docker compose --profile full ps
Invoke-RestMethod http://localhost/health
Invoke-RestMethod http://localhost/ready
```

Khi máy host đã có dịch vụ PostgreSQL (`5432`) hoặc MongoDB (`27017`), có thể đổi `POSTGRES_PUBLISHED_PORT=5433` và `MONGO_PUBLISHED_PORT=27018` trong `.env`. Để mở đường dẫn HTTPS công khai phục vụ kiểm thử Webhook/OAuth qua `ngrok`, chạy `docker compose --profile full --profile tunnel up -d ngrok` và cập nhật `AERO_PUBLIC_ORIGIN`, `MOMO_IPN_URL`, `GOOGLE_REDIRECT_URI`.

## Phụ lục D — Tóm tắt 168 Kịch bản Kiểm thử Postman Matrix

Toàn bộ danh sách 168 kịch bản kiểm thử API được định nghĩa trong `test-new/TEST_MATRIX.md` và xác thực cấu trúc hợp lệ qua `node test-new/scripts/validate-postman.js`, phân bổ theo 3 tầng như Bảng D.1.

| Tầng kiểm thử | Collection Postman | Số kịch bản | Phạm vi kiểm chứng chính |
| --- | --- | :---: | --- |
| **Tầng 1 — Isolated Service** | `01_Identity_Auth_Notification` (#1–33) | 33 | Health/ready, đăng ký/đăng nhập, OAuth error, refresh/logout, hồ sơ, RBAC users, campaigns |
| **Tầng 1 — Isolated Service** | `02_Flight_Catalog` (#34–71) | 38 | Tìm kiếm chuyến bay, availability, CRUD & status Sân bay, Hãng bay, Máy bay, Chuyến bay |
| **Tầng 1 — Isolated Service** | `03_Booking_Seat_Ticket` (#72–89) | 18 | Seat map, khóa/nhả ghế, xung đột `409`, tạo/hủy booking, tra cứu ticket theo PNR |
| **Tầng 1 — Isolated Service** | `04_Payment` (#90–105) | 16 | Tạo Stripe payment, replay & xung đột `Idempotency-Key`, hủy payment, refund RBAC, MoMo IPN |
| **Tầng 1 — Isolated Service** | `05_Loyalty_Voucher_Tier` (#106–129) | 24 | Số dư/lịch sử điểm, chặn điểm âm `422`, validate/redeem/CRUD/bulk voucher, tier rules |
| **Tầng 1 — Isolated Service** | `06_Analytics_Reporting` (#130–138) | 9 | Dashboard preset, doanh thu theo hãng, Load Factor, snapshots, rebuild `202`, RBAC `403`/`401` |
| **Tầng 2 — Contract & Schema** | `01_Contract_Schema_Validation` (#139–153) | 15 | Kiểm tra cấu trúc JSON schema & Response Envelope xuyên suốt 6 dịch vụ |
| **Tầng 3 — Cross-Service Saga** | `01_Saga_Cross_Service_Flows` (#154–168) | 15 | Full Happy Path (khóa ghế -> booking -> payment -> `TicketIssued`) và Compensation (payment fail -> nhả ghế) |
| **Tổng cộng** | **8 Collections** | **168** | **Kiểm tra cấu trúc: PASS; Thực thi live qua Newman: Chờ chạy trên Docker** |

*Bảng D.1: Tóm tắt phân bổ 168 kịch bản kiểm thử trong `test-new/TEST_MATRIX.md`.*
