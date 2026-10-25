-- ============================================================================
-- SEED DATA: Flight Catalog Service (PostgreSQL - flight_db)
-- Đồng bộ toàn bộ 8 Hãng bay, 15 Sân bay, 21 Tàu bay, 40 Chuyến bay từ adminMockData.js
-- ============================================================================
\c flight_db;

-- 1. AIRLINES (8 hãng hàng không từ adminMockData.js)
INSERT INTO airlines (id, code, name, country, status)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'VN', 'Vietnam Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000002', 'VJ', 'VietJet Air', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000003', 'QH', 'Bamboo Airways', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000004', 'VU', 'Vietravel Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000005', 'BL', 'Pacific Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000006', '0V', 'VASCO (Vietnam Air Services)', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000007', 'SQ', 'Singapore Airlines', 'Singapore', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000008', 'KE', 'Korean Air', 'South Korea', 'INACTIVE')
ON CONFLICT (code) WHERE deleted_at IS NULL DO UPDATE SET
    name = EXCLUDED.name,
    country = EXCLUDED.country,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 2. AIRPORTS (15 sân bay từ adminMockData.js)
INSERT INTO airports (id, iata_code, icao_code, name, city, country, timezone, status)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'SGN', 'VVTS', 'Sân bay Quốc tế Tân Sơn Nhất', 'TP. Hồ Chí Minh', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000002', 'HAN', 'VVNB', 'Sân bay Quốc tế Nội Bài', 'Hà Nội', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000003', 'DAD', 'VVDN', 'Sân bay Quốc tế Đà Nẵng', 'Đà Nẵng', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000004', 'CXR', 'VVCR', 'Sân bay Quốc tế Cam Ranh', 'Khánh Hòa', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000005', 'PQC', 'VVPQ', 'Sân bay Quốc tế Phú Quốc', 'Kiên Giang', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000006', 'HPH', 'VVCI', 'Sân bay Quốc tế Cát Bi', 'Hải Phòng', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000007', 'HUI', 'VVPB', 'Sân bay Quốc tế Phú Bài', 'Thừa Thiên Huế', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000008', 'VCA', 'VVCT', 'Sân bay Quốc tế Cần Thơ', 'Cần Thơ', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000009', 'DLI', 'VVDL', 'Sân bay Liên Khương', 'Lâm Đồng (Đà Lạt)', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000010', 'UIH', 'VVPC', 'Sân bay Phù Cát', 'Bình Định (Quy Nhơn)', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000011', 'VII', 'VVVH', 'Sân bay Quốc tế Vinh', 'Nghệ An', 'Vietnam', 'Asia/Ho_Chi_Minh', 'UNDER_MAINTENANCE'),
    ('b0000000-0000-0000-0000-000000000012', 'THD', 'VVTX', 'Sân bay Thọ Xuân', 'Thanh Hóa', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000013', 'VDO', 'VVVD', 'Sân bay Quốc tế Vân Đồn', 'Quảng Ninh', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000014', 'BMV', 'VVBM', 'Sân bay Buôn Ma Thuột', 'Đắk Lắk', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000015', 'VCS', 'VVCS', 'Sân bay Côn Đảo', 'Bà Rịa - Vũng Tàu', 'Vietnam', 'Asia/Ho_Chi_Minh', 'UNDER_MAINTENANCE')
ON CONFLICT (iata_code) WHERE deleted_at IS NULL DO UPDATE SET
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    country = EXCLUDED.country,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 3. PLANES (Đội tàu bay từ adminMockData.js + tàu bay E2E tests)
CREATE OR REPLACE FUNCTION seed_build_cabin_layout(p_max_seats INT, p_model TEXT) RETURNS JSONB AS $$
DECLARE
    v_total_rows INT := CEIL(p_max_seats / 6.0);
    v_rows JSONB := '[]'::JSONB;
    v_seats JSONB;
    v_cols TEXT[] := ARRAY['A', 'B', 'C', 'D', 'E', 'F'];
    v_count INT := 0;
    r INT;
    c TEXT;
    v_class TEXT;
BEGIN
    FOR r IN 1..v_total_rows LOOP
        v_seats := '[]'::JSONB;
        v_class := CASE WHEN r <= 4 THEN 'BUSINESS' ELSE 'ECONOMY' END;
        FOREACH c IN ARRAY v_cols LOOP
            IF v_count < p_max_seats THEN
                v_seats := v_seats || jsonb_build_object('number', r || c, 'cabinClass', v_class);
                v_count := v_count + 1;
            END IF;
        END LOOP;
        v_rows := v_rows || jsonb_build_object('row', r, 'rowNumber', r, 'seats', v_seats);
    END LOOP;
    RETURN jsonb_build_object('model', p_model, 'rows', v_rows);
END;
$$ LANGUAGE plpgsql;

INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
SELECT
    p.id, al.id, p.reg_code, p.max_seats, seed_build_cabin_layout(p.max_seats, p.model), p.status::plane_status
FROM (
    VALUES
        -- Tàu bay E2E / Postman tests
        ('c0000000-0000-0000-0000-000000000001'::uuid, 'VN', 'VN-A890', 180, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000002'::uuid, 'VN', 'VN-A891', 180, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000003'::uuid, 'VJ', 'VN-A699', 180, 'Airbus A320-200', 'ACTIVE'),
        -- 18 Tàu bay từ adminMockData.js (pl-01 .. pl-18)
        ('c0000000-0000-0000-0000-000000000101'::uuid, 'VN', 'VN-A861', 274, 'Boeing 787-9 Dreamliner', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000102'::uuid, 'VN', 'VN-A899', 305, 'Airbus A350-900 XWB', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000103'::uuid, 'VN', 'VN-A321', 184, 'Airbus A321neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000104'::uuid, 'VN', 'VN-A332', 180, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000105'::uuid, 'VJ', 'VN-A650', 230, 'Airbus A321neo ACF', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000106'::uuid, 'VJ', 'VN-A688', 180, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000107'::uuid, 'VJ', 'VN-A692', 220, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000108'::uuid, 'VJ', 'VN-A818', 360, 'Airbus A330-300', 'MAINTENANCE'),
        ('c0000000-0000-0000-0000-000000000004'::uuid, 'QH', 'VN-A588', 196, 'Airbus A321neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000110'::uuid, 'QH', 'VN-A592', 170, 'Airbus A320neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000111'::uuid, 'VU', 'VN-A268', 210, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000112'::uuid, 'VU', 'VN-A269', 210, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000113'::uuid, 'BL', 'VN-A561', 180, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000114'::uuid, '0V', 'VN-B219', 68,  'ATR 72-500', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000115'::uuid, 'VN', 'VN-A390', 184, 'Airbus A321neo', 'MAINTENANCE'),
        ('c0000000-0000-0000-0000-000000000116'::uuid, 'VJ', 'VN-A611', 180, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000117'::uuid, 'SQ', '9V-SMA',  253, 'Airbus A350-900', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000118'::uuid, 'KE', 'HL7619',  277, 'Boeing 777-300ER', 'RETIRED')
) AS p(id, airline_code, reg_code, max_seats, model, status)
JOIN airlines al ON al.code = p.airline_code AND al.deleted_at IS NULL
ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO UPDATE SET
    max_seats = EXCLUDED.max_seats,
    cabin_layout = EXCLUDED.cabin_layout,
    status = EXCLUDED.status,
    updated_at = NOW();

DROP FUNCTION IF EXISTS seed_build_cabin_layout(INT, TEXT);

-- 4. FLIGHTS (4 chuyến bay E2E tests + 36 chuyến bay từ adminMockData.js)
INSERT INTO flights (
    id, flight_number, airline_id, plane_id,
    departure_airport_id, arrival_airport_id,
    departure_time, arrival_time, status,
    base_price_economy, base_price_business
)
SELECT
    f.id, f.flight_number, al.id, pl.id,
    dep.id, arr.id,
    f.dep_time::timestamptz, f.arr_time::timestamptz, f.status::flight_status,
    f.eco_price, f.bus_price
FROM (
    VALUES
        -- Fixed Test Flights cho Postman Environment & E2E tests
        ('f1b2c3d4-0000-0000-0000-000000000123'::uuid, 'VN123', 'VN', 'VN-A890', 'HAN', 'SGN',
         (date_trunc('day', now() + interval '2 days') + interval '8 hours'),
         (date_trunc('day', now() + interval '2 days') + interval '10 hours 15 minutes'),
         'SCHEDULED', 1500000.00, 3500000.00),

        ('f1b2c3d4-0000-0000-0000-000000000124'::uuid, 'VN124', 'VN', 'VN-A890', 'SGN', 'DAD',
         (date_trunc('day', now() + interval '3 days') + interval '9 hours'),
         (date_trunc('day', now() + interval '3 days') + interval '10 hours 15 minutes'),
         'SCHEDULED', 1200000.00, 2800000.00),

        ('f1b2c3d4-0000-0000-0000-000000000125'::uuid, 'VN125', 'VN', 'VN-A890', 'HAN', 'DAD',
         (date_trunc('day', now() - interval '1 day') + interval '8 hours'),
         (date_trunc('day', now() - interval '1 day') + interval '9 hours 15 minutes'),
         'DEPARTED', 1200000.00, 2600000.00),

        ('4f66e925-466a-486c-b85c-827747cd24e2'::uuid, 'VN999', 'VN', 'VN-A891', 'HAN', 'SGN',
         (date_trunc('day', now() + interval '1 day') + interval '6 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '8 hours 15 minutes'),
         'SCHEDULED', 1200000.00, 3000000.00),

        -- 36 Chuyến bay từ adminMockData.js (fl-01 .. fl-36)
        ('d0000000-0000-0000-0000-000000000001'::uuid, 'VN214',  'VN', 'VN-A861', 'SGN', 'HAN', '2026-10-20T14:30:00Z'::timestamptz, '2026-10-20T16:40:00Z'::timestamptz, 'BOARDING',  1650000.00, 4200000.00),
        ('d0000000-0000-0000-0000-000000000002'::uuid, 'VJ132',  'VJ', 'VN-A650', 'SGN', 'DAD', '2026-10-20T15:15:00Z'::timestamptz, '2026-10-20T16:35:00Z'::timestamptz, 'DELAYED',    980000.00, 2450000.00),
        ('d0000000-0000-0000-0000-000000000003'::uuid, 'QH208',  'QH', 'VN-A588', 'HAN', 'PQC', '2026-10-20T16:00:00Z'::timestamptz, '2026-10-20T18:10:00Z'::timestamptz, 'SCHEDULED', 1820000.00, 4500000.00),
        ('d0000000-0000-0000-0000-000000000004'::uuid, 'VN159',  'VN', 'VN-A321', 'DAD', 'SGN', '2026-10-20T16:40:00Z'::timestamptz, '2026-10-20T18:05:00Z'::timestamptz, 'CANCELLED', 1250000.00, 3200000.00),
        ('d0000000-0000-0000-0000-000000000005'::uuid, 'VN202',  'VN', 'VN-A899', 'HAN', 'SGN', '2026-10-20T08:00:00Z'::timestamptz, '2026-10-20T10:15:00Z'::timestamptz, 'DEPARTED',  1690000.00, 4350000.00),
        ('d0000000-0000-0000-0000-000000000006'::uuid, 'VJ120',  'VJ', 'VN-A688', 'SGN', 'HAN', '2026-10-20T09:15:00Z'::timestamptz, '2026-10-20T11:25:00Z'::timestamptz, 'DEPARTED',  1150000.00, 2690000.00),
        ('d0000000-0000-0000-0000-000000000007'::uuid, 'QH104',  'QH', 'VN-A592', 'SGN', 'DAD', '2026-10-20T10:30:00Z'::timestamptz, '2026-10-20T11:50:00Z'::timestamptz, 'DEPARTED',  1190000.00, 2950000.00),
        ('d0000000-0000-0000-0000-000000000008'::uuid, 'VU782',  'VU', 'VN-A268', 'SGN', 'CXR', '2026-10-20T13:45:00Z'::timestamptz, '2026-10-20T14:55:00Z'::timestamptz, 'BOARDING',   790000.00, 1980000.00),
        ('d0000000-0000-0000-0000-000000000009'::uuid, 'VN118',  'VN', 'VN-A332', 'SGN', 'DAD', '2026-10-20T17:30:00Z'::timestamptz, '2026-10-20T18:50:00Z'::timestamptz, 'SCHEDULED', 1320000.00, 3400000.00),
        ('d0000000-0000-0000-0000-000000000010'::uuid, 'VJ388',  'VJ', 'VN-A692', 'HAN', 'DAD', '2026-10-20T18:00:00Z'::timestamptz, '2026-10-20T19:20:00Z'::timestamptz, 'DELAYED',    920000.00, 2200000.00),
        ('d0000000-0000-0000-0000-000000000011'::uuid, 'VN651',  'VN', 'VN-A321', 'SGN', 'PQC', '2026-10-20T18:45:00Z'::timestamptz, '2026-10-20T19:45:00Z'::timestamptz, 'SCHEDULED',  950000.00, 2500000.00),
        ('d0000000-0000-0000-0000-000000000012'::uuid, 'QH152',  'QH', 'VN-A588', 'HAN', 'CXR', '2026-10-20T19:15:00Z'::timestamptz, '2026-10-20T21:05:00Z'::timestamptz, 'SCHEDULED', 1480000.00, 3600000.00),
        ('d0000000-0000-0000-0000-000000000013'::uuid, 'BL624',  'BL', 'VN-A561', 'SGN', 'HPH', '2026-10-20T20:00:00Z'::timestamptz, '2026-10-20T22:00:00Z'::timestamptz, 'SCHEDULED', 1280000.00, 2850000.00),
        ('d0000000-0000-0000-0000-000000000014'::uuid, 'VN1340', 'VN', 'VN-A332', 'SGN', 'CXR', '2026-10-21T06:30:00Z'::timestamptz, '2026-10-21T07:40:00Z'::timestamptz, 'SCHEDULED',  980000.00, 2600000.00),
        ('d0000000-0000-0000-0000-000000000015'::uuid, 'VJ198',  'VJ', 'VN-A611', 'SGN', 'HAN', '2026-10-21T07:00:00Z'::timestamptz, '2026-10-21T09:10:00Z'::timestamptz, 'SCHEDULED', 1190000.00, 2750000.00),
        ('d0000000-0000-0000-0000-000000000016'::uuid, 'VN220',  'VN', 'VN-A861', 'SGN', 'HAN', '2026-10-21T08:00:00Z'::timestamptz, '2026-10-21T10:15:00Z'::timestamptz, 'SCHEDULED', 1750000.00, 4400000.00),
        ('d0000000-0000-0000-0000-000000000017'::uuid, 'QH241',  'QH', 'VN-A592', 'HAN', 'DAD', '2026-10-21T08:45:00Z'::timestamptz, '2026-10-21T10:05:00Z'::timestamptz, 'SCHEDULED', 1120000.00, 2800000.00),
        ('d0000000-0000-0000-0000-000000000018'::uuid, 'VU306',  'VU', 'VN-A269', 'SGN', 'HUI', '2026-10-21T09:30:00Z'::timestamptz, '2026-10-21T10:55:00Z'::timestamptz, 'SCHEDULED', 1050000.00, 2400000.00),
        ('d0000000-0000-0000-0000-000000000019'::uuid, 'VN1382', 'VN', 'VN-A321', 'SGN', 'DLI', '2026-10-21T10:15:00Z'::timestamptz, '2026-10-21T11:10:00Z'::timestamptz, 'SCHEDULED',  890000.00, 2350000.00),
        ('d0000000-0000-0000-0000-000000000020'::uuid, 'VJ622',  'VJ', 'VN-A650', 'DAD', 'HAN', '2026-10-21T11:00:00Z'::timestamptz, '2026-10-21T12:20:00Z'::timestamptz, 'DELAYED',    940000.00, 2150000.00),
        ('d0000000-0000-0000-0000-000000000021'::uuid, 'VN1622', 'VN', 'VN-A332', 'HAN', 'UIH', '2026-10-21T12:30:00Z'::timestamptz, '2026-10-21T14:10:00Z'::timestamptz, 'SCHEDULED', 1380000.00, 3300000.00),
        ('d0000000-0000-0000-0000-000000000022'::uuid, '0V8055', '0V', 'VN-B219', 'SGN', 'VCS', '2026-10-21T13:00:00Z'::timestamptz, '2026-10-21T14:00:00Z'::timestamptz, 'DELAYED',   1790000.00, 3100000.00),
        ('d0000000-0000-0000-0000-000000000023'::uuid, 'VJ274',  'VJ', 'VN-A688', 'SGN', 'THD', '2026-10-21T14:20:00Z'::timestamptz, '2026-10-21T16:20:00Z'::timestamptz, 'SCHEDULED', 1260000.00, 2700000.00),
        ('d0000000-0000-0000-0000-000000000024'::uuid, 'QH182',  'QH', 'VN-A588', 'SGN', 'HAN', '2026-10-21T15:00:00Z'::timestamptz, '2026-10-21T17:10:00Z'::timestamptz, 'SCHEDULED', 1540000.00, 3890000.00),
        ('d0000000-0000-0000-0000-000000000025'::uuid, 'VN256',  'VN', 'VN-A899', 'SGN', 'HAN', '2026-10-21T16:00:00Z'::timestamptz, '2026-10-21T18:15:00Z'::timestamptz, 'SCHEDULED', 1690000.00, 4350000.00),
        ('d0000000-0000-0000-0000-000000000026'::uuid, 'VJ452',  'VJ', 'VN-A692', 'PQC', 'HAN', '2026-10-21T17:15:00Z'::timestamptz, '2026-10-21T19:25:00Z'::timestamptz, 'SCHEDULED', 1490000.00, 3100000.00),
        ('d0000000-0000-0000-0000-000000000027'::uuid, 'VN1204', 'VN', 'VN-A321', 'VCA', 'HAN', '2026-10-21T18:00:00Z'::timestamptz, '2026-10-21T20:10:00Z'::timestamptz, 'SCHEDULED', 1580000.00, 3750000.00),
        ('d0000000-0000-0000-0000-000000000028'::uuid, 'BL512',  'BL', 'VN-A561', 'SGN', 'BMV', '2026-10-21T18:30:00Z'::timestamptz, '2026-10-21T19:30:00Z'::timestamptz, 'SCHEDULED',  780000.00, 1890000.00),
        ('d0000000-0000-0000-0000-000000000029'::uuid, 'SQ178',  'SQ', '9V-SMA',  'SGN', 'HAN', '2026-10-21T19:00:00Z'::timestamptz, '2026-10-21T21:10:00Z'::timestamptz, 'SCHEDULED', 2150000.00, 5400000.00),
        ('d0000000-0000-0000-0000-000000000030'::uuid, 'VN194',  'VN', 'VN-A332', 'DAD', 'HAN', '2026-10-21T20:00:00Z'::timestamptz, '2026-10-21T21:20:00Z'::timestamptz, 'SCHEDULED', 1240000.00, 3150000.00),
        ('d0000000-0000-0000-0000-000000000031'::uuid, 'VJ772',  'VJ', 'VN-A611', 'CXR', 'HAN', '2026-10-21T20:30:00Z'::timestamptz, '2026-10-21T22:20:00Z'::timestamptz, 'SCHEDULED', 1320000.00, 2850000.00),
        ('d0000000-0000-0000-0000-000000000032'::uuid, 'QH116',  'QH', 'VN-A592', 'DAD', 'SGN', '2026-10-21T21:00:00Z'::timestamptz, '2026-10-21T22:20:00Z'::timestamptz, 'SCHEDULED', 1150000.00, 2750000.00),
        ('d0000000-0000-0000-0000-000000000033'::uuid, 'VN268',  'VN', 'VN-A861', 'SGN', 'HAN', '2026-10-21T21:30:00Z'::timestamptz, '2026-10-21T23:40:00Z'::timestamptz, 'SCHEDULED', 1490000.00, 3950000.00),
        ('d0000000-0000-0000-0000-000000000034'::uuid, 'VU618',  'VU', 'VN-A268', 'HAN', 'SGN', '2026-10-21T22:00:00Z'::timestamptz, '2026-10-22T00:10:00Z'::timestamptz, 'SCHEDULED', 1080000.00, 2490000.00),
        ('d0000000-0000-0000-0000-000000000035'::uuid, 'VJ176',  'VJ', 'VN-A650', 'SGN', 'HAN', '2026-10-21T22:30:00Z'::timestamptz, '2026-10-22T00:40:00Z'::timestamptz, 'SCHEDULED',  990000.00, 2350000.00),
        ('d0000000-0000-0000-0000-000000000036'::uuid, 'VN7210', 'VN', 'VN-A321', 'SGN', 'VDO', '2026-10-22T07:30:00Z'::timestamptz, '2026-10-22T09:45:00Z'::timestamptz, 'SCHEDULED', 1550000.00, 3600000.00)
) AS f(id, flight_number, airline_code, plane_reg, dep_iata, arr_iata, dep_time, arr_time, status, eco_price, bus_price)
JOIN airlines al ON al.code = f.airline_code AND al.deleted_at IS NULL
JOIN planes pl ON pl.registration_code = f.plane_reg AND pl.deleted_at IS NULL
JOIN airports dep ON dep.iata_code = f.dep_iata AND dep.deleted_at IS NULL
JOIN airports arr ON arr.iata_code = f.arr_iata AND arr.deleted_at IS NULL
ON CONFLICT (id) DO UPDATE SET
    flight_number = EXCLUDED.flight_number,
    airline_id = EXCLUDED.airline_id,
    plane_id = EXCLUDED.plane_id,
    departure_airport_id = EXCLUDED.departure_airport_id,
    arrival_airport_id = EXCLUDED.arrival_airport_id,
    departure_time = EXCLUDED.departure_time,
    arrival_time = EXCLUDED.arrival_time,
    status = EXCLUDED.status,
    base_price_economy = EXCLUDED.base_price_economy,
    base_price_business = EXCLUDED.base_price_business,
    updated_at = NOW();
