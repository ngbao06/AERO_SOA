# Identity & Notification Service

## Cấu hình xác thực

Service nạp `.env` trong thư mục service trước, sau đó bổ sung biến còn thiếu
từ `.env` ở gốc monorepo. Biến môi trường của process có độ ưu tiên cao nhất;
giá trị rỗng trong file service cũng có thể che giá trị ở file gốc.
Khởi động lại service sau khi thay đổi cấu hình.

JWT chỉ dùng RS256 và service dừng an toàn nếu thiếu `JWT_PRIVATE_KEY` hoặc
`JWT_PUBLIC_KEY`. Local Compose tạo keypair trong named volume ngoài Git;
deployment phải inject key qua secret manager. Identity là thành phần duy nhất
giữ private key. `JWT_AUDIENCE` được kiểm tra cùng issuer và expiry.
Access token mặc định sống 15 phút, refresh token 7 ngày và được gửi bằng
cookie HttpOnly; mutation từ browser phải gửi `X-CSRF-Token`.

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

Unit test dùng fake repository được inject trực tiếp; production repository
không có `setUseMemory()` hoặc runtime fallback. Test Google giả lập phản hồi
provider và độc lập với OAuth credentials thật.

## Vận hành Identity & Notification

Khởi động riêng service và các dependency bắt buộc:

```sh
docker compose --profile identity up -d --build --wait
```

Khởi động toàn bộ hệ thống:

```sh
docker compose --profile full up -d --build --wait
```

Service chỉ bắt đầu nhận traffic sau khi kết nối thành công PostgreSQL, MongoDB,
Redis, RabbitMQ và SMTP. `GET /health` chỉ phản ánh process liveness. `GET /ready`
kiểm tra trực tiếp các dependency và trả `503` nếu bất kỳ dependency bắt buộc nào
không sẵn sàng.

Các biến cấu hình notification chính:

```dotenv
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
MAIL_FROM=noreply@aerosoa.local
EMAIL_VERIFICATION_URL=http://localhost:5173/verify-email
NOTIFICATION_WORKER_ENABLED=true
NOTIFICATION_WORKER_PREFETCH=10
NOTIFICATION_MAX_RETRIES=3
NOTIFICATION_RETRY_DELAYS_MS=5000,30000,120000
CORS_ORIGINS=http://localhost:5173,http://localhost:5174
```

Mailpit nhận SMTP ở cổng `1025`; giao diện kiểm tra email chạy tại
`http://localhost:8025`. Notification queue được bind với
`identity.user.registered`, `ticket.issued` và `notification.campaign.send`.
Worker xử lý email activation/e-ticket; email lỗi tạm thời được retry sau 5 giây,
30 giây và 120 giây trước khi chuyển vào `dead.letter.queue`.

## Refresh token

Endpoint canonical là `POST /api/v1/auth/refresh`.
`POST /api/v1/auth/refresh-token` được giữ làm alias tương thích. Refresh token
được lưu trong Redis dưới dạng SHA-256 hash kèm `schemaVersion` và TTL; service
không lưu raw token và không fallback sang RAM.

Bcrypt cost được giữ ở mức 12 theo phạm vi Sprint 3–4.

## Socket.IO

Socket.IO dùng default namespace và path `/socket.io/`. Khi đi qua Gateway, kết
nối tới origin của Gateway, ví dụ `http://localhost`:

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost', {
  path: '/socket.io/',
  auth: {
    token: '<access-token>'
  }
});

socket.on('notification', (notification) => {
  console.log(notification);
});
```

Server xác minh chữ ký/expiry JWT, Redis blacklist và user `ACTIVE`, sau đó join
room `user:{userId}`. Event public duy nhất là `notification`; payload không chứa
email, token, provider response hoặc QR secret. CORS của Socket.IO sử dụng cùng
whitelist `CORS_ORIGINS` với Express.

## Campaign và giới hạn contract

Campaign được lưu bền vững trong MongoDB và chỉ chuyển `SCHEDULED → QUEUED` sau
RabbitMQ publisher confirm. Việc phân giải audience theo loyalty tier và gửi
campaign hàng loạt chưa được triển khai vì chưa có cross-service contract cho
dữ liệu loyalty. Service không truy cập database của Loyalty Service.

## Nghiệm thu với dependency thật

```sh
cd src/backend/identity-notification-service
npm test
npm run test:phase6:gateway
postman collection run tests/identity-notification.postman_collection.json \
  --env-var baseUrl=http://127.0.0.1
```

Collection Identity/Auth đầy đủ của repository chạy qua Gateway bằng:

```sh
postman collection run test-new/L1_isolated/01_Identity_Auth.postman_collection.json \
  -e test-new/AERO_SOA.postman_environment.json \
  --env-var baseUrl=http://127.0.0.1
```
