\c booking_db;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE cabin_class AS ENUM ('ECONOMY', 'BUSINESS');
CREATE TYPE seat_status AS ENUM ('AVAILABLE', 'LOCKED', 'SOLD', 'BLOCKED');
CREATE TYPE booking_status AS ENUM (
    'PENDING_PAYMENT',
    'CONFIRMED',
    'PAYMENT_FAILED',
    'EXPIRED',
    'CANCELLED'
);
CREATE TYPE ticket_status AS ENUM ('LOCKED', 'ISSUED', 'VOIDED', 'USED');
CREATE TABLE seats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flight_id UUID NOT NULL,
    seat_number VARCHAR(5) NOT NULL,
    cabin_class cabin_class NOT NULL,
    status seat_status NOT NULL DEFAULT 'AVAILABLE',
    lock_token UUID,
    locked_until TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_seats_flight_number_active ON seats (flight_id, seat_number)
WHERE deleted_at IS NULL;
CREATE INDEX idx_seats_flight_status ON seats (flight_id, status)
WHERE deleted_at IS NULL;
CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    flight_id UUID NOT NULL,
    voucher_id UUID,
    status booking_status NOT NULL DEFAULT 'PENDING_PAYMENT',
    subtotal_amount NUMERIC(12, 2) NOT NULL CHECK (subtotal_amount >= 0),
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    saga_id UUID NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_bookings_user_status ON bookings (user_id, status)
WHERE deleted_at IS NULL;
CREATE INDEX idx_bookings_expiry ON bookings (status, expires_at)
WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_bookings_saga_active ON bookings (saga_id)
WHERE deleted_at IS NULL;
CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id),
    seat_id UUID NOT NULL REFERENCES seats(id),
    pnr_code VARCHAR(10) NOT NULL,
    status ticket_status NOT NULL DEFAULT 'LOCKED',
    cabin_class cabin_class NOT NULL,
    passenger_full_name VARCHAR(255) NOT NULL,
    passenger_identity_document VARCHAR(2048),
    upgrade_payment_reference VARCHAR(120),
    issued_at TIMESTAMPTZ,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_tickets_seat_active ON tickets (seat_id)
WHERE deleted_at IS NULL AND status <> 'VOIDED';
CREATE UNIQUE INDEX uq_tickets_pnr_active ON tickets (pnr_code)
WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_tickets_upgrade_payment_ref ON tickets (upgrade_payment_reference)
WHERE upgrade_payment_reference IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_tickets_booking_status ON tickets (booking_id, status)
WHERE deleted_at IS NULL;

-- Saga persistence: schema snapshot includes Flyway V3.
CREATE TABLE booking_outbox_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL UNIQUE,
    saga_id UUID NOT NULL,
    event_type VARCHAR(80) NOT NULL,
    exchange_name VARCHAR(120) NOT NULL,
    routing_key VARCHAR(120) NOT NULL,
    payload TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD')),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    claim_token UUID,
    claimed_by VARCHAR(100),
    lease_expires_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ
);
CREATE INDEX idx_booking_outbox_pending
    ON booking_outbox_messages (status, next_attempt_at, created_at);
CREATE INDEX idx_booking_outbox_lease
    ON booking_outbox_messages (status, lease_expires_at);
CREATE INDEX idx_booking_outbox_saga
    ON booking_outbox_messages (saga_id, created_at);

CREATE TABLE booking_inbox_messages (
    event_id UUID PRIMARY KEY,
    saga_id UUID NOT NULL,
    event_type VARCHAR(80) NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_booking_inbox_saga
    ON booking_inbox_messages (saga_id, received_at);
