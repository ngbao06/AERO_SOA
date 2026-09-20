\c payment_db;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE payment_method AS ENUM ('BANK_TRANSFER', 'VNPAY', 'MOMO');
CREATE TYPE payment_status AS ENUM (
    'PROCESSING',
    'COMPLETED',
    'FAILED',
    'CANCELLED',
    'REFUNDED'
);
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    method payment_method NOT NULL,
    status payment_status NOT NULL DEFAULT 'PROCESSING',
    provider_transaction_id VARCHAR(255),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_payments_idempotency_active ON payments (idempotency_key)
WHERE deleted_at IS NULL;
CREATE INDEX idx_payments_booking_status ON payments (booking_id, status)
WHERE deleted_at IS NULL;