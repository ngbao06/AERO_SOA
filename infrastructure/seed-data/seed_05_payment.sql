-- ============================================================================
-- SEED DATA: Payment Service (PostgreSQL - payment_db)
-- Đồng bộ Payments, Payment Transactions và Refunds cho 16 Bookings từ adminMockData.js
-- ============================================================================
\c payment_db;

INSERT INTO payments (
    id, booking_id, idempotency_key, amount, method, status,
    provider_transaction_id, expires_at, created_at, updated_at
) VALUES 
    -- E2E test payments
    ('ce1b2c3d-0000-0000-0000-000000000001', 'b1b2c3d4-0000-0000-0000-000000000001', 'idem-ce1b2c3d-000000000001', 1500000.00, 'VNPAY', 'COMPLETED',  'VNPAY-TX-100001', now() + interval '15 minutes', now(), now()),
    ('ce1b2c3d-0000-0000-0000-000000000002', 'b1b2c3d4-0000-0000-0000-000000000002', 'idem-ce1b2c3d-000000000002', 1500000.00, 'VNPAY', 'PROCESSING', NULL,              now() + interval '15 minutes', now(), now()),

    -- 16 Payments cho BK-2026-8901 .. BK-2026-8916 (trải trong 15 ngày gần nhất)
    ('ce008901-0000-0000-0000-000000008901', 'b0008901-0000-0000-0000-000000008901', 'idem-bk-2026-8901', 3100000.00, 'VNPAY',         'COMPLETED',  'VNPAY-TX-8901', NOW() - INTERVAL '14 days' + INTERVAL '15 minutes', NOW() - INTERVAL '14 days', NOW()),
    ('ce008902-0000-0000-0000-000000008902', 'b0008902-0000-0000-0000-000000008902', 'idem-bk-2026-8902', 3700000.00, 'MOMO',          'COMPLETED',  'MOMO-TX-8902',  NOW() - INTERVAL '13 days' + INTERVAL '15 minutes', NOW() - INTERVAL '13 days', NOW()),
    ('ce008903-0000-0000-0000-000000008903', 'b0008903-0000-0000-0000-000000008903', 'idem-bk-2026-8903', 1960000.00, 'VNPAY',         'PROCESSING', NULL,            NOW() + INTERVAL '2 hours', NOW() - INTERVAL '10 minutes', NOW()),
    ('ce008904-0000-0000-0000-000000008904', 'b0008904-0000-0000-0000-000000008904', 'idem-bk-2026-8904', 4050000.00, 'BANK_TRANSFER', 'COMPLETED',  'BANK-TX-8904',  NOW() - INTERVAL '11 days' + INTERVAL '15 minutes', NOW() - INTERVAL '11 days', NOW()),
    ('ce008905-0000-0000-0000-000000008905', 'b0008905-0000-0000-0000-000000008905', 'idem-bk-2026-8905', 2350000.00, 'VNPAY',         'REFUNDED',   'VNPAY-TX-8905', NOW() - INTERVAL '12 days' + INTERVAL '15 minutes', NOW() - INTERVAL '12 days', NOW()),
    ('ce008906-0000-0000-0000-000000008906', 'b0008906-0000-0000-0000-000000008906', 'idem-bk-2026-8906', 4770000.00, 'VNPAY',         'COMPLETED',  'VNPAY-TX-8906', NOW() - INTERVAL '15 days' + INTERVAL '15 minutes', NOW() - INTERVAL '15 days', NOW()),
    ('ce008907-0000-0000-0000-000000008907', 'b0008907-0000-0000-0000-000000008907', 'idem-bk-2026-8907', 1070000.00, 'MOMO',          'COMPLETED',  'MOMO-TX-8907',  NOW() - INTERVAL '10 days' + INTERVAL '15 minutes', NOW() - INTERVAL '10 days', NOW()),
    ('ce008908-0000-0000-0000-000000008908', 'b0008908-0000-0000-0000-000000008908', 'idem-bk-2026-8908', 3760000.00, 'VNPAY',         'PROCESSING', NULL,            NOW() + INTERVAL '2 hours', NOW() - INTERVAL '8 minutes', NOW()),
    ('ce008909-0000-0000-0000-000000008909', 'b0008909-0000-0000-0000-000000008909', 'idem-bk-2026-8909', 1320000.00, 'MOMO',          'CANCELLED',  NULL,            NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('ce008910-0000-0000-0000-000000008910', 'b0008910-0000-0000-0000-000000008910', 'idem-bk-2026-8910', 1740000.00, 'VNPAY',         'COMPLETED',  'VNPAY-TX-8910', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('ce008911-0000-0000-0000-000000008911', 'b0008911-0000-0000-0000-000000008911', 'idem-bk-2026-8911', 2250000.00, 'BANK_TRANSFER', 'COMPLETED',  'BANK-TX-8911',  NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('ce008912-0000-0000-0000-000000008912', 'b0008912-0000-0000-0000-000000008912', 'idem-bk-2026-8912', 2780000.00, 'VNPAY',         'COMPLETED',  'VNPAY-TX-8912', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('ce008913-0000-0000-0000-000000008913', 'b0008913-0000-0000-0000-000000008913', 'idem-bk-2026-8913', 4400000.00, 'MOMO',          'PROCESSING', NULL,            NOW() + INTERVAL '2 hours', NOW() - INTERVAL '5 minutes', NOW()),
    ('ce008914-0000-0000-0000-000000008914', 'b0008914-0000-0000-0000-000000008914', 'idem-bk-2026-8914', 2120000.00, 'VNPAY',         'COMPLETED',  'VNPAY-TX-8914', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('ce008915-0000-0000-0000-000000008915', 'b0008915-0000-0000-0000-000000008915', 'idem-bk-2026-8915', 4900000.00, 'VNPAY',         'COMPLETED',  'VNPAY-TX-8915', NOW() - INTERVAL '1 day' + INTERVAL '15 minutes', NOW() - INTERVAL '1 day', NOW()),
    ('ce008916-0000-0000-0000-000000008916', 'b0008916-0000-0000-0000-000000008916', 'idem-bk-2026-8916', 3180000.00, 'MOMO',          'REFUNDED',   'MOMO-TX-8916',  NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW())
ON CONFLICT (idempotency_key) WHERE deleted_at IS NULL DO UPDATE SET
    amount = EXCLUDED.amount,
    status = EXCLUDED.status,
    expires_at = EXCLUDED.expires_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();

INSERT INTO payment_transactions (
    id, payment_id, type, amount, status, provider_transaction_id, raw_response, created_at
) VALUES
    ('cf1b2c3d-0000-0000-0000-000000000001', 'ce1b2c3d-0000-0000-0000-000000000001', 'PAYMENT', 1500000.00, 'SUCCESS', 'VNPAY-TX-100001', '{"code": "00", "message": "Success"}'::jsonb, NOW()),
    ('cf008901-0000-0000-0000-000000008901', 'ce008901-0000-0000-0000-000000008901', 'PAYMENT', 3100000.00, 'SUCCESS', 'VNPAY-TX-8901',   '{"code": "00", "message": "Success"}'::jsonb, NOW() - INTERVAL '14 days' + INTERVAL '1 minute'),
    ('cf008902-0000-0000-0000-000000008902', 'ce008902-0000-0000-0000-000000008902', 'PAYMENT', 3700000.00, 'SUCCESS', 'MOMO-TX-8902',    '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '13 days' + INTERVAL '1 minute'),
    ('cf008904-0000-0000-0000-000000008904', 'ce008904-0000-0000-0000-000000008904', 'PAYMENT', 4050000.00, 'SUCCESS', 'BANK-TX-8904',    '{"code": "00", "message": "Confirmed"}'::jsonb, NOW() - INTERVAL '11 days' + INTERVAL '1 minute'),
    ('cf008905-0000-0000-0000-000000008905', 'ce008905-0000-0000-0000-000000008905', 'REFUND',  2350000.00, 'SUCCESS', 'VNPAY-RF-8905',   '{"code": "00", "message": "Refunded"}'::jsonb, NOW() - INTERVAL '12 days' + INTERVAL '10 minutes'),
    ('cf008906-0000-0000-0000-000000008906', 'ce008906-0000-0000-0000-000000008906', 'PAYMENT', 4770000.00, 'SUCCESS', 'VNPAY-TX-8906',   '{"code": "00", "message": "Success"}'::jsonb, NOW() - INTERVAL '15 days' + INTERVAL '2 minutes'),
    ('cf008907-0000-0000-0000-000000008907', 'ce008907-0000-0000-0000-000000008907', 'PAYMENT', 1070000.00, 'SUCCESS', 'MOMO-TX-8907',    '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '10 days' + INTERVAL '1 minute'),
    ('cf008910-0000-0000-0000-000000008910', 'ce008910-0000-0000-0000-000000008910', 'PAYMENT', 1740000.00, 'SUCCESS', 'VNPAY-TX-8910',   '{"code": "00", "message": "Success"}'::jsonb, NOW() - INTERVAL '6 days' + INTERVAL '1 minute'),
    ('cf008911-0000-0000-0000-000000008911', 'ce008911-0000-0000-0000-000000008911', 'PAYMENT', 2250000.00, 'SUCCESS', 'BANK-TX-8911',    '{"code": "00", "message": "Confirmed"}'::jsonb, NOW() - INTERVAL '4 days' + INTERVAL '1 minute'),
    ('cf008912-0000-0000-0000-000000008912', 'ce008912-0000-0000-0000-000000008912', 'PAYMENT', 2780000.00, 'SUCCESS', 'VNPAY-TX-8912',   '{"code": "00", "message": "Success"}'::jsonb, NOW() - INTERVAL '3 days' + INTERVAL '1 minute'),
    ('cf008914-0000-0000-0000-000000008914', 'ce008914-0000-0000-0000-000000008914', 'PAYMENT', 2120000.00, 'SUCCESS', 'VNPAY-TX-8914',   '{"code": "00", "message": "Success"}'::jsonb, NOW() - INTERVAL '2 days' + INTERVAL '1 minute'),
    ('cf008915-0000-0000-0000-000000008915', 'ce008915-0000-0000-0000-000000008915', 'PAYMENT', 4900000.00, 'SUCCESS', 'VNPAY-TX-8915',   '{"code": "00", "message": "Success"}'::jsonb, NOW() - INTERVAL '1 day' + INTERVAL '1 minute'),
    ('cf008916-0000-0000-0000-000000008916', 'ce008916-0000-0000-0000-000000008916', 'REFUND',  3180000.00, 'SUCCESS', 'MOMO-RF-8916',    '{"resultCode": 0, "message": "Refunded"}'::jsonb, NOW() - INTERVAL '3 days' + INTERVAL '7 minutes')
ON CONFLICT (id) DO UPDATE SET
    created_at = EXCLUDED.created_at;

INSERT INTO refunds (
    id, payment_id, amount, reason, status, provider_refund_id, created_at, updated_at
) VALUES
    ('df008905-0000-0000-0000-000000008905', 'ce008905-0000-0000-0000-000000008905', 2350000.00, 'Chuyến bay VN159 bị hủy do thời tiết xấu khu vực Nam Trung Bộ', 'COMPLETED', 'VNPAY-RF-8905', NOW() - INTERVAL '12 days' + INTERVAL '10 minutes', NOW()),
    ('df008916-0000-0000-0000-000000008916', 'ce008916-0000-0000-0000-000000008916', 3180000.00, 'Khách hàng yêu cầu hủy vé và hoàn tiền qua Saga', 'COMPLETED', 'MOMO-RF-8916',  NOW() - INTERVAL '3 days' + INTERVAL '7 minutes', NOW())
ON CONFLICT (payment_id) WHERE deleted_at IS NULL DO UPDATE SET
    created_at = EXCLUDED.created_at,
    updated_at = NOW();
