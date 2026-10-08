# Cấu trúc Identity & Notification Service

[← Tổng quan dự án](../Folder_Structure.md) · [Mã nguồn](../../../src/backend/identity-notification-service/)

Service Node.js/Express, dùng ES modules theo `package.json`. Phạm vi nghiệp vụ theo SRS gồm identity và notification; mã nguồn hiện có chủ yếu là phần xác thực và Google OAuth.

## Cây thư mục hiện tại

Các đường dẫn tương đối với `src/backend/identity-notification-service/`. Cây lược bỏ dependencies, build output, cache và các file quản lý Git; giữ `.gitkeep` ở những nhánh chỉ là khung.

```text
identity-notification-service/
├── src/
│   ├── config/
│   │   └── jwt.js
│   ├── controllers/
│   │   └── auth.controller.js
│   ├── dto/
│   │   └── request/
│   │       └── auth.request.js
│   ├── repositories/
│   │   └── token.repository.js
│   ├── routes/
│   │   └── auth.routes.js
│   └── services/
│       └── auth/
│           ├── auth.service.js
│           └── google-oauth.service.js
├── tests/
│   ├── auth-config.test.js
│   └── auth.test.js
├── package.json
└── README.md
```

## Vai trò các thành phần

| Đường dẫn | Trách nhiệm / nội dung hiện có |
| --- | --- |
| `package.json` | Dependencies và npm scripts; `main`/`dev` hiện trỏ đến `index.js`. |
| `README.md` | Hướng dẫn cấu hình JWT và Google OAuth. |
| `src/routes/auth.routes.js` | Đăng ký routes xác thực, Google login/callback; gắn authentication/validation. |
| `src/controllers/auth.controller.js` | Nhận request auth, gọi service, trả response và xử lý redirect OAuth. |
| `src/dto/request/auth.request.js` | Schemas kiểm tra dữ liệu đầu vào auth. |
| `src/services/auth/auth.service.js` | Use case xác thực. |
| `src/services/auth/google-oauth.service.js` | Xử lý tích hợp Google OAuth. |
| `src/repositories/token.repository.js` | Persistence token/state liên quan xác thực. |
| `src/config/jwt.js` | Cấu hình JWT. |
| `tests/auth-config.test.js`, `tests/auth.test.js` | Các file kiểm thử auth hiện có. |

## Luồng xử lý

`src/routes/auth.routes.js → middleware được import → src/controllers/auth.controller.js → src/services/auth → repositories/config`.

## Ghi chú hiện trạng

Trong cây hiện tại chưa có `index.js`, `src/server.js`, `src/middlewares/`, `src/models/`, `src/events/` hoặc các module notification/user. Routes auth đang import middleware chưa hiện diện. Một số npm scripts còn trỏ đến tests chưa có (`user.test.js`, `notification.test.js`, `skeleton.test.js`, `check-connections.js`). Dependencies và README thể hiện định hướng service, nhưng không thay thế các file bootstrap/tích hợp còn thiếu. Chưa có Dockerfile.

Tài liệu phản ánh cấu trúc mã nguồn hiện có; quy tắc nghiệp vụ và hợp đồng tiếp tục theo đặc tả. Khi bổ sung hoặc di chuyển module, cập nhật cây và bảng vai trò tương ứng.

## Tài liệu liên quan

- [Identity API](../../contracts/identity_contract.yaml)
- [SRS](../SRS.md), [Database Design](../Database_Design.md) và [API specification](../APIs.md).
- [Hạ tầng local](../../../infrastructure/docker-compose.yml) và [kiểm thử hệ thống](../../../test/README.md).
