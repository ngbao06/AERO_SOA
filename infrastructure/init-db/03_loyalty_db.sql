\c loyalty_db;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE discount_type AS ENUM ('PERCENT', 'FIXED');
CREATE TYPE voucher_status AS ENUM ('AVAILABLE', 'USED', 'EXPIRED', 'CANCELLED');
CREATE TYPE loyalty_tier AS ENUM ('SILVER', 'GOLD', 'DIAMOND');
CREATE TYPE tier_rule_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TABLE loyalty_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    tier loyalty_tier NOT NULL DEFAULT 'SILVER',
    points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
    flight_miles INTEGER NOT NULL DEFAULT 0 CHECK (flight_miles >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_loyalty_members_user_active ON loyalty_members (user_id)
WHERE deleted_at IS NULL;
CREATE TABLE tier_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tier loyalty_tier NOT NULL,
    minimum_points INTEGER NOT NULL CHECK (minimum_points >= 0),
    minimum_flight_miles INTEGER NOT NULL DEFAULT 0 CHECK (minimum_flight_miles >= 0),
    status tier_rule_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_tier_rules_active ON tier_rules (tier)
WHERE deleted_at IS NULL;
CREATE TABLE vouchers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(30) NOT NULL,
    discount_type discount_type NOT NULL,
    discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
    points_cost INTEGER NOT NULL DEFAULT 0 CHECK (points_cost >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT vouchers_percent_chk CHECK (
        discount_type <> 'PERCENT'
        OR discount_value <= 100
    )
);
CREATE UNIQUE INDEX uq_vouchers_code_active ON vouchers (code)
WHERE deleted_at IS NULL;

CREATE TABLE vouchers_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voucher_id UUID NOT NULL REFERENCES vouchers(id),
    code VARCHAR(30) NOT NULL,
    discount_type discount_type NOT NULL,
    discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
    status voucher_status NOT NULL DEFAULT 'AVAILABLE',
    expires_at TIMESTAMPTZ NOT NULL,
    owner_user_id UUID NOT NULL,
    used_by_booking_id UUID,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT vouchers_members_percent_chk CHECK (
        discount_type <> 'PERCENT'
        OR discount_value <= 100
    )
);
CREATE INDEX idx_vouchers_members_owner_status ON vouchers_members (owner_user_id, status)
WHERE deleted_at IS NULL;
CREATE INDEX idx_vouchers_members_code_owner ON vouchers_members (code, owner_user_id)
WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_vouchers_members_welcome_once ON vouchers_members (owner_user_id, code)
WHERE code = 'WELCOME10' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS loyalty_command_receipts (
    command_id UUID PRIMARY KEY,
    operation_key VARCHAR(100) NOT NULL UNIQUE,
    request_hash VARCHAR(64) NOT NULL,
    result_event JSONB NOT NULL,
    audit_payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);