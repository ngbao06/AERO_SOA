-- ============================================================================
-- SEED DATA: Booking & Seat Service (PostgreSQL - booking_db)
-- ============================================================================
\c booking_db;

-- 1. SEATS cho Flight f1b2c3d4-0000-0000-0000-000000000123 (Dùng cho API Postman Tests)
INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, lock_token, locked_until, version, created_at, updated_at)
VALUES 
    ('e1b2c3d4-0000-0000-0000-00000000001a', 'f1b2c3d4-0000-0000-0000-000000000123', '1A', 'BUSINESS', 'AVAILABLE', NULL, NULL, 0, NOW(), NOW()),
    ('e1b2c3d4-0000-0000-0000-00000000001b', 'f1b2c3d4-0000-0000-0000-000000000123', '1B', 'BUSINESS', 'AVAILABLE', NULL, NULL, 0, NOW(), NOW()),
    ('e1b2c3d4-0000-0000-0000-00000000012a', 'f1b2c3d4-0000-0000-0000-000000000123', '12A', 'ECONOMY', 'AVAILABLE', NULL, NULL, 0, NOW(), NOW()),
    ('e1b2c3d4-0000-0000-0000-00000000012b', 'f1b2c3d4-0000-0000-0000-000000000123', '12B', 'ECONOMY', 'AVAILABLE', NULL, NULL, 0, NOW(), NOW()),
    ('e1b2c3d4-0000-0000-0000-00000000015a', 'f1b2c3d4-0000-0000-0000-000000000123', '15A', 'ECONOMY', 'SOLD', NULL, NULL, 0, NOW(), NOW()),
    ('e1b2c3d4-0000-0000-0000-00000000016a', 'f1b2c3d4-0000-0000-0000-000000000123', '16A', 'ECONOMY', 'LOCKED', 'cb1b2c3d-0000-0000-0000-000000000001'::uuid, NOW() + INTERVAL '10 minutes', 0, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 2. BOOKINGS (Booking 1: Confirmed; Booking 2: Pending Payment cho E2E/Isolated tests)
INSERT INTO bookings (
    id, user_id, flight_id, voucher_id, status, subtotal_amount, discount_amount, total_amount, saga_id, expires_at, created_at, updated_at
) VALUES 
    ('b1b2c3d4-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000003', 'f1b2c3d4-0000-0000-0000-000000000123', NULL, 'CONFIRMED', 1500000.00, 0.00, 1500000.00, 'ca1b2c3d-0000-0000-0000-000000000001', NOW() + INTERVAL '1 day', NOW(), NOW()),
    ('b1b2c3d4-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000003', 'f1b2c3d4-0000-0000-0000-000000000123', NULL, 'PENDING_PAYMENT', 1500000.00, 0.00, 1500000.00, 'ca1b2c3d-0000-0000-0000-000000000002', NOW() + INTERVAL '15 minutes', NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 3. TICKETS (Vé mẫu và vé 5dd99e32 cho upgrade test)
INSERT INTO tickets (
    id, booking_id, seat_id, pnr_code, status, cabin_class, passenger_full_name, passenger_identity_document, issued_at, created_at, updated_at
) VALUES 
    ('cc1b2c3d-0000-0000-0000-000000000001', 'b1b2c3d4-0000-0000-0000-000000000001', 'e1b2c3d4-0000-0000-0000-00000000015a', 'VN123PAX1', 'ISSUED', 'ECONOMY', 'Passenger One', 'enc:id:00123456789', NOW(), NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 4. Full flight seats cho 4f66e925-466a-486c-b85c-827747cd24e2 (Booking Service unit/integration tests)
DO $$
DECLARE
    dummy_flight_id UUID := '4f66e925-466a-486c-b85c-827747cd24e2';
    dummy_user_id   UUID := 'a1b2c3d4-0000-0000-0000-000000000003';
    dummy_user_id_2 UUID := 'a1b2c3d4-0000-0000-0000-000000000004';
    row_idx      INT;
    seat_letter  CHAR(1);
    letters      CHAR(6)[] := ARRAY['A','B','C','D','E','F'];
    c_class      cabin_class;
    v_seat_id     UUID;
    v_ticket_id   UUID;
    v_booking_id  UUID;
    v_pnr         VARCHAR(10);
    v_seat_status seat_status;
    v_booking_user UUID;
BEGIN
    FOR row_idx IN 1..20 LOOP
        FOR i IN 1..6 LOOP
            seat_letter := letters[i];
            IF row_idx <= 3 THEN
                c_class := 'BUSINESS';
            ELSE
                c_class := 'ECONOMY';
            END IF;

            IF row_idx <= 10 THEN
                v_seat_status := 'SOLD';
            ELSE
                v_seat_status := 'AVAILABLE';
            END IF;
            IF row_idx = 3 AND seat_letter = 'F' THEN
                v_seat_status := 'AVAILABLE';
            END IF;

            v_seat_id    := md5(dummy_flight_id::TEXT || '-' || row_idx || seat_letter)::UUID;
            v_booking_id := md5(dummy_user_id::TEXT || '-' || row_idx || seat_letter)::UUID;
            v_pnr        := 'KMLC' || LPAD(((row_idx - 1) * 6 + i)::TEXT, 2, '0');

            INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, version, created_at, updated_at)
            VALUES (v_seat_id, dummy_flight_id, row_idx || seat_letter, c_class, v_seat_status, 0, now(), now())
            ON CONFLICT (id) DO NOTHING;

            IF v_seat_status = 'SOLD' THEN
                IF row_idx <= 5 THEN
                    v_booking_user := dummy_user_id;
                ELSE
                    v_booking_user := dummy_user_id_2;
                END IF;

                INSERT INTO bookings (
                    id, user_id, flight_id, status, subtotal_amount,
                    discount_amount, total_amount, saga_id, expires_at, created_at, updated_at
                )
                VALUES (
                    v_booking_id,
                    v_booking_user,
                    dummy_flight_id,
                    CASE WHEN row_idx <= 5 THEN 'CONFIRMED'::booking_status ELSE 'PENDING_PAYMENT'::booking_status END,
                    1200000.00,
                    0.00,
                    1200000.00,
                    md5('saga-' || v_booking_id::TEXT)::UUID,
                    now() + INTERVAL '1 day',
                    now(), now()
                )
                ON CONFLICT (id) DO NOTHING;

                v_ticket_id := md5('ticket-' || v_booking_id::TEXT)::UUID;

                INSERT INTO tickets (
                    id, booking_id, seat_id, pnr_code, status, cabin_class,
                    passenger_full_name, passenger_identity_document,
                    issued_at, created_at, updated_at
                )
                VALUES (
                    v_ticket_id,
                    v_booking_id,
                    v_seat_id,
                    v_pnr,
                    CASE WHEN row_idx <= 5 THEN 'ISSUED'::ticket_status ELSE 'LOCKED'::ticket_status END,
                    c_class,
                    'Seed Passenger ' || row_idx || seat_letter,
                    'enc:seed-document:' || v_ticket_id::TEXT,
                    CASE WHEN row_idx <= 5 THEN now() ELSE NULL END,
                    now(), now()
                )
                ON CONFLICT (id) DO NOTHING;
            END IF;
        END LOOP;
    END LOOP;
END $$;
