CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE cabin_class AS ENUM ('ECONOMY', 'BUSINESS');
CREATE TYPE seat_status AS ENUM ('AVAILABLE', 'LOCKED', 'SOLD', 'BLOCKED');
CREATE TYPE booking_status AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED');
CREATE TYPE ticket_status AS ENUM ('LOCKED', 'ISSUED', 'VOIDED', 'USED');

-- Bảng seats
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
CREATE UNIQUE INDEX uq_seats_flight_number_active ON seats (flight_id, seat_number) WHERE deleted_at IS NULL;

-- Script nạp (seed) 120 ghế mẫu cho một chuyến bay ẩn danh (flight_id tĩnh)
DO $$
DECLARE
    dummy_flight_id UUID := '11111111-1111-1111-1111-111111111111';
    row_idx INT;
    seat_letter CHAR(1);
    letters CHAR(6)[] := ARRAY['A','B','C','D','E','F'];
    c_class cabin_class;
BEGIN
    FOR row_idx IN 1..20 LOOP
        FOR i IN 1..6 LOOP
            seat_letter := letters[i];
            IF row_idx <= 3 THEN
                c_class := 'BUSINESS';
            ELSE
                c_class := 'ECONOMY';
            END IF;
            
            INSERT INTO seats (flight_id, seat_number, cabin_class)
            VALUES (dummy_flight_id, row_idx || seat_letter, c_class);
        END LOOP;
    END LOOP;
END $$;