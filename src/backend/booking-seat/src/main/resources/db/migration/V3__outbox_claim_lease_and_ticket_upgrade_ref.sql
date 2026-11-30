-- V3: Add outbox PROCESSING claim lease columns and single-use ticket upgrade payment reference.
ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS upgrade_payment_reference VARCHAR(120);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tickets_upgrade_payment_ref
    ON tickets (upgrade_payment_reference)
    WHERE upgrade_payment_reference IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE booking_outbox_messages
    ADD COLUMN IF NOT EXISTS claim_token UUID,
    ADD COLUMN IF NOT EXISTS claimed_by VARCHAR(100),
    ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    SELECT c.conname INTO constraint_name
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'booking_outbox_messages'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%status%';

    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE booking_outbox_messages DROP CONSTRAINT %I', constraint_name);
    END IF;

    ALTER TABLE booking_outbox_messages
        ADD CONSTRAINT chk_booking_outbox_status
        CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD'));
END $$;

CREATE INDEX IF NOT EXISTS idx_booking_outbox_lease
    ON booking_outbox_messages (status, lease_expires_at);
