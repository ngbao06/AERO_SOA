# AERO_SOA Postman test matrix

`scripts/generate-postman.js` tạo tám collection trong `1-isolated-service/`, `2-contract/`, `3-end-to-end/`, environment và `TEST_MATRIX.md`. Chạy `node test-new/scripts/validate-postman.js` để kiểm tra đủ artifact, Postman schema, script, biến và số dòng ma trận. Sáu collection cũ trong `L1_isolated/` vẫn được giữ để tương thích nhưng không tính vào aggregate tám collection này.

Chạy bộ contract trên stack local đã seed:

```powershell
postman collection run test-new/2-contract/01_Contract_Schema_Validation.postman_collection.json -e test-new/AERO_SOA.postman_environment.json --env-var seedPassword=<mat-khau-seed-local> --no-report-events
```

Mật khẩu seed không lưu trong environment đã commit. Các collection isolated có thể thay đường dẫn collection trong lệnh trên; chạy tuần tự vì chúng tạo và hủy booking/voucher. Không chạy trên production hoặc dữ liệu thật. Bộ Saga dùng `/api/v1/payments/mock-simulate`, chỉ có trong `APP_ENV=local/testing`; môi trường production không expose endpoint này. Phải có ít nhất hai ghế trống trên flight fixture và đủ dịch vụ/worker đang chạy. Không dùng test mock để xác nhận MoMo/Stripe sandbox thật.

Các lỗi runtime được Postman phát hiện vẫn phải sửa ở service hoặc dữ liệu seed; validator cấu trúc đạt không có nghĩa các request E2E đạt.
