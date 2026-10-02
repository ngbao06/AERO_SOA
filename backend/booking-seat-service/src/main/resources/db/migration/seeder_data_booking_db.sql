-- Seeder: 120 seats for 1 flight. Rows 1-5 CONFIRMED, rows 6-10 PENDING_PAYMENT, rows 11-20 AVAILABLE.
-- Row 3F is kept AVAILABLE (business seat) so upgrade tests work.
DO $$
DECLARE
    dummy_flight_id UUID := '4f66e925-466a-486c-b85c-827747cd24e2';
    dummy_user_id   UUID := 'b8d81f96-d354-4704-a1bc-223f34b1f0d0';
    dummy_user_id_2 UUID := '978e7614-883b-46c0-8048-0c62e51427d1';

    row_idx      INT;
    seat_letter  CHAR(1);
    letters      CHAR(6)[] := ARRAY['A','B','C','D','E','F'];
    c_class      cabin_class;

    v_seat_id     UUID;
    v_ticket_id   UUID;
    v_passenger_id UUID;
    v_booking_id  UUID;
    v_pnr         VARCHAR(10);
    v_seat_status seat_status;
    v_booking_user UUID;
BEGIN
    -- Clean previous seeder data for this flight
    DELETE FROM passengers WHERE booking_id IN (SELECT id FROM bookings WHERE flight_id = dummy_flight_id);
    DELETE FROM tickets WHERE booking_id IN (SELECT id FROM bookings WHERE flight_id = dummy_flight_id);
    DELETE FROM bookings WHERE flight_id = dummy_flight_id;
    DELETE FROM seats WHERE flight_id = dummy_flight_id;

    FOR row_idx IN 1..20 LOOP
        FOR i IN 1..6 LOOP
            seat_letter := letters[i];

            -- Cabin class: rows 1-3 BUSINESS, 4-20 ECONOMY
            IF row_idx <= 3 THEN
                c_class := 'BUSINESS';
            ELSE
                c_class := 'ECONOMY';
            END IF;

            -- Seat status assignment
            -- Rows 1-5:  SOLD   (CONFIRMED bookings, ISSUED tickets)
            -- Rows 6-10: SOLD   (PENDING_PAYMENT bookings, LOCKED tickets)
            -- Rows 11-20: AVAILABLE (no bookings — for Postman testing)
            -- Exception: row 3, seat F is kept AVAILABLE for upgrade tests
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

            -- 1. Insert seat
            INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, version, created_at, updated_at)
            VALUES (v_seat_id, dummy_flight_id, row_idx || seat_letter, c_class, v_seat_status, 0, now(), now());

            -- 2. Insert booking + ticket + passenger only for SOLD seats
            IF v_seat_status = 'SOLD' THEN
                -- Determine owner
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
                );

                v_ticket_id := md5('ticket-' || v_booking_id::TEXT)::UUID;

                INSERT INTO tickets (
                    id, booking_id, seat_id, pnr_code, status, cabin_class,
                    issued_at, created_at, updated_at
                )
                VALUES (
                    v_ticket_id,
                    v_booking_id,
                    v_seat_id,
                    v_pnr,
                    CASE WHEN row_idx <= 5 THEN 'ISSUED'::ticket_status ELSE 'LOCKED'::ticket_status END,
                    c_class,
                    CASE WHEN row_idx <= 5 THEN now() ELSE NULL END,
                    now(), now()
                );

                v_passenger_id := md5('passenger-' || v_booking_id::TEXT)::UUID;

                INSERT INTO passengers (
                    id, booking_id, ticket_id, full_name, identity_document_ciphertext, created_at
                )
                VALUES (
                    v_passenger_id,
                    v_booking_id,
                    v_ticket_id,
                    'Seed Passenger ' || row_idx || seat_letter,
                    'enc:seed-document:' || v_passenger_id::TEXT,
                    now()
                );
            END IF;
        END LOOP;
    END LOOP;

    -- Update ticket 5dd99e32 and its seat to ECONOMY class to satisfy the Postman upgrade test
    UPDATE tickets SET cabin_class = 'ECONOMY' WHERE id = '5dd99e32-8017-c079-ccbd-9344ecdd0652';
    UPDATE seats SET cabin_class = 'ECONOMY' WHERE id = (SELECT seat_id FROM tickets WHERE id = '5dd99e32-8017-c079-ccbd-9344ecdd0652');
    
END $$;