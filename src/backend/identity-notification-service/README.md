# Identity & Notification Service

## Cấu hình xác thực

Service nạp `.env` trong thư mục service trước, sau đó bổ sung biến còn thiếu
từ `.env` ở gốc monorepo. Biến môi trường của process có độ ưu tiên cao nhất;
giá trị rỗng trong file service cũng có thể che giá trị ở file gốc.
Khởi động lại service sau khi thay đổi cấu hình.

JWT dùng RS256 khi có cả `JWT_PRIVATE_KEY` và `JWT_PUBLIC_KEY`; nếu không,
dùng `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (hoặc `JWT_SECRET`) cho HS256.
`JWT_AUDIENCE` là tùy chọn. Nếu đặt, service kiểm tra audience khi xác minh token.
Access token mặc định sống 15 phút, refresh token 7 ngày.

Đăng nhập Google cần OAuth client thật. Đặt các biến sau trong `.env`
của service hoặc môi trường chạy, với giá trị thuộc cùng một OAuth client:

```dotenv
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
```

- Request `{ "idToken": "..." }` cần `GOOGLE_CLIENT_ID`; ID token phải được
  Google cấp cho client ID này.
- Request `{ "authorizationCode": "..." }` cần cả ba biến. Redirect URI phải
  khớp URI đã đăng ký với Google và URI dùng khi lấy authorization code.
- Thiếu cấu hình trả `501 GOOGLE_AUTH_NOT_CONFIGURED`. Credentials không hợp lệ
  trả `401 GOOGLE_AUTH_FAILED`. Không dùng code/token giả để kiểm tra đăng nhập thật.

Không commit `.env` hoặc client secret.

## Luồng Google OAuth qua trình duyệt

1. Đặt `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và `GOOGLE_REDIRECT_URI` trong
   `.env`. URI phải trùng tuyệt đối với Authorized redirect URI của OAuth web
   client trong Google Cloud. Khi dùng consent screen ở chế độ Testing, thêm
   tài khoản đăng nhập vào danh sách test users.
2. Chạy PostgreSQL, Redis và service. Trên máy hiện tại service dùng cổng 3000;
   có thể dùng `GOOGLE_REDIRECT_URI=http://localhost:3000/api/v1/auth/google/callback`.
   Nếu đi qua gateway, dùng URL gateway nhất quán cho cả bắt đầu và callback.
3. Mở `GET /api/v1/auth/google` trong trình duyệt. Service lưu state 10 phút
   trong Redis và đặt cookie HttpOnly để gắn state với trình duyệt, rồi redirect
   đến Google với scope `openid email profile`, PKCE S256 và nonce.
4. Google redirect đến `GET /api/v1/auth/google/callback?code=...&state=...`.
   Alias `/api/v1/auth/callback/google` cũng được hỗ trợ. Service kiểm tra state,
   cookie, đổi code với PKCE verifier và xác minh ID token/nonce/email đã xác thực.
5. Service tạo user `ACTIVE` hoặc liên kết user Local cùng email và giữ nguyên
   User ID/mật khẩu. User đang chờ xác thực được kích hoạt; user bị khóa hoặc
   email đã liên kết với Google ID khác bị từ chối. Response `200` trả token pair
   và profile theo envelope chuẩn, với `Cache-Control: no-store`.

State chỉ được sử dụng một lần, kể cả khi Google từ chối quyền hoặc đổi code
thất bại. Callback lỗi trả JSON; người dùng bắt đầu lại từ `/auth/google`.
Redis không khả dụng sẽ làm luồng OAuth thất bại, không chuyển sang state cục bộ.
Cookie dùng SameSite=Lax và Secure trong production; production phải dùng HTTPS.
Một trình duyệt chỉ giữ một lần đăng nhập Google đang chờ callback.

## Callback POST và đăng nhập bằng ID token

`POST /api/v1/auth/callback/google` (alias `/api/v1/auth/google/callback`) nhận
JSON hoặc form URL-encoded. Request phải mang cookie đã nhận khi bắt đầu luồng
và cả `code`/`state` từ callback; body chỉ có code không còn được chấp nhận:

```json
{ "code": "google-authorization-code", "state": "state-from-google" }
```

Frontend dùng cùng origin với backend/gateway để gửi cookie. Google redirect
trực tiếp dùng GET. POST dùng khi frontend nhận code/state rồi chuyển tiếp chúng.
`GOOGLE_REDIRECT_URI` phải khớp URI thực sự dùng để nhận code.

`POST /api/v1/auth/google` vẫn hỗ trợ `{ "idToken": "..." }` hoặc
`{ "authorizationCode": "..." }` cho tích hợp Google Sign-In hiện có. Luồng
redirect được khuyến nghị dùng endpoint bắt đầu/callback phía trên để kiểm tra
state, PKCE và nonce. ID token phải có email đã được Google xác thực.

Payload callback không hợp lệ trả `400 VALIDATION_ERROR`; state/session/token
không hợp lệ hoặc `error=access_denied` trả `401 GOOGLE_AUTH_FAILED`; thiếu cấu
hình OAuth trả `501 GOOGLE_AUTH_NOT_CONFIGURED`. Tài khoản bị khóa trả `403`;
xung đột liên kết trả `409`.

Tham khảo: [Google OAuth web server flow](https://developers.google.com/identity/protocols/oauth2/web-server)
và [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

## Kiểm thử

```sh
npm test
npm run test:auth-config
npm run test:auth
```

Các test dùng repository in-memory và giả lập phản hồi Google để kiểm tra
luồng xác thực mà không cần DB, Redis hoặc OAuth credentials thật.
Test Google thiếu cấu hình độc lập với `.env` của máy chạy.
