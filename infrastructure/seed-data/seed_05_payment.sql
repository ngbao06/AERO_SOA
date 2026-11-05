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
VALUES (
        1,
        'seed-payment-1',
        3500000,
        'VNPAY',
        'COMPLETED',
        'VNPAY-SEED-1',
        now() + interval '1 day'
    );

INSERT INTO payment_transactions (
    payment_id, type, amount, status, provider_transaction_id, raw_response
) VALUES (
    1, 'PAYMENT', 3500000, 'SUCCESS', 'VNPAY-SEED-1', '{"seed":true}'::jsonb
);