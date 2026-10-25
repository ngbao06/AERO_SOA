-- Apply before deploying the Sprint 5 review fixes. Existing data is preserved.
CREATE TABLE IF NOT EXISTS loyalty_command_receipts (
    command_id UUID PRIMARY KEY,
    operation_key VARCHAR(100) NOT NULL UNIQUE,
    request_hash VARCHAR(64) NOT NULL,
    result_event JSONB NOT NULL,
    audit_payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON loyalty_command_receipts TO loyalty_user;
