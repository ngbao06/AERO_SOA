CREATE TABLE booking_outbox_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL UNIQUE,
    saga_id UUID NOT NULL,
    event_type VARCHAR(80) NOT NULL,
    exchange_name VARCHAR(120) NOT NULL,
    routing_key VARCHAR(120) NOT NULL,
    payload TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PUBLISHED', 'DEAD')),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ
);
CREATE INDEX idx_booking_outbox_pending
    ON booking_outbox_messages (status, next_attempt_at, created_at);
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
