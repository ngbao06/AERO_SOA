-- ============================================================================
-- SEED DATA: Booking & Seat Service (PostgreSQL - booking_db)
-- Comprehensive seed data for Bookings, Tickets, and Full Cabin Seats (180 seats/flight)
-- ============================================================================
\c booking_db;

-- 1. Base demo seats for initial test bookings
INSERT INTO seats (flight_id, seat_number, cabin_class, status)
VALUES 
    (1, '1A', 'BUSINESS', 'SOLD'),
    (1, '1B', 'BUSINESS', 'AVAILABLE'),
    (1, '1C', 'BUSINESS', 'AVAILABLE'),
    (1, '1D', 'BUSINESS', 'AVAILABLE'),
    (1, '12A', 'ECONOMY', 'AVAILABLE'),
    (1, '12B', 'ECONOMY', 'LOCKED'),
    (2, '1A', 'BUSINESS', 'AVAILABLE'),
    (2, '12A', 'ECONOMY', 'SOLD'),
    (3, '1A', 'BUSINESS', 'SOLD'),
    (4, '1A', 'BUSINESS', 'SOLD')
ON CONFLICT (flight_id, seat_number) WHERE deleted_at IS NULL DO NOTHING;

-- 2. Base test bookings
INSERT INTO bookings (
    id, user_id, flight_id, status, subtotal_amount, discount_amount, total_amount, saga_id, expires_at, created_at, updated_at
) VALUES 
    (1, 3, 1, 'CONFIRMED', 3500000.00, 0.00, 3500000.00, 'SGA-A1B2C3D4', now() + interval '1 day', now() - interval '2 days', now() - interval '2 days'),
    (2, 4, 1, 'PENDING_PAYMENT', 1500000.00, 0.00, 1500000.00, 'SGA-B2C3D4E5', now() + interval '15 minutes', now() - interval '5 minutes', now() - interval '5 minutes'),
    (3, 5, 2, 'CONFIRMED', 1500000.00, 0.00, 1500000.00, 'SGA-C3D4E5F6', now() + interval '1 day', now() - interval '1 day', now() - interval '1 day'),
    (4, 3, 3, 'CONFIRMED', 2600000.00, 0.00, 2600000.00, 'SGA-D4E5F6A7', now() + interval '1 day', now() - interval '3 days', now() - interval '3 days'),
    (5, 4, 4, 'CONFIRMED', 2900000.00, 0.00, 2900000.00, 'SGA-E5F6A7B8', now() + interval '1 day', now() - interval '12 hours', now() - interval '12 hours'),
    (6, 5, 1, 'CANCELLED', 1500000.00, 0.00, 1500000.00, 'SGA-F6A7B8C9', now() - interval '1 hour', now() - interval '2 days', now() - interval '1 day')
ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status,
    total_amount = EXCLUDED.total_amount,
    updated_at = NOW();

SELECT setval('bookings_id_seq', (SELECT COALESCE(MAX(id), 1) FROM bookings));

-- 3. Tickets for bookings
INSERT INTO tickets (
    booking_id, seat_id, pnr_code, status, cabin_class, passenger_full_name, passenger_identity_document, issued_at, created_at, updated_at
) VALUES 
    (1, 1, 'AERO0001', 'ISSUED', 'BUSINESS', 'Nguyễn Văn An', 'enc:id:079090001111', now() - interval '2 days', now() - interval '2 days', now() - interval '2 days'),
    (2, 6, 'AERO8902', 'LOCKED', 'ECONOMY', 'Trần Thị Bình', 'enc:id:079090002222', NULL, now() - interval '5 minutes', now() - interval '5 minutes'),
    (3, 8, 'AERO8903', 'ISSUED', 'ECONOMY', 'Lê Hoàng Long', 'enc:id:079090003333', now() - interval '1 day', now() - interval '1 day', now() - interval '1 day'),
    (4, 9, 'AERO8904', 'ISSUED', 'BUSINESS', 'Phạm Quốc Cường', 'enc:id:079090004444', now() - interval '3 days', now() - interval '3 days', now() - interval '3 days'),
    (5, 10, 'AERO8905', 'ISSUED', 'BUSINESS', 'Vũ Mai Hương', 'enc:id:079090005555', now() - interval '12 hours', now() - interval '12 hours', now() - interval '12 hours')
ON CONFLICT (pnr_code) WHERE deleted_at IS NULL DO UPDATE SET
    passenger_full_name = EXCLUDED.passenger_full_name,
    updated_at = NOW();

-- 4. Populate realistic cabin layout (180 seats per flight: 4 Business rows + 26 Economy rows)
-- Distribute ~40% SOLD (booked passengers), ~3% LOCKED, and rest AVAILABLE
DO $$
DECLARE
    f_id INT;
    row_idx INT;
    col_idx INT;
    letters CHAR(6)[] := ARRAY['A','B','C','D','E','F'];
    seat_num VARCHAR(5);
    c_class cabin_class;
    s_status seat_status;
    val_mod INT;
BEGIN
    -- Populate seats for all flights 1 through 6 (and flights 18 to 34)
    FOR f_id IN 1..6 LOOP
        FOR row_idx IN 1..30 LOOP
            FOR col_idx IN 1..6 LOOP
                seat_num := row_idx::TEXT || letters[col_idx];
                
                IF row_idx <= 4 THEN
                    c_class := 'BUSINESS';
                ELSE
                    c_class := 'ECONOMY';
                END IF;

                -- Skip overwriting seats already bound to tickets
                IF EXISTS (
                    SELECT 1 FROM tickets t
                    JOIN seats s ON t.seat_id = s.id
                    WHERE s.flight_id = f_id AND s.seat_number = seat_num
                ) THEN
                    CONTINUE;
                END IF;

                -- Deterministic pseudorandom occupancy: ~40% SOLD, ~3% LOCKED, ~57% AVAILABLE
                val_mod := (row_idx * 7 + col_idx * 13 + f_id * 17) % 10;
                IF val_mod < 4 THEN
                    s_status := 'SOLD';
                ELSIF val_mod = 4 AND row_idx IN (6, 12, 19) THEN
                    s_status := 'LOCKED';
                ELSE
                    s_status := 'AVAILABLE';
                END IF;

                INSERT INTO seats (flight_id, seat_number, cabin_class, status, version, created_at, updated_at)
                VALUES (f_id, seat_num, c_class, s_status, 0, NOW(), NOW())
                ON CONFLICT (flight_id, seat_number) WHERE deleted_at IS NULL DO UPDATE SET
                    status = EXCLUDED.status,
                    cabin_class = EXCLUDED.cabin_class,
                    updated_at = NOW();
            END LOOP;
        END LOOP;
    END LOOP;
END $$;

SELECT setval('seats_id_seq', (SELECT COALESCE(MAX(id), 1) FROM seats));
