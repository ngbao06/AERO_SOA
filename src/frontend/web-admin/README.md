# AERO Web Admin — Cổng Quản Trị Hệ Thống Hàng Không

Cổng quản trị web dành riêng cho Quản trị viên (Admin) và Điều hành viên trong hệ sinh thái vi dịch vụ **AERO_SOA** (Flight Booking & Loyalty System).

## 1. Công nghệ sử dụng (Tech Stack)

- **Framework:** React 18
- **Build tool:** Vite 6
- **Quản lý trạng thái (State Management):** Zustand
- **HTTP Client:** Axios (cấu hình interceptor unwrap response envelope, đính kèm `Bearer JWT` và `X-Request-Id`)
- **Icon Set:** Lucide React
- **Thiết kế giao diện (UI/UX & CSS):** Kế thừa và tham khảo trực tiếp hệ thống Design System từ `src/frontend/web-client` (Bảng màu Traveloka/AERO: Primary Blue `#0194F3`, Navy `#0C2340`, Accent Orange `#FF5E1F`, CSS Variables chuẩn hóa, thiết kế thẻ Card, Bảng dữ liệu DataTable phân trang, Hộp thoại Modal & Xác nhận ConfirmModal, Hệ thống thông báo Toast nổi).

---

## 2. Các phân hệ chức năng (Tuân thủ SRS.md & APIs.md)

| Phân hệ | Đường dẫn | Chức năng chính | APIs tích hợp |
|---|---|---|---|
| **Đăng nhập & Xác thực** | `/login` | Đăng nhập Local bằng email/mật khẩu, kiểm tra claim vai trò `ADMIN`. | `POST /api/v1/auth/login`, `GET /api/v1/users/me` |
| **Bảng điều khiển** | `/dashboard` | Thống kê doanh thu, số booking thành công, tỷ lệ lấp đầy ghế (Load Factor), tái đồng bộ Read Model Snapshots. | `GET /api/v1/reports/dashboard`, `GET /api/v1/reports/revenue`, `POST /api/v1/reports/snapshots/rebuild` |
| **Chuyến bay** | `/flights` | Lên lịch chuyến bay mới, điều chỉnh giờ cất/hạ cánh, đổi trạng thái (`SCHEDULED`, `BOARDING`, `DELAYED`, `DEPARTED`, `CANCELLED`). *Lưu ý: Chuyển `DEPARTED` kích hoạt domain event khóa toàn bộ ghế chưa bán.* | `GET`, `POST`, `PATCH`, `DELETE /api/v1/flights` |
| **Sân bay** | `/airports` | Quản lý danh mục sân bay (IATA/ICAO), trạng thái vận hành (`ACTIVE`, `UNDER_MAINTENANCE`, `INACTIVE`). | `GET`, `POST`, `PATCH`, `DELETE /api/v1/airports` |
| **Hãng hàng không** | `/airlines` | Quản lý đối tác hãng bay, kích hoạt hoặc tạm dừng hợp tác. | `GET`, `POST`, `PATCH`, `DELETE /api/v1/airlines` |
| **Đội máy bay** | `/planes` | Quản lý số hiệu đăng ký máy bay, tự động cấu hình sơ đồ khoang ghế (Business & Economy), quản lý lịch bảo dưỡng. | `GET`, `POST`, `PATCH`, `DELETE /api/v1/planes` |
| **Đặt chỗ & Saga** | `/bookings` | Xem danh sách đặt vé, chi tiết hành khách, theo dõi trạng thái điều phối Saga phân tán, can thiệp hủy và hoàn tiền vé (Refund). | `GET /api/v1/bookings`, `GET /api/v1/bookings/{id}/status`, `POST /api/v1/bookings/{id}/cancel`, `POST /api/v1/payments/{id}/refund` |
| **Ưu đãi Voucher** | `/vouchers` | Phát hành voucher đơn lẻ hoặc tạo chiến dịch số lượng lớn (Bulk Campaign), vô hiệu hóa hoặc xóa voucher. | `GET`, `POST`, `PATCH`, `DELETE /api/v1/vouchers`, `POST /api/v1/vouchers/bulk` |
| **Quy tắc thăng hạng** | `/tier-rules` | Cấu hình ngưỡng điểm/dặm bay tối thiểu cho Silver, Gold, Diamond; công cụ can thiệp điều chỉnh điểm Loyalty vào Ledger (EARN/REDEEM/REFUND). | `GET`, `POST`, `PATCH`, `DELETE /api/v1/tier-rules`, `POST /api/v1/loyalty/users/{id}/adjustments` |
| **Quản lý người dùng** | `/users` | Phân quyền RBAC (`PASSENGER`, `GATE_AGENT`, `ADMIN`), tạm khóa hoặc kích hoạt tài khoản. | `GET`, `PATCH`, `DELETE /api/v1/users` |
| **Báo cáo & Phân tích** | `/reports` | Xem báo cáo doanh thu theo Hãng bay/Tuyến bay/Ngày, hệ số tải trọng ghế, lịch sử Snapshots. | `GET /api/v1/reports/*` |

---

## 3. Cài đặt và Chạy thử nghiệm

### Chạy trực tiếp qua Node.js cục bộ:

```bash
# Di chuyển vào thư mục web-admin
cd src/frontend/web-admin

# Cài đặt thư viện dependencies
npm install

# Khởi chạy môi trường phát triển (Dev Server tại cổng 3001)
npm run dev

# Đóng gói sản phẩm (Production Build)
npm run build
```

### Chạy qua Docker:

```bash
# Build image
docker build -t aero/web-admin:local .

# Chạy container
docker run -d -p 3001:80 --name aero-web-admin aero/web-admin:local
```

