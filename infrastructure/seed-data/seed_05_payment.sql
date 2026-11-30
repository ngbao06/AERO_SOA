-- ============================================================================
-- SEED DATA: Payment Service (PostgreSQL - payment_db)
-- Đồng bộ Payments, Payment Transactions và Refunds cho 30 Bookings (-7 ngày -> hiện tại)
-- Payment methods supported: MOMO, STRIPE
-- ============================================================================
\c payment_db;

INSERT INTO payments (
    id, booking_id, idempotency_key, amount, method, status,
    provider_transaction_id, expires_at, created_at, updated_at
) VALUES
    -- E2E test payments
    ('ce1b2c3d-0000-0000-0000-000000000001', 'b1b2c3d4-0000-0000-0000-000000000001', 'idem-ce1b2c3d-0000-0000-0000-000000000001', 1500000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-100001', now() + interval '15 minutes', now() - interval '1 hour', now()),
    ('ce1b2c3d-0000-0000-0000-000000000002', 'b1b2c3d4-0000-0000-0000-000000000002', 'idem-ce1b2c3d-0000-0000-0000-000000000002', 1500000.00, 'MOMO',   'PROCESSING', NULL,               now() + interval '15 minutes', now() - interval '5 minutes', now()),

    -- 30 Payments cho BK-2026-8901 .. BK-2026-8930 (trải trong 7 ngày gần nhất)
    ('ce008901-0000-0000-0000-000000008901', 'b0008901-0000-0000-0000-000000008901', 'idem-bk-2026-8901',  3100000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8901', NOW() - INTERVAL '7 days' + INTERVAL '15 minutes', NOW() - INTERVAL '7 days', NOW()),
    ('ce008902-0000-0000-0000-000000008902', 'b0008902-0000-0000-0000-000000008902', 'idem-bk-2026-8902',  3700000.00, 'MOMO',   'COMPLETED',  'MOMO-TX-8902',   NOW() - INTERVAL '7 days' + INTERVAL '15 minutes', NOW() - INTERVAL '7 days', NOW()),
    ('ce008903-0000-0000-0000-000000008903', 'b0008903-0000-0000-0000-000000008903', 'idem-bk-2026-8903',  1960000.00, 'STRIPE', 'PROCESSING', NULL,             NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '10 minutes', NOW()),
    ('ce008904-0000-0000-0000-000000008904', 'b0008904-0000-0000-0000-000000008904', 'idem-bk-2026-8904',  4050000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8904', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('ce008905-0000-0000-0000-000000008905', 'b0008905-0000-0000-0000-000000008905', 'idem-bk-2026-8905',  2350000.00, 'STRIPE', 'REFUNDED',   'STRIPE-PI-8905', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('ce008906-0000-0000-0000-000000008906', 'b0008906-0000-0000-0000-000000008906', 'idem-bk-2026-8906',  4770000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8906', NOW() - INTERVAL '7 days' + INTERVAL '15 minutes', NOW() - INTERVAL '7 days', NOW()),
    ('ce008907-0000-0000-0000-000000008907', 'b0008907-0000-0000-0000-000000008907', 'idem-bk-2026-8907',  1070000.00, 'MOMO',   'COMPLETED',  'MOMO-TX-8907',   NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('ce008908-0000-0000-0000-000000008908', 'b0008908-0000-0000-0000-000000008908', 'idem-bk-2026-8908',  3760000.00, 'STRIPE', 'PROCESSING', NULL,             NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '8 minutes', NOW()),
    ('ce008909-0000-0000-0000-000000008909', 'b0008909-0000-0000-0000-000000008909', 'idem-bk-2026-8909',  1320000.00, 'MOMO',   'CANCELLED',  NULL,             NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('ce008910-0000-0000-0000-000000008910', 'b0008910-0000-0000-0000-000000008910', 'idem-bk-2026-8910',  1740000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8910', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('ce008911-0000-0000-0000-000000008911', 'b0008911-0000-0000-0000-000000008911', 'idem-bk-2026-8911',  2250000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8911', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('ce008912-0000-0000-0000-000000008912', 'b0008912-0000-0000-0000-000000008912', 'idem-bk-2026-8912',  2780000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8912', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('ce008913-0000-0000-0000-000000008913', 'b0008913-0000-0000-0000-000000008913', 'idem-bk-2026-8913',  4400000.00, 'MOMO',   'PROCESSING', NULL,             NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '5 minutes', NOW()),
    ('ce008914-0000-0000-0000-000000008914', 'b0008914-0000-0000-0000-000000008914', 'idem-bk-2026-8914',  2120000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8914', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('ce008915-0000-0000-0000-000000008915', 'b0008915-0000-0000-0000-000000008915', 'idem-bk-2026-8915',  4900000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8915', NOW() - INTERVAL '1 day'  + INTERVAL '15 minutes', NOW() - INTERVAL '1 day',  NOW()),
    ('ce008916-0000-0000-0000-000000008916', 'b0008916-0000-0000-0000-000000008916', 'idem-bk-2026-8916',  3180000.00, 'MOMO',   'REFUNDED',   'MOMO-TX-8916',   NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('ce008917-0000-0000-0000-000000008917', 'b0008917-0000-0000-0000-000000008917', 'idem-bk-2026-8917',  2560000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8917', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('ce008918-0000-0000-0000-000000008918', 'b0008918-0000-0000-0000-000000008918', 'idem-bk-2026-8918',   930000.00, 'MOMO',   'COMPLETED',  'MOMO-TX-8918',   NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('ce008919-0000-0000-0000-000000008919', 'b0008919-0000-0000-0000-000000008919', 'idem-bk-2026-8919',  2380000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8919', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('ce008920-0000-0000-0000-000000008920', 'b0008920-0000-0000-0000-000000008920', 'idem-bk-2026-8920',  2400000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8920', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('ce008921-0000-0000-0000-000000008921', 'b0008921-0000-0000-0000-000000008921', 'idem-bk-2026-8921',  1680000.00, 'MOMO',   'COMPLETED',  'MOMO-TX-8921',   NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('ce008922-0000-0000-0000-000000008922', 'b0008922-0000-0000-0000-000000008922', 'idem-bk-2026-8922',   940000.00, 'STRIPE', 'PROCESSING', NULL,             NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '4 minutes', NOW()),
    ('ce008923-0000-0000-0000-000000008923', 'b0008923-0000-0000-0000-000000008923', 'idem-bk-2026-8923',  3300000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8923', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('ce008924-0000-0000-0000-000000008924', 'b0008924-0000-0000-0000-000000008924', 'idem-bk-2026-8924',  3530000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8924', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('ce008925-0000-0000-0000-000000008925', 'b0008925-0000-0000-0000-000000008925', 'idem-bk-2026-8925',  1260000.00, 'MOMO',   'FAILED',     NULL,             NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('ce008926-0000-0000-0000-000000008926', 'b0008926-0000-0000-0000-000000008926', 'idem-bk-2026-8926',  7780000.00, 'STRIPE', 'REFUNDED',   'STRIPE-PI-8926', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('ce008927-0000-0000-0000-000000008927', 'b0008927-0000-0000-0000-000000008927', 'idem-bk-2026-8927',  1490000.00, 'MOMO',   'COMPLETED',  'MOMO-TX-8927',   NOW() - INTERVAL '1 day'  + INTERVAL '15 minutes', NOW() - INTERVAL '1 day',  NOW()),
    ('ce008928-0000-0000-0000-000000008928', 'b0008928-0000-0000-0000-000000008928', 'idem-bk-2026-8928',  1580000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8928', NOW() - INTERVAL '1 day'  + INTERVAL '15 minutes', NOW() - INTERVAL '1 day',  NOW()),
    ('ce008929-0000-0000-0000-000000008929', 'b0008929-0000-0000-0000-000000008929', 'idem-bk-2026-8929',   780000.00, 'MOMO',   'PROCESSING', NULL,             NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '3 minutes', NOW()),
    ('ce008930-0000-0000-0000-000000008930', 'b0008930-0000-0000-0000-000000008930', 'idem-bk-2026-8930', 14200000.00, 'STRIPE', 'COMPLETED',  'STRIPE-PI-8930', NOW() - INTERVAL '12 hours' + INTERVAL '15 minutes', NOW() - INTERVAL '12 hours', NOW())
ON CONFLICT (id) DO UPDATE SET
    booking_id = EXCLUDED.booking_id,
    idempotency_key = EXCLUDED.idempotency_key,
    amount = EXCLUDED.amount,
    method = EXCLUDED.method,
    status = EXCLUDED.status,
    provider_transaction_id = EXCLUDED.provider_transaction_id,
    expires_at = EXCLUDED.expires_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();

INSERT INTO payment_transactions (
    id, payment_id, type, amount, status, provider_transaction_id, raw_response, created_at
) VALUES
    ('cf1b2c3d-0000-0000-0000-000000000001', 'ce1b2c3d-0000-0000-0000-000000000001', 'PAYMENT',  1500000.00, 'SUCCESS', 'STRIPE-PI-100001', '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '1 hour'),
    ('cf008901-0000-0000-0000-000000008901', 'ce008901-0000-0000-0000-000000008901', 'PAYMENT',  3100000.00, 'SUCCESS', 'STRIPE-PI-8901',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '7 days' + INTERVAL '1 minute'),
    ('cf008902-0000-0000-0000-000000008902', 'ce008902-0000-0000-0000-000000008902', 'PAYMENT',  3700000.00, 'SUCCESS', 'MOMO-TX-8902',     '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '7 days' + INTERVAL '1 minute'),
    ('cf008904-0000-0000-0000-000000008904', 'ce008904-0000-0000-0000-000000008904', 'PAYMENT',  4050000.00, 'SUCCESS', 'STRIPE-PI-8904',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '6 days' + INTERVAL '1 minute'),
    ('cf008905-0000-0000-0000-000000008905', 'ce008905-0000-0000-0000-000000008905', 'REFUND',   2350000.00, 'SUCCESS', 'STRIPE-RF-8905',   '{"status": "succeeded", "message": "Refunded"}'::jsonb, NOW() - INTERVAL '6 days' + INTERVAL '10 minutes'),
    ('cf008906-0000-0000-0000-000000008906', 'ce008906-0000-0000-0000-000000008906', 'PAYMENT',  4770000.00, 'SUCCESS', 'STRIPE-PI-8906',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '7 days' + INTERVAL '2 minutes'),
    ('cf008907-0000-0000-0000-000000008907', 'ce008907-0000-0000-0000-000000008907', 'PAYMENT',  1070000.00, 'SUCCESS', 'MOMO-TX-8907',     '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '5 days' + INTERVAL '1 minute'),
    ('cf008910-0000-0000-0000-000000008910', 'ce008910-0000-0000-0000-000000008910', 'PAYMENT',  1740000.00, 'SUCCESS', 'STRIPE-PI-8910',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '5 days' + INTERVAL '1 minute'),
    ('cf008911-0000-0000-0000-000000008911', 'ce008911-0000-0000-0000-000000008911', 'PAYMENT',  2250000.00, 'SUCCESS', 'STRIPE-PI-8911',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '4 days' + INTERVAL '1 minute'),
    ('cf008912-0000-0000-0000-000000008912', 'ce008912-0000-0000-0000-000000008912', 'PAYMENT',  2780000.00, 'SUCCESS', 'STRIPE-PI-8912',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '3 days' + INTERVAL '1 minute'),
    ('cf008914-0000-0000-0000-000000008914', 'ce008914-0000-0000-0000-000000008914', 'PAYMENT',  2120000.00, 'SUCCESS', 'STRIPE-PI-8914',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '2 days' + INTERVAL '1 minute'),
    ('cf008915-0000-0000-0000-000000008915', 'ce008915-0000-0000-0000-000000008915', 'PAYMENT',  4900000.00, 'SUCCESS', 'STRIPE-PI-8915',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '1 day'  + INTERVAL '1 minute'),
    ('cf008916-0000-0000-0000-000000008916', 'ce008916-0000-0000-0000-000000008916', 'REFUND',   3180000.00, 'SUCCESS', 'MOMO-RF-8916',     '{"resultCode": 0, "message": "Refunded"}'::jsonb, NOW() - INTERVAL '2 days' + INTERVAL '7 minutes'),
    ('cf008917-0000-0000-0000-000000008917', 'ce008917-0000-0000-0000-000000008917', 'PAYMENT',  2560000.00, 'SUCCESS', 'STRIPE-PI-8917',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '6 days' + INTERVAL '1 minute'),
    ('cf008918-0000-0000-0000-000000008918', 'ce008918-0000-0000-0000-000000008918', 'PAYMENT',   930000.00, 'SUCCESS', 'MOMO-TX-8918',     '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '5 days' + INTERVAL '1 minute'),
    ('cf008919-0000-0000-0000-000000008919', 'ce008919-0000-0000-0000-000000008919', 'PAYMENT',  2380000.00, 'SUCCESS', 'STRIPE-PI-8919',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '5 days' + INTERVAL '1 minute'),
    ('cf008920-0000-0000-0000-000000008920', 'ce008920-0000-0000-0000-000000008920', 'PAYMENT',  2400000.00, 'SUCCESS', 'STRIPE-PI-8920',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '4 days' + INTERVAL '1 minute'),
    ('cf008921-0000-0000-0000-000000008921', 'ce008921-0000-0000-0000-000000008921', 'PAYMENT',  1680000.00, 'SUCCESS', 'MOMO-TX-8921',     '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '4 days' + INTERVAL '1 minute'),
    ('cf008923-0000-0000-0000-000000008923', 'ce008923-0000-0000-0000-000000008923', 'PAYMENT',  3300000.00, 'SUCCESS', 'STRIPE-PI-8923',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '3 days' + INTERVAL '1 minute'),
    ('cf008924-0000-0000-0000-000000008924', 'ce008924-0000-0000-0000-000000008924', 'PAYMENT',  3530000.00, 'SUCCESS', 'STRIPE-PI-8924',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '3 days' + INTERVAL '1 minute'),
    ('cf008925-0000-0000-0000-000000008925', 'ce008925-0000-0000-0000-000000008925', 'PAYMENT',  1260000.00, 'FAILED',  NULL,               '{"resultCode": 1006, "message": "Insufficient funds"}'::jsonb, NOW() - INTERVAL '2 days' + INTERVAL '1 minute'),
    ('cf008926-0000-0000-0000-000000008926', 'ce008926-0000-0000-0000-000000008926', 'REFUND',   7780000.00, 'SUCCESS', 'STRIPE-RF-8926',   '{"status": "succeeded", "message": "Refunded"}'::jsonb, NOW() - INTERVAL '2 days' + INTERVAL '9 minutes'),
    ('cf008927-0000-0000-0000-000000008927', 'ce008927-0000-0000-0000-000000008927', 'PAYMENT',  1490000.00, 'SUCCESS', 'MOMO-TX-8927',     '{"resultCode": 0, "message": "Successful"}'::jsonb, NOW() - INTERVAL '1 day'  + INTERVAL '1 minute'),
    ('cf008928-0000-0000-0000-000000008928', 'ce008928-0000-0000-0000-000000008928', 'PAYMENT',  1580000.00, 'SUCCESS', 'STRIPE-PI-8928',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '1 day'  + INTERVAL '1 minute'),
    ('cf008930-0000-0000-0000-000000008930', 'ce008930-0000-0000-0000-000000008930', 'PAYMENT', 14200000.00, 'SUCCESS', 'STRIPE-PI-8930',   '{"status": "succeeded", "message": "Success"}'::jsonb, NOW() - INTERVAL '12 hours' + INTERVAL '1 minute')
ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status,
    raw_response = EXCLUDED.raw_response,
    created_at = EXCLUDED.created_at;

INSERT INTO refunds (
    id, payment_id, amount, reason, status, provider_refund_id, created_at, updated_at
) VALUES
    ('df008905-0000-0000-0000-000000008905', 'ce008905-0000-0000-0000-000000008905', 2350000.00, 'Chuyến bay VN159 bị hủy do thời tiết xấu khu vực Nam Trung Bộ', 'COMPLETED', 'STRIPE-RF-8905', NOW() - INTERVAL '6 days' + INTERVAL '10 minutes', NOW()),
    ('df008916-0000-0000-0000-000000008916', 'ce008916-0000-0000-0000-000000008916', 3180000.00, 'Khách hàng yêu cầu hủy vé và hoàn tiền qua Saga', 'COMPLETED', 'MOMO-RF-8916', NOW() - INTERVAL '2 days' + INTERVAL '7 minutes', NOW()),
    ('df008926-0000-0000-0000-000000008926', 'ce008926-0000-0000-0000-000000008926', 7780000.00, 'Khách hàng đổi kế hoạch công tác, hoàn vé hạng Thương gia QH182', 'COMPLETED', 'STRIPE-RF-8926', NOW() - INTERVAL '2 days' + INTERVAL '9 minutes', NOW())
ON CONFLICT (payment_id) WHERE deleted_at IS NULL DO UPDATE SET
    amount = EXCLUDED.amount,
    reason = EXCLUDED.reason,
    status = EXCLUDED.status,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();
