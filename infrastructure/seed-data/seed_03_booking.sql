-- ============================================================================
-- SEED DATA: Booking & Seat Service (PostgreSQL - booking_db)
-- - Đồng bộ đầy đủ số ghế (seats) cho toàn bộ 4,840 chuyến bay theo đúng giới hạn
--   của từng tàu bay (68 - 360 ghế) và sơ đồ khoang Business/Economy tương ứng
-- - Bảo toàn toàn bộ E2E/Postman test fixtures (VN123, VN999, KMLC31, VN123PAX1)
-- - Mở rộng 30 đơn đặt chỗ đối soát (BK-2026-8901 .. BK-2026-8930) trong +/- 7 ngày
-- ============================================================================
\c booking_db;

-- 1. RESET & SEED E2E TEST FLIGHTS (VN123, VN124, VN125, VN999)
DELETE FROM tickets
WHERE booking_id IN (
    SELECT id FROM bookings
    WHERE flight_id IN (
        'f1b2c3d4-0000-0000-0000-000000000123'::uuid,
        'f1b2c3d4-0000-0000-0000-000000000124'::uuid,
        'f1b2c3d4-0000-0000-0000-000000000125'::uuid,
        '4f66e925-466a-486c-b85c-827747cd24e2'::uuid
    )
)
   OR seat_id IN (
    SELECT id FROM seats
    WHERE flight_id IN (
        'f1b2c3d4-0000-0000-0000-000000000123'::uuid,
        'f1b2c3d4-0000-0000-0000-000000000124'::uuid,
        'f1b2c3d4-0000-0000-0000-000000000125'::uuid,
        '4f66e925-466a-486c-b85c-827747cd24e2'::uuid
    )
);

DELETE FROM bookings
WHERE flight_id IN (
    'f1b2c3d4-0000-0000-0000-000000000123'::uuid,
    'f1b2c3d4-0000-0000-0000-000000000124'::uuid,
    'f1b2c3d4-0000-0000-0000-000000000125'::uuid,
    '4f66e925-466a-486c-b85c-827747cd24e2'::uuid
);

DELETE FROM seats
WHERE flight_id IN (
    'f1b2c3d4-0000-0000-0000-000000000123'::uuid,
    'f1b2c3d4-0000-0000-0000-000000000124'::uuid,
    'f1b2c3d4-0000-0000-0000-000000000125'::uuid,
    '4f66e925-466a-486c-b85c-827747cd24e2'::uuid
);

-- 1A. Đủ 180 ghế cho VN123 (VN-A890: rows 1-3 BUSINESS, 4-30 ECONOMY)
-- Giữ nguyên UUID & trạng thái các ghế test Postman (1A, 1B, 12A, 12B, 15A, 16A)
WITH cols AS (
    SELECT unnest(ARRAY['A','B','C','D','E','F']) AS col, generate_series(1, 6) AS col_idx
),
vn123_grid AS (
    SELECT
        r AS row_idx,
        c.col,
        r || c.col AS seat_number,
        CASE WHEN r <= 3 THEN 'BUSINESS'::cabin_class ELSE 'ECONOMY'::cabin_class END AS cabin_class
    FROM generate_series(1, 30) AS r
    CROSS JOIN cols c
)
INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, lock_token, locked_until, version, created_at, updated_at)
SELECT
    CASE seat_number
        WHEN '1A'  THEN 'e1b2c3d4-0000-0000-0000-00000000001a'::uuid
        WHEN '1B'  THEN 'e1b2c3d4-0000-0000-0000-00000000001b'::uuid
        WHEN '12A' THEN 'e1b2c3d4-0000-0000-0000-00000000012a'::uuid
        WHEN '12B' THEN 'e1b2c3d4-0000-0000-0000-00000000012b'::uuid
        WHEN '15A' THEN 'e1b2c3d4-0000-0000-0000-00000000015a'::uuid
        WHEN '16A' THEN 'e1b2c3d4-0000-0000-0000-00000000016a'::uuid
        ELSE md5('aero-seat-f1b2c3d4-0000-0000-0000-000000000123-' || seat_number)::uuid
    END AS id,
    'f1b2c3d4-0000-0000-0000-000000000123'::uuid,
    seat_number,
    cabin_class,
    CASE
        WHEN seat_number = '15A' THEN 'SOLD'::seat_status
        WHEN seat_number = '16A' THEN 'LOCKED'::seat_status
        WHEN row_idx BETWEEN 20 AND 22 THEN 'SOLD'::seat_status
        ELSE 'AVAILABLE'::seat_status
    END AS status,
    CASE WHEN seat_number = '16A' THEN 'b1b2c3d4-0000-0000-0000-000000000002'::uuid ELSE NULL END,
    CASE WHEN seat_number = '16A' THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
    0, NOW(), NOW()
FROM vn123_grid;

-- 1B. Đủ 180 ghế cho VN124 (SCHEDULED) & VN125 (DEPARTED)
WITH cols AS (
    SELECT unnest(ARRAY['A','B','C','D','E','F']) AS col, generate_series(1, 6) AS col_idx
),
grid AS (
    SELECT r AS row_idx, c.col, r || c.col AS seat_number,
           CASE WHEN r <= 3 THEN 'BUSINESS'::cabin_class ELSE 'ECONOMY'::cabin_class END AS cabin_class
    FROM generate_series(1, 30) AS r CROSS JOIN cols c
)
INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, lock_token, locked_until, version, created_at, updated_at)
SELECT
    md5('aero-seat-' || fl.fid::text || '-' || g.seat_number)::uuid,
    fl.fid,
    g.seat_number,
    g.cabin_class,
    CASE
        WHEN fl.is_past AND ((g.row_idx * 7 + ascii(g.col)) % 10) < 8 THEN 'SOLD'::seat_status
        WHEN NOT fl.is_past AND g.row_idx BETWEEN 14 AND 17 THEN 'SOLD'::seat_status
        ELSE 'AVAILABLE'::seat_status
    END,
    NULL, NULL, 0, NOW(), NOW()
FROM (
    VALUES
        ('f1b2c3d4-0000-0000-0000-000000000124'::uuid, false),
        ('f1b2c3d4-0000-0000-0000-000000000125'::uuid, true)
) AS fl(fid, is_past)
CROSS JOIN grid g;

