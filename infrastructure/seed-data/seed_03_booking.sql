-- ============================================================================
-- SEED DATA: Booking & Seat Service (PostgreSQL - booking_db)
-- Đồng bộ toàn bộ 16 Bookings, Vé hành khách, Ghế ngồi từ adminMockData.js + E2E tests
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

-- 2. BOOKINGS cho E2E/Isolated tests
INSERT INTO bookings (
    id, user_id, flight_id, voucher_id, status, subtotal_amount, discount_amount, total_amount, saga_id, expires_at, created_at, updated_at
) VALUES 
    ('b1b2c3d4-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000003', 'f1b2c3d4-0000-0000-0000-000000000123', NULL, 'CONFIRMED', 1500000.00, 0.00, 1500000.00, 'ca1b2c3d-0000-0000-0000-000000000001', NOW() + INTERVAL '1 day', NOW(), NOW()),
    ('b1b2c3d4-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000003', 'f1b2c3d4-0000-0000-0000-000000000123', NULL, 'PENDING_PAYMENT', 1500000.00, 0.00, 1500000.00, 'ca1b2c3d-0000-0000-0000-000000000002', NOW() + INTERVAL '15 minutes', NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 3. TICKETS cho E2E/Isolated tests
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

-- 5. 16 BOOKINGS CHÍNH TỪ adminMockData.js (BK-2026-8901 .. BK-2026-8916)
INSERT INTO bookings (
    id, user_id, flight_id, voucher_id, status,
    subtotal_amount, discount_amount, total_amount,
    saga_id, expires_at, created_at, updated_at
) VALUES
    -- BK-2026-8901 (VN214, u-pass-01, CONFIRMED)
    ('b0008901-0000-0000-0000-000000008901', 'a1b2c3d4-0000-0000-0000-000000000101', 'd0000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-000000000102', 'CONFIRMED', 3300000.00, 200000.00, 3100000.00, 'ca008901-0000-0000-0000-000000008901', NOW() - INTERVAL '14 days' + INTERVAL '15 minutes', NOW() - INTERVAL '14 days', NOW()),
    -- BK-2026-8902 (VN214, u-pass-02, CONFIRMED)
    ('b0008902-0000-0000-0000-000000008902', 'a1b2c3d4-0000-0000-0000-000000000102', 'd0000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-000000000105', 'CONFIRMED', 4200000.00, 500000.00, 3700000.00, 'ca008902-0000-0000-0000-000000008902', NOW() - INTERVAL '13 days' + INTERVAL '15 minutes', NOW() - INTERVAL '13 days', NOW()),
    -- BK-2026-8903 (VJ132, u-pass-03, PENDING_PAYMENT)
    ('b0008903-0000-0000-0000-000000008903', 'a1b2c3d4-0000-0000-0000-000000000103', 'd0000000-0000-0000-0000-000000000002', NULL, 'PENDING_PAYMENT', 1960000.00, 0.00, 1960000.00, 'ca008903-0000-0000-0000-000000008903', NOW() + INTERVAL '2 hours', NOW() - INTERVAL '10 minutes', NOW()),
    -- BK-2026-8904 (QH208, u-pass-04, CONFIRMED)
    ('b0008904-0000-0000-0000-000000008904', 'a1b2c3d4-0000-0000-0000-000000000104', 'd0000000-0000-0000-0000-000000000003', NULL, 'CONFIRMED', 4500000.00, 450000.00, 4050000.00, 'ca008904-0000-0000-0000-000000008904', NOW() - INTERVAL '11 days' + INTERVAL '15 minutes', NOW() - INTERVAL '11 days', NOW()),
    -- BK-2026-8905 (VN159, u-pass-05, CANCELLED)
    ('b0008905-0000-0000-0000-000000008905', 'a1b2c3d4-0000-0000-0000-000000000105', 'd0000000-0000-0000-0000-000000000004', 'ec000000-0000-0000-0000-000000000103', 'CANCELLED', 2500000.00, 150000.00, 2350000.00, 'ca008905-0000-0000-0000-000000008905', NOW() - INTERVAL '12 days' + INTERVAL '15 minutes', NOW() - INTERVAL '12 days', NOW()),
    -- BK-2026-8906 (VN202, u-pass-06, CONFIRMED)
    ('b0008906-0000-0000-0000-000000008906', 'a1b2c3d4-0000-0000-0000-000000000106', 'd0000000-0000-0000-0000-000000000005', 'ec000000-0000-0000-0000-000000000111', 'CONFIRMED', 5070000.00, 300000.00, 4770000.00, 'ca008906-0000-0000-0000-000000008906', NOW() - INTERVAL '15 days' + INTERVAL '15 minutes', NOW() - INTERVAL '15 days', NOW()),
    -- BK-2026-8907 (VJ120, u-pass-07, CONFIRMED)
    ('b0008907-0000-0000-0000-000000008907', 'a1b2c3d4-0000-0000-0000-000000000107', 'd0000000-0000-0000-0000-000000000006', 'ec000000-0000-0000-0000-000000000107', 'CONFIRMED', 1150000.00, 80000.00, 1070000.00, 'ca008907-0000-0000-0000-000000008907', NOW() - INTERVAL '10 days' + INTERVAL '15 minutes', NOW() - INTERVAL '10 days', NOW()),
    -- BK-2026-8908 (VU782, u-pass-08, PENDING_PAYMENT)
    ('b0008908-0000-0000-0000-000000008908', 'a1b2c3d4-0000-0000-0000-000000000108', 'd0000000-0000-0000-0000-000000000008', 'ec000000-0000-0000-0000-000000000102', 'PENDING_PAYMENT', 3960000.00, 200000.00, 3760000.00, 'ca008908-0000-0000-0000-000000008908', NOW() + INTERVAL '2 hours', NOW() - INTERVAL '8 minutes', NOW()),
    -- BK-2026-8909 (VN118, u-pass-09, EXPIRED)
    ('b0008909-0000-0000-0000-000000008909', 'a1b2c3d4-0000-0000-0000-000000000109', 'd0000000-0000-0000-0000-000000000009', NULL, 'EXPIRED', 1320000.00, 0.00, 1320000.00, 'ca008909-0000-0000-0000-000000008909', NOW() - INTERVAL '5 days' + INTERVAL '15 minutes', NOW() - INTERVAL '5 days', NOW()),
    -- BK-2026-8910 (VJ388, u-pass-10, CONFIRMED)
    ('b0008910-0000-0000-0000-000000008910', 'a1b2c3d4-0000-0000-0000-000000000110', 'd0000000-0000-0000-0000-000000000010', 'ec000000-0000-0000-0000-000000000106', 'CONFIRMED', 1840000.00, 100000.00, 1740000.00, 'ca008910-0000-0000-0000-000000008910', NOW() - INTERVAL '6 days' + INTERVAL '15 minutes', NOW() - INTERVAL '6 days', NOW()),
    -- BK-2026-8911 (VN651, u-pass-11, CONFIRMED)
    ('b0008911-0000-0000-0000-000000008911', 'a1b2c3d4-0000-0000-0000-000000000111', 'd0000000-0000-0000-0000-000000000011', NULL, 'CONFIRMED', 2500000.00, 250000.00, 2250000.00, 'ca008911-0000-0000-0000-000000008911', NOW() - INTERVAL '4 days' + INTERVAL '15 minutes', NOW() - INTERVAL '4 days', NOW()),
    -- BK-2026-8912 (QH152, u-pass-12, CONFIRMED)
    ('b0008912-0000-0000-0000-000000008912', 'a1b2c3d4-0000-0000-0000-000000000112', 'd0000000-0000-0000-0000-000000000012', 'ec000000-0000-0000-0000-000000000110', 'CONFIRMED', 2960000.00, 180000.00, 2780000.00, 'ca008912-0000-0000-0000-000000008912', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW()),
    -- BK-2026-8913 (VN220, u-pass-14, PENDING_PAYMENT)
    ('b0008913-0000-0000-0000-000000008913', 'a1b2c3d4-0000-0000-0000-000000000114', 'd0000000-0000-0000-0000-000000000016', NULL, 'PENDING_PAYMENT', 4400000.00, 0.00, 4400000.00, 'ca008913-0000-0000-0000-000000008913', NOW() + INTERVAL '2 hours', NOW() - INTERVAL '5 minutes', NOW()),
    -- BK-2026-8914 (QH241, u-pass-16, CONFIRMED)
    ('b0008914-0000-0000-0000-000000008914', 'a1b2c3d4-0000-0000-0000-000000000116', 'd0000000-0000-0000-0000-000000000017', 'ec000000-0000-0000-0000-000000000113', 'CONFIRMED', 2240000.00, 120000.00, 2120000.00, 'ca008914-0000-0000-0000-000000008914', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes', NOW() - INTERVAL '2 days', NOW()),
    -- BK-2026-8915 (SQ178, u-pass-18, CONFIRMED)
    ('b0008915-0000-0000-0000-000000008915', 'a1b2c3d4-0000-0000-0000-000000000118', 'd0000000-0000-0000-0000-000000000029', 'ec000000-0000-0000-0000-000000000108', 'CONFIRMED', 5400000.00, 500000.00, 4900000.00, 'ca008915-0000-0000-0000-000000008915', NOW() - INTERVAL '1 day' + INTERVAL '15 minutes', NOW() - INTERVAL '1 day', NOW()),
    -- BK-2026-8916 (VN256, u-pass-20, CANCELLED)
    ('b0008916-0000-0000-0000-000000008916', 'a1b2c3d4-0000-0000-0000-000000000120', 'd0000000-0000-0000-0000-000000000025', 'ec000000-0000-0000-0000-000000000102', 'CANCELLED', 3380000.00, 200000.00, 3180000.00, 'ca008916-0000-0000-0000-000000008916', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', NOW() - INTERVAL '3 days', NOW())
ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status,
    subtotal_amount = EXCLUDED.subtotal_amount,
    discount_amount = EXCLUDED.discount_amount,
    total_amount = EXCLUDED.total_amount,
    expires_at = EXCLUDED.expires_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();

-- 6. GHẾ NGỒI & VÉ HÀNH KHÁCH CHO 16 BOOKINGS TỪ adminMockData.js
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
                ('b0008916-0000-0000-0000-000000008916'::uuid, 'd0000000-0000-0000-0000-000000000025'::uuid, '25C', 'ECONOMY'::cabin_class, 'AVAILABLE'::seat_status, 'VOIDED'::ticket_status, 'AERO8916B', 'Cao Minh Nhật', 'enc:id:038097001213')
        ) AS t(booking_id, flight_id, seat_number, c_class, s_status, t_status, pnr_code, full_name, id_doc)
    ) LOOP
        v_seat_id   := md5('cat-seat-' || rec.flight_id::text || '-' || rec.seat_number)::uuid;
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
