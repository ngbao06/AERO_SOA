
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