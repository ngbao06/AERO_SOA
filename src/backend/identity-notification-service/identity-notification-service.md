# Identity & Notification Service

Node.js/Express service sở hữu danh tính người dùng, token, audit và notification. PostgreSQL lưu user; MongoDB lưu audit/notification/campaign; Redis lưu token/OTP; RabbitMQ vận chuyển event; Mailpit SMTP gửi email; Socket.IO phát realtime notification.

## Cấu trúc

```text
identity-notification-service/
├── index.js                         # Bootstrap, HTTP/Socket.IO, worker, shutdown
├── Dockerfile
├── package.json
├── src/
│   ├── config/                      # env, JWT, CORS, DB, Redis, RabbitMQ, SMTP, readiness
│   ├── contracts/                   # runtime event validators
│   ├── controllers/                 # auth, user, notification
│   ├── dto/{request,response}/      # validation và response mapping
│   ├── events/                      # publishers và notification consumers
│   ├── middlewares/                 # auth, RBAC, validation, correlation, error
│   ├── models/                      # Sequelize/Mongoose models
│   ├── repositories/                # PostgreSQL, MongoDB, Redis access
│   ├── routes/                      # auth, user, notification routes
│   ├── services/{auth,notification,rbac}/
│   ├── templates/e-ticket.html
│   └── server.js                    # Express app, health/readiness
└── tests/                            # unit, regression, integration, Postman
```

## Luồng chính

- Auth: route → controller → service → user/token repository → PostgreSQL/Redis.
- Registration publish `UserRegistered` bằng publisher confirm; worker gửi activation email và ghi `notification_logs`.
- `TicketIssued` được validate, tra user theo `userId`, gửi HTML/PDF/QR và emit Socket.IO vào room của user.
- `PaymentStarted` được validate, tra user active, tạo OTP HMAC, chỉ lưu SHA-256 hash trong Redis với TTL tối đa 300 giây và gửi email.
- Campaign được lưu trong `notification_campaigns`, phân giải audience `userIds`/`roles` từ PostgreSQL và chuyển `QUEUED → PROCESSING → COMPLETED|FAILED`.
- Loyalty tier bị từ chối cho đến khi có contract liên service; service không truy cập database Loyalty.

## Dependency và health

PostgreSQL, MongoDB, Redis và RabbitMQ là dependency bootstrap bắt buộc. SMTP lỗi không làm dừng Auth, nhưng `/ready` trả `503` với `smtp: DOWN`; `/health` chỉ phản ánh process liveness. Worker retry sau 5/30/120 giây rồi chuyển DLQ.

## Bảo mật và idempotency

- Không có memory fallback trong production repository.
- Refresh token và OTP chỉ được lưu dưới dạng hash.
- Notification idempotent theo `(event_id, channel)`; campaign có delivery ID ổn định riêng cho từng user.
- Email, token, OTP và dữ liệu nhạy cảm không được ghi application log.
- Socket.IO xác thực JWT, blacklist và trạng thái user trước khi join `user:{userId}`.

## Kiểm thử

```bash
npm test
node tests/check-connections.js
```

Connection checker chỉ thành công khi PostgreSQL, MongoDB, Redis, RabbitMQ và SMTP đều sẵn sàng.
