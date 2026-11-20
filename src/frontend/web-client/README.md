# AERO_SOA — Cấu trúc Thư mục Frontend Web Client (`frontend/web-client`)

Tài liệu này giải thích chi tiết cấu trúc thư mục, trách nhiệm của từng thành phần và kiến trúc luồng dữ liệu của ứng dụng **Web Client** trong hệ thống bán vé máy bay hướng dịch vụ **AERO_SOA**.

---

## 1. Tổng quan Kiến trúc

- **Vai trò:** Cổng giao diện người dùng (Hành khách) phục vụ tìm kiếm chuyến bay, giữ chỗ, thanh toán, quản lý vé điện tử (PNR) và hệ thống khách hàng thân thiết (AERO Loyalty).
- **Tech Stack:**
  - **Core Framework:** React 18 + Vite 6
  - **State Management:** Zustand 5
  - **HTTP Client:** Axios 1.7
  - **Iconography:** Lucide React
  - **Styling:** Vanilla CSS module hóa theo từng component + Global Design Tokens (`src/index.css`)
  - **Môi trường kết nối:** Tích hợp với **API Gateway (Nginx)** qua reverse proxy cổng `8080` (prefix `/api/v1`).

---

## 2. Cây Thư mục Chi tiết

```text
frontend/web-client/
├── public/                                      # Tài nguyên tĩnh không qua xử lý bundle của Vite
│   └── assets/
│       └── logo.jpg                             # Logo nhận diện thương hiệu AERO
│
├── dist/                                        # Thư mục chứa mã nguồn đã build (Production Bundle)
│   ├── assets/                                  # JS, CSS và assets sau khi tối ưu/minify
│   └── index.html                               # HTML production entry point
│
├── node_modules/                                # Các thư viện phụ thuộc của Node.js
│
├── src/                                         # Toàn bộ mã nguồn ứng dụng (Source Code)
│   ├── main.jsx                                 # Điểm khởi động (Entrypoint) React DOM
│   ├── App.jsx                                  # Component gốc kết nối bố cục toàn trang
│   ├── index.css                                # Design System chung, CSS variables, Reset, Typography
│   │
│   ├── api/                                     # Tầng giao tiếp HTTP với API Gateway
│   │   ├── axiosClient.js                       # Axios instance cấu hình sẵn Interceptor, Tracing & Error Envelope
│   │   ├── authApi.js                           # API Xác thực (Đăng nhập, Đăng ký, Google OAuth2, Me)
│   │   ├── flightApi.js                         # API Chuyến bay (Tìm kiếm, Sân bay, Tra cứu PNR)
│   │   └── loyaltyApi.js                        # API Khách hàng thân thiết (Voucher, Hạng thẻ, Tích điểm)
│   │
│   ├── stores/                                  # Quản lý State toàn cục bằng Zustand
│   │   ├── useAuthStore.js                      # Trạng thái đăng nhập, JWT token, phiên người dùng & Modal Auth
│   │   └── useSearchStore.js                    # Trạng thái tìm kiếm vé (Chặng bay, Ngày đi/về, Hành khách, Hạng vé)
│   │
│   ├── components/                              # Các UI Components chia theo miền tính năng
│   │   ├── layout/                              # Khung giao diện dùng chung
│   │   │   ├── Navbar.jsx / Navbar.css          # Thanh điều hướng, tra cứu PNR, chuyển đổi tiền tệ & đăng nhập
│   │   │   └── Footer.jsx / Footer.css          # Chân trang, logo đối tác bay, cổng thanh toán, chứng chỉ PCI-DSS
│   │   │
│   │   ├── auth/                                # Xác thực & Phân quyền
│   │   │   └── AuthModal.jsx / AuthModal.css    # Hộp thoại Đăng nhập / Đăng ký / Google OAuth2
│   │   │
│   │   ├── search/                              # Bộ công cụ tìm kiếm vé máy bay
│   │   │   ├── FlightSearchWidget.jsx / .css    # Widget tìm kiếm chính (Khứ hồi/1 chiều, ngày bay, hạng vé, CTA)
│   │   │   ├── AirportSelectModal.jsx / .css    # Modal chọn sân bay khởi hành/hạ cánh thông minh
│   │   │   └── PassengerPopover.jsx / .css      # Popover tùy chọn số lượng người lớn, trẻ em, em bé
│   │   │
│   │   └── home/                                # Các section hiển thị trên Trang chủ (dựng theo a.txt)
│   │       ├── HeroBanner.jsx / HeroBanner.css  # Banner chào mừng & thanh thao tác nhanh (Check-in, Tình trạng bay)
│   │       ├── WelcomeVoucher.jsx / .css        # Banner mã giảm giá thành viên mới WELCOME10 (FR-LOY-02)
│   │       ├── FlightsGridView.jsx / .css       # Lưới vé máy bay giá tốt hôm nay (phân loại theo sân bay xuất phát)
│   │       ├── BestSellers.jsx / BestSellers.css# Danh sách điểm đến thịnh hành nhất
│   │       ├── LoyaltyOffers.jsx / .css         # Thẻ quyền lợi 3 hạng hội viên: Silver, Gold, Diamond
│   │       └── RecommendedAirlines.jsx / .css   # Danh sách các hãng hàng không đối tác
│   │
│   ├── pages/                                   # Các màn hình chính của ứng dụng
│   │   └── HomePage.jsx / HomePage.css          # Trang chủ tích hợp đầy đủ các khối chức năng và modal tra cứu PNR
│   │
│   ├── data/                                    # Dữ liệu tĩnh và Mock fallback
│   │   └── mockData.js                          # Mock data chuẩn hóa theo Domain Model của AERO_SOA
│   │
│   └── assets/                                  # Tài nguyên tĩnh nội bộ bundle
│       └── logo.jpg                             # File ảnh logo dùng trực tiếp trong code
│
├── index.html                                   # HTML template chuẩn của Vite
├── package.json                                 # Danh sách dependencies, scripts và cấu hình dự án
├── package-lock.json                            # Lockfile phiên bản chính xác của node dependencies
└── vite.config.js                               # Cấu hình Vite, dev server port 3000 và proxy đến API Gateway (8080)
```