-- 2. BOOKINGS & TICKET cho E2E/Postman tests trên VN123
INSERT INTO bookings (
    id, user_id, flight_id, voucher_id, status, subtotal_amount, discount_amount, total_amount, saga_id, expires_at, created_at, updated_at
) VALUES
    ('b1b2c3d4-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000003', 'f1b2c3d4-0000-0000-0000-000000000123', NULL, 'CONFIRMED', 1500000.00, 0.00, 1500000.00, 'ca1b2c3d-0000-0000-0000-000000000001', NOW() + INTERVAL '1 day', NOW() - INTERVAL '1 hour', NOW()),
    ('b1b2c3d4-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000003', 'f1b2c3d4-0000-0000-0000-000000000123', NULL, 'PENDING_PAYMENT', 1500000.00, 0.00, 1500000.00, 'ca1b2c3d-0000-0000-0000-000000000002', NOW() + INTERVAL '15 minutes', NOW() - INTERVAL '5 minutes', NOW());

INSERT INTO tickets (
    id, booking_id, seat_id, pnr_code, status, cabin_class, passenger_full_name, passenger_identity_document, issued_at, created_at, updated_at
) VALUES
    ('cc1b2c3d-0000-0000-0000-000000000001', 'b1b2c3d4-0000-0000-0000-000000000001', 'e1b2c3d4-0000-0000-0000-00000000015a', 'VN123PAX1', 'ISSUED', 'ECONOMY', 'Passenger One', 'enc:id:00123456789', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour', NOW()),
    ('cc1b2c3d-0000-0000-0000-000000000002', 'b1b2c3d4-0000-0000-0000-000000000002', 'e1b2c3d4-0000-0000-0000-00000000016a', 'VN123PAY2', 'LOCKED', 'ECONOMY', 'Pending Passenger', 'enc:id:00123456780', NULL, NOW() - INTERVAL '5 minutes', NOW());

-- 3. ĐỦ 180 GHẾ CHO VN999 (4f66e925-466a-486c-b85c-827747cd24e2, VN-A891 = 180 ghế)
-- Giữ nguyên bookings/tickets rows 1-10 (KMLC01..KMLC60, KMLC31, 3F AVAILABLE) + thêm rows 21-30 AVAILABLE
DO $$
DECLARE
    dummy_flight_id UUID := '4f66e925-466a-486c-b85c-827747cd24e2';
    dummy_user_id   UUID := 'a1b2c3d4-0000-0000-0000-000000000003';
    dummy_user_id_2 UUID := 'a1b2c3d4-0000-0000-0000-000000000004';
    row_idx      INT;
    seat_letter  CHAR(1);
    letters      CHAR(1)[] := ARRAY['A','B','C','D','E','F'];
    c_class      cabin_class;
    v_seat_id     UUID;
    v_ticket_id   UUID;
    v_booking_id  UUID;
    v_pnr         VARCHAR(10);
    v_seat_status seat_status;
    v_booking_user UUID;
BEGIN
    FOR row_idx IN 1..30 LOOP
        FOR i IN 1..6 LOOP
            seat_letter := letters[i];
            c_class := CASE WHEN row_idx <= 3 THEN 'BUSINESS'::cabin_class ELSE 'ECONOMY'::cabin_class END;

            IF row_idx <= 10 THEN
                v_seat_status := 'SOLD'::seat_status;
            ELSE
                v_seat_status := 'AVAILABLE'::seat_status;
            END IF;
            IF row_idx = 3 AND seat_letter = 'F' THEN
                v_seat_status := 'AVAILABLE'::seat_status;
            END IF;

            v_seat_id    := md5(dummy_flight_id::TEXT || '-' || row_idx || seat_letter)::UUID;
            v_booking_id := md5(dummy_user_id::TEXT || '-' || row_idx || seat_letter)::UUID;
            v_pnr        := 'KMLC' || LPAD(((row_idx - 1) * 6 + i)::TEXT, 2, '0');

            INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, version, created_at, updated_at)
            VALUES (v_seat_id, dummy_flight_id, row_idx || seat_letter, c_class, v_seat_status, 0, now(), now());

            IF v_seat_status = 'SOLD' THEN
                v_booking_user := CASE WHEN row_idx <= 5 THEN dummy_user_id ELSE dummy_user_id_2 END;

                INSERT INTO bookings (
                    id, user_id, flight_id, status, subtotal_amount,
                    discount_amount, total_amount, saga_id, expires_at, created_at, updated_at
                )
                VALUES (
                    v_booking_id,
                    v_booking_user,
                    dummy_flight_id,
                    CASE WHEN row_idx <= 5 THEN 'CONFIRMED'::booking_status ELSE 'PENDING_PAYMENT'::booking_status END,
                    1200000.00, 0.00, 1200000.00,
                    md5('saga-' || v_booking_id::TEXT)::UUID,
                    now() + INTERVAL '1 day', now(), now()
                );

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
                );
            END IF;
        END LOOP;
    END LOOP;
END $$;

-- 4. SINH ĐẦY ĐỦ GHẾ CHO TOÀN BỘ 36 CHUYẾN ĐỐI SOÁT + 4,800 CHUYẾN (+/- 7 NGÀY) THEO TỪNG TÀU BAY (68 - 360 GHẾ)
BEGIN;

CREATE TEMP TABLE tmp_flight_seat_specs (
    flight_id UUID PRIMARY KEY,
    max_seats INT NOT NULL,
    bus_rows INT NOT NULL,
    use_4col BOOLEAN NOT NULL,
    seed_hash INT NOT NULL,
    is_past BOOLEAN NOT NULL,
    is_cancelled BOOLEAN NOT NULL,
    id_prefix TEXT NOT NULL
) ON COMMIT DROP;

-- 4A. 36 chuyến đối soát (d0000000-0000-0000-0000-000000000001 .. 0036)
INSERT INTO tmp_flight_seat_specs
SELECT
    f.flight_id,
    f.max_seats,
    CASE WHEN f.max_seats < 100 THEN 2 WHEN f.max_seats < 180 THEN 3 WHEN f.max_seats < 250 THEN 4 ELSE 6 END,
    (f.max_seats < 100),
    (abs(hashtext(f.flight_id::text)) % 10000),
    f.is_past,
    f.is_cancelled,
    'cat-seat-'
