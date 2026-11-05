-- Minimal deterministic demo data. Numeric references match the fresh service seeds.
\c payment_db;

INSERT INTO
    payments (
        booking_id,
        idempotency_key,
        amount,
        method,
        status,
        provider_transaction_id,
        expires_at
    )
SELECT
    1,
    'seed-payment-1',
    3500000,
    'VNPAY'::payment_method,
    'COMPLETED'::payment_status,
    'VNPAY-SEED-1',
    now() + interval '1 day'
WHERE NOT EXISTS (
    SELECT 1 FROM payments WHERE idempotency_key = 'seed-payment-1' OR provider_transaction_id = 'VNPAY-SEED-1'
);

INSERT INTO payment_transactions (
    payment_id, type, amount, status, provider_transaction_id, raw_response
)
SELECT
    1,
    'PAYMENT'::transaction_type,
    3500000,
    'SUCCESS'::transaction_status,
    'VNPAY-SEED-1',
    '{"seed":true}'::jsonb
WHERE NOT EXISTS (
    SELECT 1 FROM payment_transactions WHERE provider_transaction_id = 'VNPAY-SEED-1'
);
