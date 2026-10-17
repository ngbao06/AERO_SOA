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
CREATE TYPE transaction_type AS ENUM ('PAYMENT', 'REFUND');
CREATE TYPE transaction_status AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
CREATE TYPE refund_status AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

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
CREATE UNIQUE INDEX uq_payments_provider_tx ON payments (provider_transaction_id)
WHERE provider_transaction_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_payments_booking_status ON payments (booking_id, status)
WHERE deleted_at IS NULL;

CREATE TABLE payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(id),
    type transaction_type NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    status transaction_status NOT NULL DEFAULT 'PENDING',
    provider_transaction_id VARCHAR(255),
    raw_response JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_transactions_payment_id ON payment_transactions (payment_id);
CREATE UNIQUE INDEX uq_payment_transactions_provider_tx ON payment_transactions (provider_transaction_id)
WHERE provider_transaction_id IS NOT NULL;

CREATE TABLE refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(id),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    reason VARCHAR(255) NOT NULL,
    status refund_status NOT NULL DEFAULT 'PENDING',
    provider_refund_id VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_refunds_payment_id_active ON refunds (payment_id)
WHERE deleted_at IS NULL;
CREATE INDEX idx_refunds_status ON refunds (status)
WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS outbox_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type VARCHAR(100) NOT NULL,
    aggregate_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    event_version INT NOT NULL DEFAULT 1,
    payload JSONB NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    retry_count INT NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_outbox_events_status ON outbox_events (status, created_at);