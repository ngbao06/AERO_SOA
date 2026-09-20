\c identity_db;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE user_role AS ENUM ('PASSENGER', 'GATE_AGENT', 'ADMIN');
CREATE TYPE user_status AS ENUM (
    'PENDING_VERIFICATION',
    'ACTIVE',
    'SUSPENDED',
    'INACTIVE'
);
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255),
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    date_of_birth DATE,
    identity_document_encrypted TEXT,
    role user_role NOT NULL DEFAULT 'PASSENGER',
    status user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
    google_id VARCHAR(255),
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT users_email_lower_chk CHECK (email = lower(email))
);
CREATE UNIQUE INDEX uq_users_email_active ON users (email)
WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_google_id_active ON users (google_id)
WHERE google_id IS NOT NULL
    AND deleted_at IS NULL;
CREATE INDEX idx_users_role_status ON users (role, status)
WHERE deleted_at IS NULL;