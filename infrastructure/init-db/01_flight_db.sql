\c flight_db;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE airport_status AS ENUM ('ACTIVE', 'UNDER_MAINTENANCE', 'INACTIVE');
CREATE TYPE airline_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE plane_status AS ENUM ('ACTIVE', 'MAINTENANCE', 'RETIRED', 'INACTIVE');
CREATE TYPE flight_status AS ENUM (
    'SCHEDULED',
    'DELAYED',
    'BOARDING',
    'DEPARTED',
    'COMPLETED',
    'CANCELLED'
);
CREATE TABLE airports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    iata_code CHAR(3) NOT NULL,
    icao_code CHAR(4) NOT NULL,
    name VARCHAR(255) NOT NULL,
    city VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    timezone VARCHAR(64) NOT NULL,
    status airport_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT airports_iata_chk CHECK (iata_code = upper(iata_code)),
    CONSTRAINT airports_icao_chk CHECK (icao_code = upper(icao_code))
);
CREATE UNIQUE INDEX uq_airports_iata_active ON airports (iata_code)
WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_airports_icao_active ON airports (icao_code)
WHERE deleted_at IS NULL;
CREATE TABLE airlines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(10) NOT NULL,
    name VARCHAR(255) NOT NULL,
    country VARCHAR(100) NOT NULL,
    status airline_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_airlines_code_active ON airlines (code)
WHERE deleted_at IS NULL;
CREATE TABLE planes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    airline_id UUID NOT NULL REFERENCES airlines(id),
    registration_code VARCHAR(20) NOT NULL,
    max_seats INTEGER NOT NULL CHECK (max_seats > 0),
    cabin_layout JSONB NOT NULL,
    status plane_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_planes_registration_active ON planes (registration_code)
WHERE deleted_at IS NULL;
CREATE INDEX idx_planes_airline_status ON planes (airline_id, status)
WHERE deleted_at IS NULL;
CREATE TABLE flights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flight_number VARCHAR(10) NOT NULL,
    airline_id UUID NOT NULL REFERENCES airlines(id),
    plane_id UUID NOT NULL REFERENCES planes(id),
    departure_airport_id UUID NOT NULL REFERENCES airports(id),
    arrival_airport_id UUID NOT NULL REFERENCES airports(id),
    departure_time TIMESTAMPTZ NOT NULL,
    arrival_time TIMESTAMPTZ NOT NULL,
    status flight_status NOT NULL DEFAULT 'SCHEDULED',
    base_price_economy NUMERIC(12, 2) NOT NULL CHECK (base_price_economy >= 0),
    base_price_business NUMERIC(12, 2) NOT NULL CHECK (base_price_business >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT flights_route_chk CHECK (departure_airport_id <> arrival_airport_id),
    CONSTRAINT flights_time_chk CHECK (arrival_time > departure_time)
);
CREATE INDEX idx_flights_search ON flights (
    departure_airport_id,
    arrival_airport_id,
    departure_time
)
WHERE deleted_at IS NULL;
CREATE INDEX idx_flights_status ON flights (status, departure_time)
WHERE deleted_at IS NULL;

CREATE TABLE flight_outbox_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    routing_key VARCHAR(128) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    retry_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    claim_token UUID,
    claimed_by VARCHAR(100),
    lease_expires_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ
);
CREATE INDEX idx_flight_outbox_status_created ON flight_outbox_events (status, next_attempt_at, created_at);
CREATE INDEX idx_flight_outbox_lease ON flight_outbox_events (status, lease_expires_at);

CREATE TABLE flight_inbox_events (
    message_id UUID PRIMARY KEY,
    event_type VARCHAR(64) NOT NULL,
    producer VARCHAR(64),
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);