-- ============================================================================
-- SEED DATA: Payment Service (PostgreSQL - payment_db)
-- ============================================================================
\c payment_db;

INSERT INTO payments (
    id, booking_id, idempotency_key, amount, method, status,
    provider_transaction_id, expires_at, created_at, updated_at
) VALUES 
(
    'ce1b2c3d-0000-0000-0000-000000000001',
    'b1b2c3d4-0000-0000-0000-000000000001',
    'idem-ce1b2c3d-000000000001',
    1500000.00,
    'VNPAY',
    'COMPLETED',
    'VNPAY-TX-100001',
    now() + interval '15 minutes',
    now(), now()
),
(
    'ce1b2c3d-0000-0000-0000-000000000002',
    'b1b2c3d4-0000-0000-0000-000000000002',
    'idem-ce1b2c3d-000000000002',
    1500000.00,
    'VNPAY',
    'PROCESSING',
    NULL,
    now() + interval '15 minutes',
    now(), now()
)
ON CONFLICT (idempotency_key) WHERE deleted_at IS NULL DO NOTHING;

INSERT INTO payment_transactions (
    id, payment_id, type, amount, status, provider_transaction_id, raw_response, created_at
) VALUES (
    'cf1b2c3d-0000-0000-0000-000000000001',
    'ce1b2c3d-0000-0000-0000-000000000001',
    'PAYMENT',
    1500000.00,
    'SUCCESS',
    'VNPAY-TX-100001',
    '{"code": "00", "message": "Success"}'::jsonb,
    now()
)
ON CONFLICT (id) DO NOTHING;
