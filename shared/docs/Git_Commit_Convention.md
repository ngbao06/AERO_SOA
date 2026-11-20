# AERO_SOA - Quy chuẩn Git Commit

**Phiên bản:** 1.0  
**Phạm vi:** Toàn bộ monorepo AERO_SOA  
**Mục tiêu:** Tạo lịch sử Git rõ ràng, dễ review, dễ tìm lỗi và dễ tạo changelog.

## 1. Định dạng commit

Dự án sử dụng [Conventional Commits](https://www.conventionalcommits.org/).

```text
<type>(<scope>): <mô tả ngắn>

<body tùy chọn>

<footer tùy chọn>
```

Ví dụ tối thiểu:

```text
feat(booking): add atomic seat locking
```

Ví dụ đầy đủ:

```text
fix(booking): reject stale seat lock after Redis TTL expiry

Persist the Redis ownership token and lock expiry in booking_db.seats.
Use the expected seat version in the conditional update so an expired
transaction cannot overwrite a newer lock.

Refs: FR-BOOK-02, FR-BOOK-05
```

## 2. Commit type

| Type       | Sử dụng khi                             | Ví dụ                                                 |
| ---------- | --------------------------------------- | ----------------------------------------------------- |
| `feat`     | Thêm chức năng mới                      | `feat(flight): add flight availability search`        |
| `fix`      | Sửa lỗi hành vi                         | `fix(payment): prevent duplicate callback processing` |
| `docs`     | Chỉ thay đổi tài liệu                   | `docs(saga): clarify refund compensation flow`        |
| `refactor` | Cải tổ code nhưng không đổi hành vi     | `refactor(identity): extract token service`           |
| `test`     | Thêm hoặc sửa test                      | `test(booking): cover seat version conflict`          |
| `build`    | Thay đổi build, dependency hoặc package | `build(web-client): update Vite configuration`        |
| `ci`       | Thay đổi CI/CD workflow                 | `ci(repo): run contract validation in pull requests`  |
| `perf`     | Cải thiện hiệu năng                     | `perf(flight): cache search queries in Redis`         |
| `style`    | Chỉ format, whitespace hoặc lint style  | `style(api): format OpenAPI schemas`                  |
| `chore`    | Công việc bảo trì không thuộc nhóm trên | `chore(repo): update gitignore rules`                 |
| `revert`   | Hoàn tác một commit trước đó            | `revert: revert feat(booking): add seat lock`         |

Không dùng `feat` cho việc sửa lỗi, không dùng `chore` để che giấu một thay đổi chức năng.

## 3. Scope được phép

Scope phải thể hiện bounded context, ứng dụng hoặc phần dùng chung bị thay đổi.

| Scope        | Phạm vi                                           |
| ------------ | ------------------------------------------------- |
| `gateway`    | Nginx/API Gateway và routing                      |
| `flight`     | `flight-catalog-service`                          |
| `booking`    | `booking-seat-service`, seat lock và booking Saga |
| `payment`    | `payment-service`                                 |
| `loyalty`    | `loyalty-voucher-service`                         |
| `identity`   | `identity-notification-service`                   |
| `analytics`  | `analytics-reporting-service`                     |
| `web-client` | Frontend khách hàng                               |
| `web-admin`  | Frontend quản trị và vận hành sân bay (`ADMIN`)   |
| `contracts`  | `shared/contracts` và schema version              |
| `docs`       | Tài liệu trong `shared/docs`                      |
| `infra`      | Docker, Nginx, RabbitMQ, database bootstrap       |
| `repo`       | Cấu hình hoặc quy ước toàn monorepo               |

Nếu một commit thay đổi nhiều bounded context và không thể tách hợp lý, dùng scope `cross-service` và mô tả rõ các service liên quan trong body.

Ví dụ:

```text
feat(cross-service): add FlightCompleted loyalty integration
```

## 4. Quy tắc viết subject

- Viết bằng tiếng Anh để lịch sử commit thống nhất.
- Dùng imperative mood: `add`, `fix`, `remove`, `update`, không dùng `added` hoặc `adding`.
- Viết thường chữ đầu tiên.
- Không đặt dấu chấm ở cuối.
- Tối đa 72 ký tự nếu có thể.
- Mô tả kết quả thay đổi, không mô tả thao tác chung chung.

Tốt:

```text
fix(booking): reject seat lock when version is stale
```

Không tốt:

```text
fix: sửa code
update files
final
changes
```

## 5. Body và footer

### 5.1 Body

Dùng body khi thay đổi cần giải thích nguyên nhân, tác động hoặc quyết định kiến trúc. Mỗi dòng nên ngắn, khoảng 72 ký tự; body là tùy chọn.

Body nên trả lời:

- Vì sao cần thay đổi?
- Hành vi nào đã thay đổi?
- Có giới hạn hoặc rủi ro nào cần biết?

Ví dụ:

```text
fix(booking): prevent stale seat updates after lock expiry

Redis remains the fast distributed lock, but PostgreSQL is the source of
truth. The seat row now stores lock_token, locked_until and version. A
conditional update rejects a transaction whose expected version is stale.
```

### 5.2 Footer

Dùng footer để liên kết yêu cầu, issue hoặc breaking change.

```text
Refs: FR-BOOK-02, FR-BOOK-05
Fixes: #42
```

Nếu có breaking change, bắt buộc dùng `!` sau type/scope hoặc footer `BREAKING CHANGE:`:

```text
feat(contracts)!: rename schemaVersion to eventVersion

BREAKING CHANGE: consumers must read eventVersion in the RabbitMQ envelope.
```

Không ghi secret, token, password, thông tin thanh toán hoặc dữ liệu cá nhân vào commit message.

## 6. Quy tắc tách commit

- Mỗi commit nên có một mục đích rõ ràng.
- Không gộp refactor lớn với thay đổi nghiệp vụ nếu không bắt buộc.
- Thay đổi contract phải đi cùng tài liệu hoặc test contract liên quan.
- Thay đổi Saga phải cập nhật compensation/invariant tương ứng.
- Thay đổi database phải cập nhật migration, `Database_Design.md` và test liên quan.
- Không commit file sinh ra, secret, `.env`, log hoặc dependency cache.
- Không dùng `git commit -am` để bỏ qua file mới cần review.

Một chuỗi commit tốt cho thay đổi seat lock:

```text
docs(booking): define seat optimistic locking rules
feat(contracts): add seat lock version fields
feat(booking): persist seat lock token and expiry
test(booking): cover stale seat lock rejection
```

Dòng cuối phải bỏ khoảng trắng đầu dòng:

```text
test(booking): cover stale seat lock rejection
```

## 7. Ví dụ theo các thay đổi của AERO_SOA

### Thêm API tìm kiếm chuyến bay

```text
feat(flight): add cached flight search endpoint
```

### Sửa thanh toán lặp do callback

```text
fix(payment): make provider callback idempotent
```

### Cập nhật hợp đồng event

```text
feat(contracts): add PaymentCompleted v1 event schema
```

### Cập nhật Saga compensation

```text
docs(saga): document refund and voucher restore order
```

### Thêm test chống overbooking

```text
test(booking): cover concurrent seat lock conflict
```

### Thay đổi Docker/RabbitMQ

```text
infra(broker): add retry queues and dead letter exchanges
```

### Breaking change

```text
feat(contracts)!: require causationId in event envelope

BREAKING CHANGE: every producer must send causationId and every consumer
must reject an envelope that does not contain it.
```

## 8. Commit hợp lệ và không hợp lệ

### Hợp lệ

```text
fix(booking): release only seats owned by the lock token
```

```text
docs(docs): add Git commit convention
```

```text
feat(loyalty): award points after FlightCompleted

Refs: FR-LOY-06
```

### Không hợp lệ

```text
update code
```

```text
fix
```

```text
feat: add everything
```

```text
fix(booking): sửa nhiều thứ
```

```text
feat(payment): temporary fix password=secret123
```

## 9. Checklist trước khi commit

- [ ] Commit có đúng dạng `<type>(<scope>): <subject>`.
- [ ] Subject dùng imperative mood, viết thường và không có dấu chấm cuối.
- [ ] Commit chỉ chứa một mục đích logic.
- [ ] Không chứa secret hoặc dữ liệu nhạy cảm.
- [ ] Contract/API/Database/Saga docs đã được cập nhật nếu thay đổi yêu cầu.
- [ ] Test hoặc validation liên quan đã chạy.
- [ ] Không commit file sinh ra, `.env`, log hoặc cache.

## 10. Quy tắc merge và squash

- Pull request nên có title theo cùng chuẩn Conventional Commits.
- Commit trung gian có thể dùng trong lúc phát triển, nhưng trước khi merge nên squash thành các commit có ý nghĩa.
- Không squash làm mất commit chứa migration, contract hoặc thay đổi cần truy vết nếu team yêu cầu giữ lịch sử chi tiết.
- Commit merge/release do công cụ tạo phải giữ nguyên thông tin branch và version.
