
-- Script nạp 120 seats, bookings, and tickets for a sample flight.
DO $$
DECLARE
    dummy_flight_id UUID := '11111111-1111-1111-1111-111111111111';
    dummy_user_id UUID := '22222222-2222-2222-2222-222222222222';
    row_idx INT;
    seat_letter CHAR(1);
    letters CHAR(6)[] := ARRAY['A','B','C','D','E','F'];
    c_class cabin_class;
    seat_id UUID;
    booking_id UUID;
    pnr VARCHAR(10);
BEGIN
    FOR row_idx IN 1..20 LOOP
        FOR i IN 1..6 LOOP
            seat_letter := letters[i];
            IF row_idx <= 3 THEN
                c_class := 'BUSINESS';
            ELSE
                c_class := 'ECONOMY';
            END IF;

            seat_id := md5(dummy_flight_id::TEXT || '-' || row_idx || seat_letter)::UUID;
            booking_id := md5(dummy_user_id::TEXT || '-' || row_idx || seat_letter)::UUID;
            pnr := 'A' || LPAD(((row_idx - 1) * 6 + i)::TEXT, 8, '0');

            INSERT INTO seats (id, flight_id, seat_number, cabin_class, status)
            VALUES (seat_id, dummy_flight_id, row_idx || seat_letter, c_class, 'SOLD')
            ON CONFLICT (id) DO UPDATE
                SET cabin_class = EXCLUDED.cabin_class,
                    status = EXCLUDED.status,
                    updated_at = now();

            INSERT INTO bookings (
                id, user_id, flight_id, status, subtotal_amount,
                discount_amount, total_amount, saga_id, expires_at
            )
            VALUES (
                booking_id,
                dummy_user_id,
                dummy_flight_id,
                CASE WHEN row_idx % 5 = 0 THEN 'CONFIRMED' ELSE 'PENDING_PAYMENT' END,
                100.00 + row_idx,
                0.00,
                100.00 + row_idx,
                md5('saga-' || booking_id::TEXT)::UUID,
                now() + INTERVAL '1 day'
            )
            ON CONFLICT (id) DO UPDATE
                SET status = EXCLUDED.status,
                    subtotal_amount = EXCLUDED.subtotal_amount,
                    total_amount = EXCLUDED.total_amount,
                    updated_at = now();

            INSERT INTO tickets (
                id, booking_id, seat_id, pnr_code, status, cabin_class,
                issued_at
            )
            VALUES (
                md5('ticket-' || booking_id::TEXT)::UUID,
                booking_id,
                seat_id,
                pnr,
                CASE WHEN row_idx % 5 = 0 THEN 'ISSUED' ELSE 'LOCKED' END,
                c_class,
                CASE WHEN row_idx % 5 = 0 THEN now() ELSE NULL END
            )
            ON CONFLICT (id) DO UPDATE
                SET booking_id = EXCLUDED.booking_id,
                    seat_id = EXCLUDED.seat_id,
                    pnr_code = EXCLUDED.pnr_code,
                    status = EXCLUDED.status,
                    cabin_class = EXCLUDED.cabin_class,
                    issued_at = EXCLUDED.issued_at,
                    updated_at = now();
        END LOOP;
    END LOOP;
END $$;