FROM (
    VALUES
        ('d0000000-0000-0000-0000-000000000001'::uuid, 274, false, false),
        ('d0000000-0000-0000-0000-000000000002'::uuid, 230, false, false),
        ('d0000000-0000-0000-0000-000000000003'::uuid, 196, false, false),
        ('d0000000-0000-0000-0000-000000000004'::uuid, 184, true,  true),
        ('d0000000-0000-0000-0000-000000000005'::uuid, 305, true,  false),
        ('d0000000-0000-0000-0000-000000000006'::uuid, 180, true,  false),
        ('d0000000-0000-0000-0000-000000000007'::uuid, 170, true,  false),
        ('d0000000-0000-0000-0000-000000000008'::uuid, 210, false, false),
        ('d0000000-0000-0000-0000-000000000009'::uuid, 180, true,  false),
        ('d0000000-0000-0000-0000-000000000010'::uuid, 220, false, false),
        ('d0000000-0000-0000-0000-000000000011'::uuid, 184, false, false),
        ('d0000000-0000-0000-0000-000000000012'::uuid, 196, false, false),
        ('d0000000-0000-0000-0000-000000000013'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000014'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000015'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000016'::uuid, 274, false, false),
        ('d0000000-0000-0000-0000-000000000017'::uuid, 170, false, false),
        ('d0000000-0000-0000-0000-000000000018'::uuid, 210, false, false),
        ('d0000000-0000-0000-0000-000000000019'::uuid, 184, false, false),
        ('d0000000-0000-0000-0000-000000000020'::uuid, 230, false, false),
        ('d0000000-0000-0000-0000-000000000021'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000022'::uuid,  68, false, false),
        ('d0000000-0000-0000-0000-000000000023'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000024'::uuid, 196, false, false),
        ('d0000000-0000-0000-0000-000000000025'::uuid, 305, true,  false),
        ('d0000000-0000-0000-0000-000000000026'::uuid, 220, false, false),
        ('d0000000-0000-0000-0000-000000000027'::uuid, 184, false, false),
        ('d0000000-0000-0000-0000-000000000028'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000029'::uuid, 253, false, false),
        ('d0000000-0000-0000-0000-000000000030'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000031'::uuid, 180, false, false),
        ('d0000000-0000-0000-0000-000000000032'::uuid, 170, false, false),
        ('d0000000-0000-0000-0000-000000000033'::uuid, 274, false, false),
        ('d0000000-0000-0000-0000-000000000034'::uuid, 210, false, false),
        ('d0000000-0000-0000-0000-000000000035'::uuid, 230, false, false),
        ('d0000000-0000-0000-0000-000000000036'::uuid, 184, false, false)
) AS f(flight_id, max_seats, is_past, is_cancelled);

-- 4B. 4,800 chuyến bay đồng bộ với seed_02_flight.sql (8 hãng x 15 ngày x 40 chuyến)
WITH
params AS (
    SELECT
        now() AS current_ts,
        (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS today_utc
),
airline_planes(airline_idx, airline_code, plane_regs, plane_seats, plane_bus_rows) AS (
    VALUES
        (1, 'VN', ARRAY['VN-A890','VN-A891','VN-A861','VN-A899','VN-A321','VN-A332','VN-A868','VN-A355'], ARRAY[180,180,274,305,184,180,360,150], ARRAY[3,3,6,6,4,4,6,3]),
        (2, 'VJ', ARRAY['VN-A699','VN-A650','VN-A688','VN-A692','VN-A818','VN-A611'],                     ARRAY[180,230,180,220,360,180],         ARRAY[4,4,4,4,6,4]),
        (3, 'QH', ARRAY['VN-A588','VN-A592','VN-A819','VN-A595','VN-A598'],                               ARRAY[196,170,294,118,216],             ARRAY[4,3,6,3,4]),
        (4, 'VU', ARRAY['VN-A268','VN-A269','VN-A270','VN-A271'],                                         ARRAY[210,210,180,240],                 ARRAY[4,4,4,4]),
        (5, 'BL', ARRAY['VN-A561','VN-A562','VN-A563','VN-A564'],                                         ARRAY[180,180,220,150],                 ARRAY[4,4,4,3]),
        (6, '0V', ARRAY['VN-B219','VN-B220','VN-B221','VN-B222'],                                         ARRAY[ 68, 68, 72,120],                 ARRAY[2,2,2,3]),
        (7, 'SQ', ARRAY['9V-SMA', '9V-SMB', '9V-SCA', '9V-MGA'],                                          ARRAY[253,305,337,154],                 ARRAY[6,6,6,3]),
        (8, 'KE', ARRAY['HL7788', 'HL8345', 'HL8210', 'HL8092'],                                          ARRAY[277,360,184,272],                 ARRAY[6,6,4,6])
),
slot_times(slot_no, base_minute_of_day) AS (
    VALUES
        ( 1,   60), ( 2,  255), ( 3,  510), ( 4,  795), ( 5, 1140),
        ( 6,   30), ( 7,  225), ( 8,  450), ( 9,  765), (10, 1110),
        (11,   15), (12,   80), (13,  130), (14,  175), (15,  210),
        (16,  280), (17,  325), (18,  370), (19,  415), (20,  465),
        (21,  500), (22,  550), (23,  595), (24,  640), (25,  685),
        (26,  735), (27,  785), (28,  830), (29,  875), (30,  920),
        (31,  965), (32, 1010), (33, 1055), (34, 1095), (35, 1150),
        (36, 1195), (37, 1240), (38, 1285), (39, 1330), (40, 1375)
),
days AS (
    SELECT d AS day_offset FROM generate_series(-7, 7) AS d
),
grid AS (
    SELECT
        md5('aero-flight-' || ap.airline_code || '-d' || d.day_offset || '-s' || st.slot_no)::uuid AS flight_id,
        ap.plane_seats[((st.slot_no + d.day_offset + 7 + ap.airline_idx) % array_length(ap.plane_regs, 1)) + 1] AS max_seats,
        ap.plane_bus_rows[((st.slot_no + d.day_offset + 7 + ap.airline_idx) % array_length(ap.plane_regs, 1)) + 1] AS bus_rows,
        (p.today_utc + (d.day_offset || ' days')::interval + ((st.base_minute_of_day + (ap.airline_idx - 1) * 5) || ' minutes')::interval) AS dep_time,
        p.current_ts,
        d.day_offset,
        st.slot_no,
        ap.airline_idx
    FROM params p
    CROSS JOIN airline_planes ap
    CROSS JOIN days d
    CROSS JOIN slot_times st
)
INSERT INTO tmp_flight_seat_specs
SELECT
    g.flight_id,
    g.max_seats,
    g.bus_rows,
    (g.max_seats < 100) AS use_4col,
    (g.airline_idx * 97 + (g.day_offset + 7) * 31 + g.slot_no * 13) AS seed_hash,
    (g.dep_time <= g.current_ts - interval '45 minutes') AS is_past,
    ((g.slot_no > 10 OR g.dep_time <= g.current_ts) AND (g.slot_no + g.day_offset + 7 + g.airline_idx) % 23 = 0) AS is_cancelled,
    'aero-seat-'
FROM grid g;

-- Xóa vé & đơn booking mẫu BK-2026-8901..8930 trước khi đồng bộ lại ghế của các chuyến đối soát
DELETE FROM tickets
WHERE booking_id IN (
    SELECT ('b000' || n || '-0000-0000-0000-00000000' || n)::uuid
    FROM generate_series(8901, 8930) AS n
);

DELETE FROM bookings
WHERE id IN (
    SELECT ('b000' || n || '-0000-0000-0000-00000000' || n)::uuid
    FROM generate_series(8901, 8930) AS n
);

-- Giải phóng lock cũ trên các chuyến bay generated nếu còn sót từ phiên test trước
UPDATE seats
SET status = 'AVAILABLE', lock_token = NULL, locked_until = NULL, updated_at = NOW()
WHERE status = 'LOCKED'
  AND flight_id IN (SELECT flight_id FROM tmp_flight_seat_specs)
  AND id NOT IN (SELECT seat_id FROM tickets WHERE deleted_at IS NULL AND status <> 'VOIDED');

-- Dọn lại ghế cho các chuyến bay chưa có hoặc lệch số ghế so với max_seats của plane
WITH seat_counts AS (
    SELECT flight_id, COUNT(*)::int AS cnt
    FROM seats
    WHERE deleted_at IS NULL
    GROUP BY flight_id
),
flights_to_seed AS (
    SELECT spec.*
    FROM tmp_flight_seat_specs spec
    LEFT JOIN seat_counts sc ON sc.flight_id = spec.flight_id
    WHERE COALESCE(sc.cnt, 0) <> spec.max_seats
)
DELETE FROM seats s
USING flights_to_seed fts
WHERE s.flight_id = fts.flight_id
  AND s.id NOT IN (SELECT seat_id FROM tickets WHERE deleted_at IS NULL);

-- Set-based bulk insert: sinh chính xác max_seats ghế cho từng flight thiếu ghế
WITH seat_counts AS (
    SELECT flight_id, COUNT(*)::int AS cnt
    FROM seats
    WHERE deleted_at IS NULL
    GROUP BY flight_id
),
flights_to_seed AS (
    SELECT spec.*
    FROM tmp_flight_seat_specs spec
    LEFT JOIN seat_counts sc ON sc.flight_id = spec.flight_id
    WHERE COALESCE(sc.cnt, 0) <> spec.max_seats
),
expanded AS (
    SELECT
        fts.flight_id,
        fts.bus_rows,
        fts.use_4col,
        fts.seed_hash,
        fts.is_past,
        fts.is_cancelled,
        fts.id_prefix,
        idx,
        CASE WHEN fts.use_4col THEN 4 ELSE 6 END AS col_count,
        CASE WHEN fts.use_4col
             THEN (ARRAY['A','C','D','F'])[(idx % 4) + 1]
             ELSE (ARRAY['A','B','C','D','E','F'])[(idx % 6) + 1]
        END AS col_letter,
        ((idx / CASE WHEN fts.use_4col THEN 4 ELSE 6 END) + 1) AS row_num
    FROM flights_to_seed fts
    CROSS JOIN LATERAL generate_series(0, fts.max_seats - 1) AS idx
)
INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, lock_token, locked_until, version, created_at, updated_at)
SELECT
    md5(e.id_prefix || e.flight_id::text || '-' || e.row_num::text || e.col_letter)::uuid,
    e.flight_id,
    e.row_num::text || e.col_letter,
    CASE WHEN e.row_num <= e.bus_rows THEN 'BUSINESS'::cabin_class ELSE 'ECONOMY'::cabin_class END,
    CASE
        WHEN e.is_cancelled THEN 'AVAILABLE'::seat_status
        WHEN e.idx < 2 THEN 'AVAILABLE'::seat_status
        WHEN e.is_past AND ((e.idx * 37 + e.seed_hash) % 100) < 76 THEN 'SOLD'::seat_status
        WHEN NOT e.is_past AND e.idx >= e.col_count AND ((e.idx * 37 + e.seed_hash) % 100) < (15 + (e.seed_hash % 32)) THEN 'SOLD'::seat_status
        ELSE 'AVAILABLE'::seat_status
    END,
    NULL,
    NULL,
    0,
    NOW(),
    NOW()
FROM expanded e
ON CONFLICT (flight_id, seat_number) WHERE deleted_at IS NULL DO NOTHING;

COMMIT;

-- 5. 30 BOOKINGS CHÍNH (BK-2026-8901 .. BK-2026-8930) TRẢI ĐỀU TRONG 7 NGÀY GẦN NHẤT
INSERT INTO bookings (
    id, user_id, flight_id, voucher_id, status,
    subtotal_amount, discount_amount, total_amount,
    saga_id, expires_at, created_at, updated_at
) VALUES
    -- BK-2026-8901 .. 8916 (giữ nguyên ID & ngữ cảnh đối soát, cập nhật mốc +/- 7 ngày)
    ('b0008901-0000-0000-0000-000000008901', 'a1b2c3d4-0000-0000-0000-000000000101', 'd0000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-000000000102', 'CONFIRMED',       3300000.00, 200000.00, 3100000.00, 'ca008901-0000-0000-0000-000000008901', NOW() - INTERVAL '7 days' + INTERVAL '15 minutes', NOW() - INTERVAL '7 days', NOW()),
    ('b0008902-0000-0000-0000-000000008902', 'a1b2c3d4-0000-0000-0000-000000000102', 'd0000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-000000000105', 'CONFIRMED',       4200000.00, 500000.00, 3700000.00, 'ca008902-0000-0000-0000-000000008902', NOW() - INTERVAL '7 days' + INTERVAL '15 minutes', NOW() - INTERVAL '7 days', NOW()),
    ('b0008903-0000-0000-0000-000000008903', 'a1b2c3d4-0000-0000-0000-000000000103', 'd0000000-0000-0000-0000-000000000002', NULL,                                   'PENDING_PAYMENT', 1960000.00,      0.00, 1960000.00, 'ca008903-0000-0000-0000-000000008903', NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '10 minutes', NOW()),
    ('b0008904-0000-0000-0000-000000008904', 'a1b2c3d4-0000-0000-0000-000000000104', 'd0000000-0000-0000-0000-000000000003', 'ec000000-0000-0000-0000-000000000101', 'CONFIRMED',       4500000.00, 450000.00, 4050000.00, 'ca008904-0000-0000-0000-000000008904', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('b0008905-0000-0000-0000-000000008905', 'a1b2c3d4-0000-0000-0000-000000000105', 'd0000000-0000-0000-0000-000000000004', 'ec000000-0000-0000-0000-000000000103', 'CANCELLED',       2500000.00, 150000.00, 2350000.00, 'ca008905-0000-0000-0000-000000008905', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('b0008906-0000-0000-0000-000000008906', 'a1b2c3d4-0000-0000-0000-000000000106', 'd0000000-0000-0000-0000-000000000005', 'ec000000-0000-0000-0000-000000000111', 'CONFIRMED',       5070000.00, 300000.00, 4770000.00, 'ca008906-0000-0000-0000-000000008906', NOW() - INTERVAL '7 days' + INTERVAL '15 minutes', NOW() - INTERVAL '7 days', NOW()),
    ('b0008907-0000-0000-0000-000000008907', 'a1b2c3d4-0000-0000-0000-000000000107', 'd0000000-0000-0000-0000-000000000006', 'ec000000-0000-0000-0000-000000000107', 'CONFIRMED',       1150000.00,  80000.00, 1070000.00, 'ca008907-0000-0000-0000-000000008907', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('b0008908-0000-0000-0000-000000008908', 'a1b2c3d4-0000-0000-0000-000000000108', 'd0000000-0000-0000-0000-000000000008', 'ec000000-0000-0000-0000-000000000109', 'PENDING_PAYMENT', 3960000.00, 200000.00, 3760000.00, 'ca008908-0000-0000-0000-000000008908', NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '8 minutes', NOW()),
    ('b0008909-0000-0000-0000-000000008909', 'a1b2c3d4-0000-0000-0000-000000000109', 'd0000000-0000-0000-0000-000000000009', NULL,                                   'EXPIRED',         1320000.00,      0.00, 1320000.00, 'ca008909-0000-0000-0000-000000008909', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('b0008910-0000-0000-0000-000000008910', 'a1b2c3d4-0000-0000-0000-000000000110', 'd0000000-0000-0000-0000-000000000010', 'ec000000-0000-0000-0000-000000000106', 'CONFIRMED',       1840000.00, 100000.00, 1740000.00, 'ca008910-0000-0000-0000-000000008910', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('b0008911-0000-0000-0000-000000008911', 'a1b2c3d4-0000-0000-0000-000000000111', 'd0000000-0000-0000-0000-000000000011', 'ec000000-0000-0000-0000-000000000112', 'CONFIRMED',       2500000.00, 250000.00, 2250000.00, 'ca008911-0000-0000-0000-000000008911', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('b0008912-0000-0000-0000-000000008912', 'a1b2c3d4-0000-0000-0000-000000000112', 'd0000000-0000-0000-0000-000000000012', 'ec000000-0000-0000-0000-000000000110', 'CONFIRMED',       2960000.00, 180000.00, 2780000.00, 'ca008912-0000-0000-0000-000000008912', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('b0008913-0000-0000-0000-000000008913', 'a1b2c3d4-0000-0000-0000-000000000114', 'd0000000-0000-0000-0000-000000000016', NULL,                                   'PENDING_PAYMENT', 4400000.00,      0.00, 4400000.00, 'ca008913-0000-0000-0000-000000008913', NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '5 minutes', NOW()),
    ('b0008914-0000-0000-0000-000000008914', 'a1b2c3d4-0000-0000-0000-000000000116', 'd0000000-0000-0000-0000-000000000017', 'ec000000-0000-0000-0000-000000000113', 'CONFIRMED',       2240000.00, 120000.00, 2120000.00, 'ca008914-0000-0000-0000-000000008914', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('b0008915-0000-0000-0000-000000008915', 'a1b2c3d4-0000-0000-0000-000000000118', 'd0000000-0000-0000-0000-000000000029', 'ec000000-0000-0000-0000-000000000108', 'CONFIRMED',       5400000.00, 500000.00, 4900000.00, 'ca008915-0000-0000-0000-000000008915', NOW() - INTERVAL '1 day'  + INTERVAL '15 minutes', NOW() - INTERVAL '1 day',  NOW()),
    ('b0008916-0000-0000-0000-000000008916', 'a1b2c3d4-0000-0000-0000-000000000120', 'd0000000-0000-0000-0000-000000000025', 'ec000000-0000-0000-0000-000000000115', 'CANCELLED',       3380000.00, 200000.00, 3180000.00, 'ca008916-0000-0000-0000-000000008916', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),

    -- BK-2026-8917 .. 8930 (bổ sung dữ liệu đa dạng tuyến bay nội địa & quốc tế, nhiều hãng bay)
    ('b0008917-0000-0000-0000-000000008917', 'a1b2c3d4-0000-0000-0000-000000000121', 'd0000000-0000-0000-0000-000000000013', NULL,                                   'CONFIRMED',       2560000.00,      0.00, 2560000.00, 'ca008917-0000-0000-0000-000000008917', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    ('b0008918-0000-0000-0000-000000008918', 'a1b2c3d4-0000-0000-0000-000000000122', 'd0000000-0000-0000-0000-000000000014', 'ec000000-0000-0000-0000-000000000117', 'CONFIRMED',        980000.00,  50000.00,  930000.00, 'ca008918-0000-0000-0000-000000008918', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('b0008919-0000-0000-0000-000000008919', 'a1b2c3d4-0000-0000-0000-000000000123', 'd0000000-0000-0000-0000-000000000015', NULL,                                   'CONFIRMED',       2380000.00,      0.00, 2380000.00, 'ca008919-0000-0000-0000-000000008919', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    ('b0008920-0000-0000-0000-000000008920', 'a1b2c3d4-0000-0000-0000-000000000124', 'd0000000-0000-0000-0000-000000000018', NULL,                                   'CONFIRMED',       2400000.00,      0.00, 2400000.00, 'ca008920-0000-0000-0000-000000008920', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('b0008921-0000-0000-0000-000000008921', 'a1b2c3d4-0000-0000-0000-000000000125', 'd0000000-0000-0000-0000-000000000019', 'ec000000-0000-0000-0000-000000000118', 'CONFIRMED',       1780000.00, 100000.00, 1680000.00, 'ca008921-0000-0000-0000-000000008921', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    ('b0008922-0000-0000-0000-000000008922', 'a1b2c3d4-0000-0000-0000-000000000126', 'd0000000-0000-0000-0000-000000000020', NULL,                                   'PENDING_PAYMENT',  940000.00,      0.00,  940000.00, 'ca008922-0000-0000-0000-000000008922', NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '4 minutes', NOW()),
    ('b0008923-0000-0000-0000-000000008923', 'a1b2c3d4-0000-0000-0000-000000000127', 'd0000000-0000-0000-0000-000000000021', NULL,                                   'CONFIRMED',       3300000.00,      0.00, 3300000.00, 'ca008923-0000-0000-0000-000000008923', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('b0008924-0000-0000-0000-000000008924', 'a1b2c3d4-0000-0000-0000-000000000128', 'd0000000-0000-0000-0000-000000000022', 'ec000000-0000-0000-0000-000000000122', 'CONFIRMED',       3580000.00,  50000.00, 3530000.00, 'ca008924-0000-0000-0000-000000008924', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    ('b0008925-0000-0000-0000-000000008925', 'a1b2c3d4-0000-0000-0000-000000000130', 'd0000000-0000-0000-0000-000000000023', NULL,                                   'PAYMENT_FAILED',  1260000.00,      0.00, 1260000.00, 'ca008925-0000-0000-0000-000000008925', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('b0008926-0000-0000-0000-000000008926', 'a1b2c3d4-0000-0000-0000-000000000121', 'd0000000-0000-0000-0000-000000000024', NULL,                                   'CANCELLED',       7780000.00,      0.00, 7780000.00, 'ca008926-0000-0000-0000-000000008926', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    ('b0008927-0000-0000-0000-000000008927', 'a1b2c3d4-0000-0000-0000-000000000122', 'd0000000-0000-0000-0000-000000000026', NULL,                                   'CONFIRMED',       1490000.00,      0.00, 1490000.00, 'ca008927-0000-0000-0000-000000008927', NOW() - INTERVAL '1 day'  + INTERVAL '15 minutes', NOW() - INTERVAL '1 day',  NOW()),
    ('b0008928-0000-0000-0000-000000008928', 'a1b2c3d4-0000-0000-0000-000000000127', 'd0000000-0000-0000-0000-000000000027', NULL,                                   'CONFIRMED',       1580000.00,      0.00, 1580000.00, 'ca008928-0000-0000-0000-000000008928', NOW() - INTERVAL '1 day'  + INTERVAL '15 minutes', NOW() - INTERVAL '1 day',  NOW()),
    ('b0008929-0000-0000-0000-000000008929', 'a1b2c3d4-0000-0000-0000-000000000128', 'd0000000-0000-0000-0000-000000000028', NULL,                                   'PENDING_PAYMENT',  780000.00,      0.00,  780000.00, 'ca008929-0000-0000-0000-000000008929', NOW() + INTERVAL '2 hours',                       NOW() - INTERVAL '3 minutes', NOW()),
    ('b0008930-0000-0000-0000-000000008930', 'a1b2c3d4-0000-0000-0000-000000000128', md5('aero-flight-KE-d2-s36')::uuid, 'ec000000-0000-0000-0000-000000000119', 'CONFIRMED', 14450000.00, 250000.00, 14200000.00, 'ca008930-0000-0000-0000-000000008930', NOW() - INTERVAL '12 hours' + INTERVAL '15 minutes', NOW() - INTERVAL '12 hours', NOW())
ON CONFLICT (id) DO UPDATE SET
    voucher_id = EXCLUDED.voucher_id,
    status = EXCLUDED.status,
    subtotal_amount = EXCLUDED.subtotal_amount,
    discount_amount = EXCLUDED.discount_amount,
    total_amount = EXCLUDED.total_amount,
    expires_at = EXCLUDED.expires_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();

-- 6. GHẾ NGỒI & VÉ HÀNH KHÁCH CHO 30 BOOKINGS CHÍNH
DO $$
DECLARE
    rec RECORD;
    v_seat_id UUID;
    v_ticket_id UUID;
BEGIN
    FOR rec IN (
        SELECT * FROM (
            VALUES
                -- BK-2026-8901
                ('b0008901-0000-0000-0000-000000008901'::uuid, 'd0000000-0000-0000-0000-000000000001'::uuid, '12A', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8901A', 'Nguyễn Văn An', 'enc:id:079095001234'),
                ('b0008901-0000-0000-0000-000000008901'::uuid, 'd0000000-0000-0000-0000-000000000001'::uuid, '12B', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8901B', 'Nguyễn Minh Khôi', 'enc:id:079098005678'),
                -- BK-2026-8902
                ('b0008902-0000-0000-0000-000000008902'::uuid, 'd0000000-0000-0000-0000-000000000001'::uuid, '2A',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8902',  'Trần Thị Bình', 'enc:id:001192003456'),
                -- BK-2026-8903
                ('b0008903-0000-0000-0000-000000008903'::uuid, 'd0000000-0000-0000-0000-000000000002'::uuid, '15C', 'ECONOMY'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8903A', 'Lê Hoàng Long', 'enc:id:048096007890'),
                ('b0008903-0000-0000-0000-000000008903'::uuid, 'd0000000-0000-0000-0000-000000000002'::uuid, '15D', 'ECONOMY'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8903B', 'Lê Thanh Tâm', 'enc:id:048099007891'),
                -- BK-2026-8904
                ('b0008904-0000-0000-0000-000000008904'::uuid, 'd0000000-0000-0000-0000-000000000003'::uuid, '1C',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8904',  'Phạm Minh Tuấn', 'enc:id:001090009988'),
                -- BK-2026-8905
                ('b0008905-0000-0000-0000-000000008905'::uuid, 'd0000000-0000-0000-0000-000000000004'::uuid, '18A', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8905A', 'Hoàng Mai Hương', 'enc:id:036197004321'),
                ('b0008905-0000-0000-0000-000000008905'::uuid, 'd0000000-0000-0000-0000-000000000004'::uuid, '18B', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8905B', 'Hoàng Quốc Việt', 'enc:id:036195004322'),
                -- BK-2026-8906
                ('b0008906-0000-0000-0000-000000008906'::uuid, 'd0000000-0000-0000-0000-000000000005'::uuid, '8A',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8906A', 'Vũ Đăng Khoa', 'enc:id:001091005544'),
                ('b0008906-0000-0000-0000-000000008906'::uuid, 'd0000000-0000-0000-0000-000000000005'::uuid, '8B',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8906B', 'Vũ Minh Châu', 'enc:id:001194005545'),
                ('b0008906-0000-0000-0000-000000008906'::uuid, 'd0000000-0000-0000-0000-000000000005'::uuid, '8C',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8906C', 'Vũ Gia Bảo', 'enc:id:001215005546'),
                -- BK-2026-8907
                ('b0008907-0000-0000-0000-000000008907'::uuid, 'd0000000-0000-0000-0000-000000000006'::uuid, '22F', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8907',  'Đỗ Thùy Linh', 'enc:id:079199006677'),
                -- BK-2026-8908
                ('b0008908-0000-0000-0000-000000008908'::uuid, 'd0000000-0000-0000-0000-000000000008'::uuid, '3A',  'BUSINESS'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8908A', 'Bùi Anh Đức', 'enc:id:079088001122'),
                ('b0008908-0000-0000-0000-000000008908'::uuid, 'd0000000-0000-0000-0000-000000000008'::uuid, '3B',  'BUSINESS'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8908B', 'Bùi Ngọc Diệp', 'enc:id:079191001123'),
                -- BK-2026-8909
                ('b0008909-0000-0000-0000-000000008909'::uuid, 'd0000000-0000-0000-0000-000000000009'::uuid, '19E', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8909',  'Ngô Phương Thảo', 'enc:id:048198002233'),
                -- BK-2026-8910
                ('b0008910-0000-0000-0000-000000008910'::uuid, 'd0000000-0000-0000-0000-000000000010'::uuid, '11A', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8910A', 'Dương Trường Sơn', 'enc:id:001093007788'),
                ('b0008910-0000-0000-0000-000000008910'::uuid, 'd0000000-0000-0000-0000-000000000010'::uuid, '11B', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8910B', 'Dương Hải Yến', 'enc:id:001195007789'),
                -- BK-2026-8911
                ('b0008911-0000-0000-0000-000000008911'::uuid, 'd0000000-0000-0000-0000-000000000011'::uuid, '4F',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8911',  'Lý Khánh Vy', 'enc:id:079197008899'),
                -- BK-2026-8912
                ('b0008912-0000-0000-0000-000000008912'::uuid, 'd0000000-0000-0000-0000-000000000012'::uuid, '9C',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8912A', 'Trương Quang Hải', 'enc:id:001092003344'),
                ('b0008912-0000-0000-0000-000000008912'::uuid, 'd0000000-0000-0000-0000-000000000012'::uuid, '9D',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8912B', 'Trương Bảo Trâm', 'enc:id:001196003345'),
                -- BK-2026-8913
                ('b0008913-0000-0000-0000-000000008913'::uuid, 'd0000000-0000-0000-0000-000000000016'::uuid, '2D',  'BUSINESS'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8913',  'Phan Tuấn Kiệt', 'enc:id:079094005566'),
                -- BK-2026-8914
                ('b0008914-0000-0000-0000-000000008914'::uuid, 'd0000000-0000-0000-0000-000000000017'::uuid, '14A', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8914A', 'Trịnh Quốc Hưng', 'enc:id:001089004411'),
                ('b0008914-0000-0000-0000-000000008914'::uuid, 'd0000000-0000-0000-0000-000000000017'::uuid, '14B', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8914B', 'Trịnh Thu Thủy', 'enc:id:001193004412'),
                -- BK-2026-8915
                ('b0008915-0000-0000-0000-000000008915'::uuid, 'd0000000-0000-0000-0000-000000000029'::uuid, '1A',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8915',  'Hồ Tùng Lâm', 'enc:id:079091009900'),
                -- BK-2026-8916
                ('b0008916-0000-0000-0000-000000008916'::uuid, 'd0000000-0000-0000-0000-000000000025'::uuid, '25B', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8916A', 'Cao Đức Thắng', 'enc:id:038095001212'),
                ('b0008916-0000-0000-0000-000000008916'::uuid, 'd0000000-0000-0000-0000-000000000025'::uuid, '25C', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8916B', 'Cao Minh Nhật', 'enc:id:038097001213'),

                -- BK-2026-8917 .. 8930
                ('b0008917-0000-0000-0000-000000008917'::uuid, 'd0000000-0000-0000-0000-000000000013'::uuid, '10A', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8917A', 'Võ Nhật Minh', 'enc:id:079093001701'),
                ('b0008917-0000-0000-0000-000000008917'::uuid, 'd0000000-0000-0000-0000-000000000013'::uuid, '10B', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8917B', 'Võ Minh Anh', 'enc:id:079195001702'),
                ('b0008918-0000-0000-0000-000000008918'::uuid, 'd0000000-0000-0000-0000-000000000014'::uuid, '11C', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8918',  'Lê Bảo Châu', 'enc:id:079198001801'),
                ('b0008919-0000-0000-0000-000000008919'::uuid, 'd0000000-0000-0000-0000-000000000015'::uuid, '14D', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8919A', 'Đặng Duy Khánh', 'enc:id:001090001901'),
                ('b0008919-0000-0000-0000-000000008919'::uuid, 'd0000000-0000-0000-0000-000000000015'::uuid, '14E', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8919B', 'Đặng Phương Vy', 'enc:id:001192001902'),
                ('b0008920-0000-0000-0000-000000008920'::uuid, 'd0000000-0000-0000-0000-000000000018'::uuid, '2A',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8920',  'Nguyễn Hải Yến', 'enc:id:079187002001'),
                ('b0008921-0000-0000-0000-000000008921'::uuid, 'd0000000-0000-0000-0000-000000000019'::uuid, '16A', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8921A', 'Huỳnh Tấn Đạt', 'enc:id:079094002101'),
                ('b0008921-0000-0000-0000-000000008921'::uuid, 'd0000000-0000-0000-0000-000000000019'::uuid, '16B', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8921B', 'Huỳnh Ngọc Hân', 'enc:id:079196002102'),
                ('b0008922-0000-0000-0000-000000008922'::uuid, 'd0000000-0000-0000-0000-000000000020'::uuid, '17F', 'ECONOMY'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8922',  'Bùi Tuyết Mai', 'enc:id:001196002201'),
                ('b0008923-0000-0000-0000-000000008923'::uuid, 'd0000000-0000-0000-0000-000000000021'::uuid, '1D',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8923',  'David Tan Wei Jie', 'enc:pp:SG8812345'),
                ('b0008924-0000-0000-0000-000000008924'::uuid, 'd0000000-0000-0000-0000-000000000022'::uuid, '5A',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8924A', 'Park Ji-yeon', 'enc:pp:KR9920112'),
                ('b0008924-0000-0000-0000-000000008924'::uuid, 'd0000000-0000-0000-0000-000000000022'::uuid, '5C',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8924B', 'Kim Soo-jin', 'enc:pp:KR9920113'),
                ('b0008925-0000-0000-0000-000000008925'::uuid, 'd0000000-0000-0000-0000-000000000023'::uuid, '19A', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8925',  'Võ Minh Tâm', 'enc:id:079097002501'),
                ('b0008926-0000-0000-0000-000000008926'::uuid, 'd0000000-0000-0000-0000-000000000024'::uuid, '3C',  'BUSINESS'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8926A', 'Võ Nhật Minh', 'enc:id:079093001701'),
                ('b0008926-0000-0000-0000-000000008926'::uuid, 'd0000000-0000-0000-0000-000000000024'::uuid, '3D',  'BUSINESS'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8926B', 'Trần Quốc Trung', 'enc:id:079092002602'),
                ('b0008927-0000-0000-0000-000000008927'::uuid, 'd0000000-0000-0000-0000-000000000026'::uuid, '20B', 'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8927',  'Lê Bảo Châu', 'enc:id:079198001801'),
                ('b0008928-0000-0000-0000-000000008928'::uuid, 'd0000000-0000-0000-0000-000000000027'::uuid, '7A',  'ECONOMY'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8928',  'David Tan Wei Jie', 'enc:pp:SG8812345'),
                ('b0008929-0000-0000-0000-000000008929'::uuid, 'd0000000-0000-0000-0000-000000000028'::uuid, '12E', 'ECONOMY'::cabin_class, 'LOCKED'::seat_status, 'LOCKED'::ticket_status, 'AERO8929',  'Park Ji-yeon', 'enc:pp:KR9920112'),
                ('b0008930-0000-0000-0000-000000008930'::uuid, md5('aero-flight-KE-d2-s36')::uuid,             '5A',  'BUSINESS'::cabin_class, 'SOLD'::seat_status, 'ISSUED'::ticket_status, 'AERO8930',  'Park Ji-yeon', 'enc:pp:KR9920112')
        ) AS t(booking_id, flight_id, seat_number, c_class, s_status, t_status, pnr_code, full_name, id_doc)
    ) LOOP
        v_seat_id   := md5((CASE WHEN rec.flight_id::text LIKE 'd0000000-%' THEN 'cat-seat-' ELSE 'aero-seat-' END) || rec.flight_id::text || '-' || rec.seat_number)::uuid;
        v_ticket_id := md5('cat-ticket-' || rec.pnr_code)::uuid;

        INSERT INTO seats (id, flight_id, seat_number, cabin_class, status, lock_token, locked_until, version, created_at, updated_at)
        VALUES (
            v_seat_id,
            rec.flight_id,
            rec.seat_number,
            rec.c_class,
            rec.s_status,
            CASE WHEN rec.s_status = 'LOCKED' THEN rec.booking_id ELSE NULL END,
            CASE WHEN rec.s_status = 'LOCKED' THEN NOW() + INTERVAL '2 hours' ELSE NULL END,
            0, NOW(), NOW()
        )
        ON CONFLICT (flight_id, seat_number) WHERE deleted_at IS NULL DO UPDATE SET
            status = EXCLUDED.status,
            lock_token = EXCLUDED.lock_token,
            locked_until = EXCLUDED.locked_until,
            updated_at = NOW()
        RETURNING id INTO v_seat_id;

        INSERT INTO tickets (
            id, booking_id, seat_id, pnr_code, status, cabin_class,
            passenger_full_name, passenger_identity_document, issued_at, created_at, updated_at
        )
        VALUES (
            v_ticket_id,
            rec.booking_id,
            v_seat_id,
            rec.pnr_code,
            rec.t_status,
            rec.c_class,
            rec.full_name,
            rec.id_doc,
            CASE WHEN rec.t_status = 'ISSUED' THEN NOW() - INTERVAL '1 hour' ELSE NULL END,
            NOW(), NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
            status = EXCLUDED.status,
            passenger_full_name = EXCLUDED.passenger_full_name,
            updated_at = NOW();
    END LOOP;
END $$;