---

## 3. Giải thích Chức năng Từng Thư mục & Tập tin

### 3.1. Thư mục gốc (`frontend/web-client/`)

- **`index.html`**: File HTML gốc nạp thẻ `<div id="root"></div>` cùng Google Font (`Plus Jakarta Sans`), thiết lập viewport và liên kết đến `src/main.jsx`.
- **`vite.config.js`**: Cấu hình Vite dev server chạy ở cổng `3000`, kích hoạt plugin `@vitejs/plugin-react` và thiết lập proxy chuyển tiếp toàn bộ request `/api/v1` sang `http://localhost:8080` (API Gateway tập trung của hệ thống microservices).
- **`package.json`**: Khai báo các scripts thực thi (`dev`, `build`, `preview`) và thư viện: `react`, `react-dom`, `zustand`, `axios`, `lucide-react`.

---

### 3.2. Tầng Mạng & Tích hợp Microservices (`src/api/`)

Tuân thủ nghiêm ngặt chuẩn Bounded Context và định dạng Envelope dữ liệu của tài liệu `shared/docs/APIs.md`:

- **`axiosClient.js`**: 
  - Khởi tạo Axios instance với `baseURL: '/api/v1'` và timeout 10s.
  - **Request Interceptor**: Tự động lấy JWT Token từ `localStorage` đính kèm vào header `Authorization: Bearer <token>`, đồng thời tự động sinh header `X-Request-Id` (`req-<uuid>-<timestamp>`) hỗ trợ Distributed Tracing xuyên suốt Gateway và 6 Backend Services.
  - **Response Interceptor**: Tự động giải nén response envelope chuẩn `{ success: true, data: { ... } }`, chuẩn hóa thông báo lỗi trả về cho UI.
- **`authApi.js`**: Giao tiếp với **Identity & Notification Service** (`/auth/login`, `/auth/register`, `/auth/google`, `/users/me`).
- **`flightApi.js`**: Giao tiếp với **Flight Catalog Service** (`/airports`, `/flights/search`) và **Booking Service** (`/tickets/pnr/:pnrCode`). Có cơ chế Graceful Fallback về `mockData.js` khi service backend chưa khởi động.
- **`loyaltyApi.js`**: Giao tiếp với **Loyalty & Voucher Service** (`/vouchers`, `/tier-rules`, `/loyalty/me`).

---

### 3.3. Tầng Quản lý State Toàn cục (`src/stores/`)

Ứng dụng sử dụng **Zustand** nhằm giữ code tinh gọn, không boilerplate thừa, tối ưu hiệu năng:

- **`useAuthStore.js`**: 
  - Quản lý trạng thái đăng nhập `user`, `isAuthenticated`, thông tin hạng thẻ `loyalty`, cờ hiển thị hộp thoại `isAuthModalOpen`, trạng thái `isLoading` và `error`.
  - Cung cấp các action: `login(email, password)`, `logout()`, `openAuthModal(mode)`, `closeAuthModal()`.
- **`useSearchStore.js`**:
  - Quản lý form tìm kiếm chuyến bay: loại chuyến bay (`tripType: 'round-trip' | 'one-way'`), sân bay đi/đến (`fromAirport`, `toAirport`), ngày đi/ngày về (`departureDate`, `returnDate`), số lượng hành khách (`passengers: { adults, children, infants }`), hạng ghế (`cabinClass: 'ECONOMY' | 'BUSINESS'`).
  - Hỗ trợ đổi chặng bay nhanh (`swapAirports`), kiểm tra ràng buộc ngày về không trước ngày đi.

