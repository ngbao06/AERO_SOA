\c flight_db;

ALTER TYPE flight_status ADD VALUE IF NOT EXISTS 'COMPLETED' AFTER 'DEPARTED';

ALTER TABLE flight_outbox_events
    ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS claim_token UUID,
    ADD COLUMN IF NOT EXISTS claimed_by VARCHAR(100),
    ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

DROP INDEX IF EXISTS idx_flight_outbox_status_created;
CREATE INDEX IF NOT EXISTS idx_flight_outbox_status_created
    ON flight_outbox_events (status, next_attempt_at, created_at);
CREATE INDEX IF NOT EXISTS idx_flight_outbox_lease
    ON flight_outbox_events (status, lease_expires_at);