---

### 3.4. Tầng Thành phần Giao diện (`src/components/`)

Các component được phân loại rành mạch theo chức năng nghiệp vụ, mỗi component đi kèm 1 file CSS riêng biệt:

1. **`layout/`**:
   - `Navbar.jsx`: Header cố định gồm Logo AERO, menu điều hướng (Vé máy bay, Khuyến mãi, AERO Loyalty), nút "Tra cứu PNR", chuyển đổi ngôn ngữ/tiền tệ và nút Đăng nhập / Profile.
   - `Footer.jsx`: Chân trang chuẩn ngành hàng không gồm danh sách đối tác bay, cổng thanh toán bảo mật (MoMo, Stripe / Visa / Mastercard), liên kết điều khoản và chứng nhận bảo mật PCI-DSS.
2. **`auth/`**:
   - `AuthModal.jsx`: Modal đăng nhập/đăng ký với hiệu ứng glassmorphism, hỗ trợ đăng nhập qua Google và xác thực tài khoản.
3. **`search/`**:
   - `FlightSearchWidget.jsx`: Khối tìm kiếm trung tâm trên banner, cho phép người dùng chọn điểm đi, điểm đến, ngày bay, hành khách và nút CTA tìm vé. Kèm theo Quick Bar (Check-in Online, Tình trạng bay, Ví Voucher).
   - `AirportSelectModal.jsx`: Hộp thoại tìm kiếm và chọn sân bay với danh sách sân bay phổ biến (HAN, SGN, DAD, PQC, DLI, CXR, NRT).
   - `PassengerPopover.jsx`: Menu chọn hành khách kèm các nút tăng giảm số lượng theo quy chuẩn hàng không.
4. **`home/`**:
   - `HeroBanner.jsx`: Khối banner đầu trang với tiêu đề truyền cảm hứng *"Vạn dặm bay, trọn trải nghiệm cùng AERO"*.
   - `WelcomeVoucher.jsx`: Khối voucher chào mừng 10% (`WELCOME10`) cho khách hàng mới (yêu cầu FR-LOY-02).
   - `FlightsGridView.jsx`: Danh sách vé máy bay ưu đãi với bộ lọc nhanh theo thành phố khởi hành.
   - `BestSellers.jsx`: Các điểm đến được đặt nhiều nhất với hình ảnh trực quan và giá tham khảo.
   - `LoyaltyOffers.jsx`: Bảng đặc quyền 3 hạng hội viên (Silver, Gold - hỗ trợ Gate Upgrade, Diamond - VIP) và nút gia nhập câu lạc bộ Loyalty.
   - `RecommendedAirlines.jsx`: Danh sách logo và thông tin đối tác hàng không (Vietnam Airlines, Bamboo Airways, Vietjet Air, Vietravel Airlines).

---

### 3.5. Tầng Trang & Mock Data (`src/pages/` & `src/data/`)

- **`pages/HomePage.jsx`**: Trang chủ tích hợp tất cả các thành phần giao diện, quản lý trạng thái hiển thị modal tra cứu mã PNR và thông báo kết quả tìm kiếm vé.
- **`data/mockData.js`**: Dữ liệu giả lập chuẩn xác 100% theo các schema trong Bounded Contexts của `AERO_SOA` (danh sách sân bay, lịch bay, vé mẫu, quy tắc hạng thẻ Loyalty). Đóng vai trò là phương án dự phòng (fallback) giúp UI chạy mượt mà ngay cả khi chưa khởi động các container backend.

---

### 3.6. Design System & Styling (`src/index.css`)

Hệ thống biến CSS chuẩn (Design Tokens) bao gồm:
- **Bảng màu:** Màu chủ đạo Slate Navy (`#0F172A`), Cyan (`#0284C7`), Amber/Orange CTA (`#F97316`), Emerald (`#10B981`).
- **Typography:** Font family `Plus Jakarta Sans`, cấu trúc kích thước từ `text-xs` đến `text-4xl`.
- **Hiệu ứng:** Glassmorphism (`backdrop-filter: blur`), card hover animation, badge pill và custom scrollbars.

---

## 4. Hướng dẫn Khởi chạy & Phát triển

### Cài đặt thư viện:
```bash
cd frontend/web-client
npm install
```

### Chạy môi trường Development:
```bash
npm run dev
```
Ứng dụng sẽ khả dụng tại: `http://localhost:3000`

### Đóng gói Production Bundle:
```bash
npm run build
```
Kết quả build được tạo tại thư mục `dist/`.
