-- ============================================================================
-- SEED DATA: Flight Catalog Service (PostgreSQL - flight_db)
-- - 8 Hãng bay (tất cả ACTIVE), 21 Sân bay (20 ACTIVE + 1 UNDER_MAINTENANCE)
-- - 42 Tàu bay (68 - 360 ghế, đầy đủ cabin_layout)
-- - 4 Chuyến bay E2E tests + 36 Chuyến bay đối soát + 4,800 Chuyến bay (+/- 7 ngày)
--   * Mỗi hãng >= 40 chuyến/ngày trên tất cả khung giờ & tuyến bay đa dạng
--   * Riêng HAN -> SGN và SGN -> HAN >= 5 chuyến/ngày/hãng
-- ============================================================================
\c flight_db;

-- 1. AIRLINES (8 hãng hàng không đều ACTIVE để xuất hiện đầy đủ trong tìm kiếm & đặt vé)
INSERT INTO airlines (id, code, name, country, status)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'VN', 'Vietnam Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000002', 'VJ', 'VietJet Air', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000003', 'QH', 'Bamboo Airways', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000004', 'VU', 'Vietravel Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000005', 'BL', 'Pacific Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000006', '0V', 'VASCO (Vietnam Air Services)', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000007', 'SQ', 'Singapore Airlines', 'Singapore', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000008', 'KE', 'Korean Air', 'South Korea', 'ACTIVE')
ON CONFLICT (code) WHERE deleted_at IS NULL DO UPDATE SET
    name = EXCLUDED.name,
    country = EXCLUDED.country,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 2. AIRPORTS (15 sân bay nội địa + 5 sân bay quốc tế ACTIVE + 1 sân bay UNDER_MAINTENANCE)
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
    ('b0000000-0000-0000-0000-000000000011', 'VII', 'VVVH', 'Sân bay Quốc tế Vinh', 'Nghệ An', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000012', 'THD', 'VVTX', 'Sân bay Thọ Xuân', 'Thanh Hóa', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000013', 'VDO', 'VVVD', 'Sân bay Quốc tế Vân Đồn', 'Quảng Ninh', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000014', 'BMV', 'VVBM', 'Sân bay Buôn Ma Thuột', 'Đắk Lắk', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000015', 'VCS', 'VVCS', 'Sân bay Côn Đảo', 'Bà Rịa - Vũng Tàu', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000016', 'SIN', 'WSSS', 'Singapore Changi Airport', 'Singapore', 'Singapore', 'Asia/Singapore', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000017', 'ICN', 'RKSI', 'Incheon International Airport', 'Seoul', 'South Korea', 'Asia/Seoul', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000018', 'BKK', 'VTBS', 'Suvarnabhumi Airport', 'Bangkok', 'Thailand', 'Asia/Bangkok', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000019', 'NRT', 'RJAA', 'Narita International Airport', 'Tokyo', 'Japan', 'Asia/Tokyo', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000020', 'TPE', 'RCTP', 'Taiwan Taoyuan International Airport', 'Taipei', 'Taiwan', 'Asia/Taipei', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000021', 'CAH', 'VVCM', 'Sân bay Cà Mau', 'Cà Mau', 'Vietnam', 'Asia/Ho_Chi_Minh', 'UNDER_MAINTENANCE')
ON CONFLICT (iata_code) WHERE deleted_at IS NULL DO UPDATE SET
    icao_code = EXCLUDED.icao_code,
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    country = EXCLUDED.country,
    timezone = EXCLUDED.timezone,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 3. PLANES (Đội tàu bay 42 chiếc đa dạng sức chứa 68 - 360 ghế)
CREATE OR REPLACE FUNCTION seed_build_cabin_layout(
    p_max_seats INT,
    p_model TEXT,
    p_bus_rows INT,
    p_cols TEXT[]
) RETURNS JSONB AS $$
DECLARE
    v_col_count INT := array_length(p_cols, 1);
    v_total_rows INT := CEIL(p_max_seats::NUMERIC / v_col_count);
    v_rows JSONB := '[]'::JSONB;
    v_seats JSONB;
    v_count INT := 0;
    r INT;
    c TEXT;
    v_class TEXT;
BEGIN
    FOR r IN 1..v_total_rows LOOP
        v_seats := '[]'::JSONB;
        v_class := CASE WHEN r <= p_bus_rows THEN 'BUSINESS' ELSE 'ECONOMY' END;
        FOREACH c IN ARRAY p_cols LOOP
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
    p.id,
    al.id,
    p.reg_code,
    p.max_seats,
    seed_build_cabin_layout(
        p.max_seats,
        p.model,
        p.bus_rows,
        CASE WHEN p.use_4col THEN ARRAY['A', 'C', 'D', 'F'] ELSE ARRAY['A', 'B', 'C', 'D', 'E', 'F'] END
    ),
    p.status::plane_status
FROM (
    VALUES
        -- Vietnam Airlines (VN): 8 ACTIVE (150 - 360) + 1 MAINTENANCE standby
        ('c0000000-0000-0000-0000-000000000001'::uuid, 'VN', 'VN-A890', 180, 3, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000002'::uuid, 'VN', 'VN-A891', 180, 3, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000101'::uuid, 'VN', 'VN-A861', 274, 6, false, 'Boeing 787-9 Dreamliner', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000102'::uuid, 'VN', 'VN-A899', 305, 6, false, 'Airbus A350-900 XWB', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000103'::uuid, 'VN', 'VN-A321', 184, 4, false, 'Airbus A321neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000104'::uuid, 'VN', 'VN-A332', 180, 4, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000121'::uuid, 'VN', 'VN-A868', 360, 6, false, 'Boeing 787-10 Dreamliner', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000122'::uuid, 'VN', 'VN-A355', 150, 3, false, 'Airbus A320neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000115'::uuid, 'VN', 'VN-A390', 184, 4, false, 'Airbus A321neo', 'MAINTENANCE'),

        -- VietJet Air (VJ): 6 ACTIVE (180 - 360) + 1 MAINTENANCE standby
        ('c0000000-0000-0000-0000-000000000003'::uuid, 'VJ', 'VN-A699', 180, 4, false, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000105'::uuid, 'VJ', 'VN-A650', 230, 4, false, 'Airbus A321neo ACF', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000106'::uuid, 'VJ', 'VN-A688', 180, 4, false, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000107'::uuid, 'VJ', 'VN-A692', 220, 4, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000108'::uuid, 'VJ', 'VN-A818', 360, 6, false, 'Airbus A330-300', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000116'::uuid, 'VJ', 'VN-A611', 180, 4, false, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000123'::uuid, 'VJ', 'VN-A612', 180, 4, false, 'Airbus A320-200', 'MAINTENANCE'),

        -- Bamboo Airways (QH): 5 ACTIVE (118 - 294)
        ('c0000000-0000-0000-0000-000000000004'::uuid, 'QH', 'VN-A588', 196, 4, false, 'Airbus A321neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000110'::uuid, 'QH', 'VN-A592', 170, 3, false, 'Airbus A320neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000124'::uuid, 'QH', 'VN-A819', 294, 6, false, 'Boeing 787-9 Dreamliner', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000125'::uuid, 'QH', 'VN-A595', 118, 3, false, 'Embraer E190', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000126'::uuid, 'QH', 'VN-A598', 216, 4, false, 'Airbus A321neo', 'ACTIVE'),

        -- Vietravel Airlines (VU): 4 ACTIVE (180 - 240)
        ('c0000000-0000-0000-0000-000000000111'::uuid, 'VU', 'VN-A268', 210, 4, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000112'::uuid, 'VU', 'VN-A269', 210, 4, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000127'::uuid, 'VU', 'VN-A270', 180, 4, false, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000128'::uuid, 'VU', 'VN-A271', 240, 4, false, 'Airbus A321neo', 'ACTIVE'),

        -- Pacific Airlines (BL): 4 ACTIVE (150 - 220)
        ('c0000000-0000-0000-0000-000000000113'::uuid, 'BL', 'VN-A561', 180, 4, false, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000129'::uuid, 'BL', 'VN-A562', 180, 4, false, 'Airbus A320-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000130'::uuid, 'BL', 'VN-A563', 220, 4, false, 'Airbus A321-200', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000131'::uuid, 'BL', 'VN-A564', 150, 3, false, 'Airbus A319-100', 'ACTIVE'),

        -- VASCO (0V): 4 ACTIVE (68 - 120)
        ('c0000000-0000-0000-0000-000000000114'::uuid, '0V', 'VN-B219',  68, 2, true,  'ATR 72-500', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000132'::uuid, '0V', 'VN-B220',  68, 2, true,  'ATR 72-500', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000133'::uuid, '0V', 'VN-B221',  72, 2, true,  'ATR 72-600', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000134'::uuid, '0V', 'VN-B222', 120, 3, false, 'Airbus A220-300', 'ACTIVE'),

        -- Singapore Airlines (SQ): 4 ACTIVE (154 - 337)
        ('c0000000-0000-0000-0000-000000000117'::uuid, 'SQ', '9V-SMA',  253, 6, false, 'Airbus A350-900', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000135'::uuid, 'SQ', '9V-SMB',  305, 6, false, 'Airbus A350-900', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000136'::uuid, 'SQ', '9V-SCA',  337, 6, false, 'Boeing 787-10 Dreamliner', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000137'::uuid, 'SQ', '9V-MGA',  154, 3, false, 'Boeing 737 MAX 8', 'ACTIVE'),

        -- Korean Air (KE): 4 ACTIVE (184 - 360) + 1 RETIRED standby
        ('c0000000-0000-0000-0000-000000000138'::uuid, 'KE', 'HL7788',  277, 6, false, 'Boeing 777-300ER', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000139'::uuid, 'KE', 'HL8345',  360, 6, false, 'Boeing 747-8I', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000140'::uuid, 'KE', 'HL8210',  184, 4, false, 'Airbus A321neo', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000141'::uuid, 'KE', 'HL8092',  272, 6, false, 'Boeing 787-9 Dreamliner', 'ACTIVE'),
        ('c0000000-0000-0000-0000-000000000118'::uuid, 'KE', 'HL7619',  277, 6, false, 'Boeing 777-300ER', 'RETIRED')
) AS p(id, airline_code, reg_code, max_seats, bus_rows, use_4col, model, status)
JOIN airlines al ON al.code = p.airline_code AND al.deleted_at IS NULL
ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO UPDATE SET
    airline_id = EXCLUDED.airline_id,
    max_seats = EXCLUDED.max_seats,
    cabin_layout = EXCLUDED.cabin_layout,
    status = EXCLUDED.status,
    updated_at = NOW();

DROP FUNCTION IF EXISTS seed_build_cabin_layout(INT, TEXT, INT, TEXT[]);

-- 4. FLIGHTS: 4 chuyến bay E2E tests + 36 chuyến bay đối soát (+/- 7 ngày)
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
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 8 hours'),
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 10 hours 15 minutes'),
         'SCHEDULED', 1500000.00, 3500000.00),

        ('f1b2c3d4-0000-0000-0000-000000000124'::uuid, 'VN124', 'VN', 'VN-A890', 'SGN', 'DAD',
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 9 hours'),
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 10 hours 15 minutes'),
         'SCHEDULED', 1200000.00, 2800000.00),

        ('f1b2c3d4-0000-0000-0000-000000000125'::uuid, 'VN125', 'VN', 'VN-A890', 'HAN', 'DAD',
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 day' + interval '8 hours'),
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 day' + interval '9 hours 15 minutes'),
         'DEPARTED', 1200000.00, 2600000.00),

        ('4f66e925-466a-486c-b85c-827747cd24e2'::uuid, 'VN999', 'VN', 'VN-A891', 'HAN', 'SGN',
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 6 hours'),
         ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 8 hours 15 minutes'),
         'SCHEDULED', 1200000.00, 3000000.00),

        -- 36 Chuyến bay đối soát trải trong [-7 ngày .. +7 ngày] quanh thời điểm hiện tại
        ('d0000000-0000-0000-0000-000000000001'::uuid, 'VN214',  'VN', 'VN-A861', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '14 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '16 hours 40 minutes'), 'BOARDING',  1650000.00, 4200000.00),
        ('d0000000-0000-0000-0000-000000000002'::uuid, 'VJ132',  'VJ', 'VN-A650', 'SGN', 'DAD', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '15 hours 15 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '16 hours 35 minutes'), 'DELAYED',    980000.00, 2450000.00),
        ('d0000000-0000-0000-0000-000000000003'::uuid, 'QH208',  'QH', 'VN-A588', 'HAN', 'PQC', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 16 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 18 hours 10 minutes'), 'SCHEDULED', 1820000.00, 4500000.00),
        ('d0000000-0000-0000-0000-000000000004'::uuid, 'VN159',  'VN', 'VN-A321', 'DAD', 'SGN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '6 days' + interval '16 hours 40 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '6 days' + interval '18 hours 5 minutes'), 'CANCELLED', 1250000.00, 3200000.00),
        ('d0000000-0000-0000-0000-000000000005'::uuid, 'VN202',  'VN', 'VN-A899', 'HAN', 'SGN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '7 days' + interval '8 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '7 days' + interval '10 hours 15 minutes'), 'DEPARTED',  1690000.00, 4350000.00),
        ('d0000000-0000-0000-0000-000000000006'::uuid, 'VJ120',  'VJ', 'VN-A688', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '5 days' + interval '9 hours 15 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '5 days' + interval '11 hours 25 minutes'), 'DEPARTED',  1150000.00, 2690000.00),
        ('d0000000-0000-0000-0000-000000000007'::uuid, 'QH104',  'QH', 'VN-A592', 'SGN', 'DAD', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '4 days' + interval '10 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '4 days' + interval '11 hours 50 minutes'), 'DEPARTED',  1190000.00, 2950000.00),
        ('d0000000-0000-0000-0000-000000000008'::uuid, 'VU782',  'VU', 'VN-A268', 'SGN', 'CXR', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '13 hours 45 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '14 hours 55 minutes'), 'BOARDING',   790000.00, 1980000.00),
        ('d0000000-0000-0000-0000-000000000009'::uuid, 'VN118',  'VN', 'VN-A332', 'SGN', 'DAD', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '3 days' + interval '17 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '3 days' + interval '18 hours 50 minutes'), 'DEPARTED', 1320000.00, 3400000.00),
        ('d0000000-0000-0000-0000-000000000010'::uuid, 'VJ388',  'VJ', 'VN-A692', 'HAN', 'DAD', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 18 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 19 hours 20 minutes'), 'DELAYED',    920000.00, 2200000.00),
        ('d0000000-0000-0000-0000-000000000011'::uuid, 'VN651',  'VN', 'VN-A321', 'SGN', 'PQC', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 18 hours 45 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '1 day 19 hours 45 minutes'), 'SCHEDULED',  950000.00, 2500000.00),
        ('d0000000-0000-0000-0000-000000000012'::uuid, 'QH152',  'QH', 'VN-A588', 'HAN', 'CXR', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 19 hours 15 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 21 hours 5 minutes'), 'SCHEDULED', 1480000.00, 3600000.00),
        ('d0000000-0000-0000-0000-000000000013'::uuid, 'BL624',  'BL', 'VN-A561', 'SGN', 'HPH', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 20 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 22 hours'), 'SCHEDULED', 1280000.00, 2850000.00),
        ('d0000000-0000-0000-0000-000000000014'::uuid, 'VN1340', 'VN', 'VN-A332', 'SGN', 'CXR', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 6 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 7 hours 40 minutes'), 'SCHEDULED',  980000.00, 2600000.00),
        ('d0000000-0000-0000-0000-000000000015'::uuid, 'VJ198',  'VJ', 'VN-A611', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 7 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '2 days 9 hours 10 minutes'), 'SCHEDULED', 1190000.00, 2750000.00),
        ('d0000000-0000-0000-0000-000000000016'::uuid, 'VN220',  'VN', 'VN-A861', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 8 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 10 hours 15 minutes'), 'SCHEDULED', 1750000.00, 4400000.00),
        ('d0000000-0000-0000-0000-000000000017'::uuid, 'QH241',  'QH', 'VN-A592', 'HAN', 'DAD', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 8 hours 45 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 10 hours 5 minutes'), 'SCHEDULED', 1120000.00, 2800000.00),
        ('d0000000-0000-0000-0000-000000000018'::uuid, 'VU306',  'VU', 'VN-A269', 'SGN', 'HUI', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 9 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '3 days 10 hours 55 minutes'), 'SCHEDULED', 1050000.00, 2400000.00),
        ('d0000000-0000-0000-0000-000000000019'::uuid, 'VN1382', 'VN', 'VN-A321', 'SGN', 'DLI', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '4 days 10 hours 15 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '4 days 11 hours 10 minutes'), 'SCHEDULED',  890000.00, 2350000.00),
        ('d0000000-0000-0000-0000-000000000020'::uuid, 'VJ622',  'VJ', 'VN-A650', 'DAD', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '4 days 11 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '4 days 12 hours 20 minutes'), 'DELAYED',    940000.00, 2150000.00),
        ('d0000000-0000-0000-0000-000000000021'::uuid, 'VN1622', 'VN', 'VN-A332', 'HAN', 'UIH', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '4 days 12 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '4 days 14 hours 10 minutes'), 'SCHEDULED', 1380000.00, 3300000.00),
        ('d0000000-0000-0000-0000-000000000022'::uuid, '0V8055', '0V', 'VN-B219', 'SGN', 'VCS', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 13 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 14 hours'), 'DELAYED',   1790000.00, 3100000.00),
        ('d0000000-0000-0000-0000-000000000023'::uuid, 'VJ274',  'VJ', 'VN-A688', 'SGN', 'THD', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 14 hours 20 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 16 hours 20 minutes'), 'SCHEDULED', 1260000.00, 2700000.00),
        ('d0000000-0000-0000-0000-000000000024'::uuid, 'QH182',  'QH', 'VN-A588', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 15 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 17 hours 10 minutes'), 'SCHEDULED', 1540000.00, 3890000.00),
        ('d0000000-0000-0000-0000-000000000025'::uuid, 'VN256',  'VN', 'VN-A899', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '2 days' + interval '16 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '2 days' + interval '18 hours 15 minutes'), 'DEPARTED', 1690000.00, 4350000.00),
        ('d0000000-0000-0000-0000-000000000026'::uuid, 'VJ452',  'VJ', 'VN-A692', 'PQC', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 17 hours 15 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '5 days 19 hours 25 minutes'), 'SCHEDULED', 1490000.00, 3100000.00),
        ('d0000000-0000-0000-0000-000000000027'::uuid, 'VN1204', 'VN', 'VN-A321', 'VCA', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 18 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 20 hours 10 minutes'), 'SCHEDULED', 1580000.00, 3750000.00),
        ('d0000000-0000-0000-0000-000000000028'::uuid, 'BL512',  'BL', 'VN-A561', 'SGN', 'BMV', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 18 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 19 hours 30 minutes'), 'SCHEDULED',  780000.00, 1890000.00),
        ('d0000000-0000-0000-0000-000000000029'::uuid, 'SQ178',  'SQ', '9V-SMA',  'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 19 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 21 hours 10 minutes'), 'SCHEDULED', 2150000.00, 5400000.00),
        ('d0000000-0000-0000-0000-000000000030'::uuid, 'VN194',  'VN', 'VN-A332', 'DAD', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 20 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 21 hours 20 minutes'), 'SCHEDULED', 1240000.00, 3150000.00),
        ('d0000000-0000-0000-0000-000000000031'::uuid, 'VJ772',  'VJ', 'VN-A611', 'CXR', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 20 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '6 days 22 hours 20 minutes'), 'SCHEDULED', 1320000.00, 2850000.00),
        ('d0000000-0000-0000-0000-000000000032'::uuid, 'QH116',  'QH', 'VN-A592', 'DAD', 'SGN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 8 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 9 hours 20 minutes'), 'SCHEDULED', 1150000.00, 2750000.00),
        ('d0000000-0000-0000-0000-000000000033'::uuid, 'VN268',  'VN', 'VN-A861', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 11 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 13 hours 40 minutes'), 'SCHEDULED', 1490000.00, 3950000.00),
        ('d0000000-0000-0000-0000-000000000034'::uuid, 'VU618',  'VU', 'VN-A268', 'HAN', 'SGN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 15 hours'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 17 hours 10 minutes'), 'SCHEDULED', 1080000.00, 2490000.00),
        ('d0000000-0000-0000-0000-000000000035'::uuid, 'VJ176',  'VJ', 'VN-A650', 'SGN', 'HAN', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 18 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 20 hours 40 minutes'), 'SCHEDULED',  990000.00, 2350000.00),
        ('d0000000-0000-0000-0000-000000000036'::uuid, 'VN7210', 'VN', 'VN-A321', 'SGN', 'VDO', ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 7 hours 30 minutes'), ((date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '7 days 9 hours 45 minutes'), 'SCHEDULED', 1550000.00, 3600000.00)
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

-- 5. GENERATED SCHEDULE: 8 hãng x 15 ngày (-7 .. +7) x 40 chuyến/ngày = 4,800 chuyến bay đa dạng
WITH
params AS (
    SELECT
        now() AS current_ts,
        (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS today_utc
),
airline_cfg(airline_idx, airline_code, price_mult, plane_regs) AS (
    VALUES
        (1, 'VN', 1.12::numeric, ARRAY['VN-A890', 'VN-A891', 'VN-A861', 'VN-A899', 'VN-A321', 'VN-A332', 'VN-A868', 'VN-A355']),
        (2, 'VJ', 0.84::numeric, ARRAY['VN-A699', 'VN-A650', 'VN-A688', 'VN-A692', 'VN-A818', 'VN-A611']),
        (3, 'QH', 1.05::numeric, ARRAY['VN-A588', 'VN-A592', 'VN-A819', 'VN-A595', 'VN-A598']),
        (4, 'VU', 0.88::numeric, ARRAY['VN-A268', 'VN-A269', 'VN-A270', 'VN-A271']),
        (5, 'BL', 0.82::numeric, ARRAY['VN-A561', 'VN-A562', 'VN-A563', 'VN-A564']),
        (6, '0V', 0.96::numeric, ARRAY['VN-B219', 'VN-B220', 'VN-B221', 'VN-B222']),
        (7, 'SQ', 1.32::numeric, ARRAY['9V-SMA',  '9V-SMB',  '9V-SCA',  '9V-MGA']),
        (8, 'KE', 1.28::numeric, ARRAY['HL7788',  'HL8345',  'HL8210',  'HL8092'])
),
diverse_routes(route_idx, dep_iata, arr_iata, duration_min, base_eco) AS (
    VALUES
        ( 1, 'SGN', 'DAD',  80, 1150000),
        ( 2, 'DAD', 'SGN',  80, 1150000),
        ( 3, 'HAN', 'DAD',  80, 1180000),
        ( 4, 'DAD', 'HAN',  80, 1180000),
        ( 5, 'SGN', 'PQC',  65,  920000),
        ( 6, 'PQC', 'SGN',  65,  920000),
        ( 7, 'HAN', 'PQC', 130, 1650000),
        ( 8, 'PQC', 'HAN', 130, 1650000),
        ( 9, 'SGN', 'CXR',  70,  890000),
        (10, 'CXR', 'SGN',  70,  890000),
        (11, 'HAN', 'CXR', 110, 1420000),
        (12, 'CXR', 'HAN', 110, 1420000),
        (13, 'SGN', 'HPH', 125, 1390000),
        (14, 'HPH', 'SGN', 125, 1390000),
        (15, 'SGN', 'HUI',  85, 1080000),
        (16, 'HUI', 'SGN',  85, 1080000),
        (17, 'HAN', 'HUI',  75,  990000),
        (18, 'SGN', 'DLI',  55,  820000),
        (19, 'DLI', 'SGN',  55,  820000),
        (20, 'HAN', 'DLI', 115, 1360000),
        (21, 'SGN', 'UIH',  70,  960000),
        (22, 'HAN', 'UIH', 105, 1290000),
        (23, 'SGN', 'VII', 110, 1280000),
        (24, 'HAN', 'VCA', 135, 1520000),
        (25, 'SGN', 'THD', 120, 1320000),
        (26, 'SGN', 'BMV',  60,  790000),
        (27, 'SGN', 'VDO', 135, 1490000),
        (28, 'SGN', 'VCS',  60, 1690000),
        (29, 'DAD', 'PQC',  95, 1240000),
        (30, 'DAD', 'CXR',  65,  950000),
        (31, 'SGN', 'SIN', 125, 2350000),
        (32, 'SIN', 'SGN', 125, 2400000),
        (33, 'HAN', 'SIN', 195, 2850000),
        (34, 'SGN', 'BKK',  95, 2100000),
        (35, 'HAN', 'BKK', 115, 2250000),
        (36, 'SGN', 'ICN', 310, 4800000),
        (37, 'ICN', 'SGN', 315, 4900000),
        (38, 'HAN', 'ICN', 275, 4550000),
        (39, 'SGN', 'TPE', 205, 3650000),
        (40, 'HAN', 'NRT', 320, 6200000)
),
slot_times(slot_no, base_minute_of_day) AS (
    VALUES
        -- 5 chuyến HAN -> SGN rải khắp các khung giờ (Sáng, Trưa, Chiều, Tối, Sáng sớm)
        ( 1,   60), ( 2,  255), ( 3,  510), ( 4,  795), ( 5, 1140),
        -- 5 chuyến SGN -> HAN rải khắp các khung giờ
        ( 6,   30), ( 7,  225), ( 8,  450), ( 9,  765), (10, 1110),
        -- 30 chuyến tuyến khác rải từ 00:15 tới 22:55 UTC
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
        p.current_ts,
        p.today_utc,
        ac.airline_idx,
        ac.airline_code,
        ac.price_mult,
        ac.plane_regs[((st.slot_no + d.day_offset + 7 + ac.airline_idx) % array_length(ac.plane_regs, 1)) + 1] AS plane_reg,
        d.day_offset,
        st.slot_no,
        CASE
            WHEN st.slot_no <= 5  THEN 'HAN'
            WHEN st.slot_no <= 10 THEN 'SGN'
            ELSE dr.dep_iata
        END AS dep_iata,
        CASE
            WHEN st.slot_no <= 5  THEN 'SGN'
            WHEN st.slot_no <= 10 THEN 'HAN'
            ELSE dr.arr_iata
        END AS arr_iata,
        CASE
            WHEN st.slot_no <= 10 THEN 130 + ((ac.airline_idx + st.slot_no) % 3) * 5
            ELSE dr.duration_min
        END AS duration_min,
        CASE
            WHEN st.slot_no <= 10 THEN 1450000
            ELSE dr.base_eco
        END AS base_eco,
        (
            p.today_utc
            + (d.day_offset || ' days')::interval
            + ((st.base_minute_of_day + (ac.airline_idx - 1) * 5) || ' minutes')::interval
        ) AS dep_time
    FROM params p
    CROSS JOIN airline_cfg ac
    CROSS JOIN days d
    CROSS JOIN slot_times st
    LEFT JOIN diverse_routes dr
        ON st.slot_no > 10
       AND dr.route_idx = ((st.slot_no - 11 + ac.airline_idx * 5 + (d.day_offset + 7) * 3) % 40) + 1
),
final_rows AS (
    SELECT
        md5('aero-flight-' || g.airline_code || '-d' || g.day_offset || '-s' || g.slot_no)::uuid AS id,
        g.airline_code || ((50 + g.day_offset + 8) * 100 + g.slot_no)::text AS flight_number,
        al.id AS airline_id,
        pl.id AS plane_id,
        dep.id AS departure_airport_id,
        arr.id AS arrival_airport_id,
        g.dep_time AS departure_time,
        g.dep_time + (g.duration_min || ' minutes')::interval AS arrival_time,
        CASE
            WHEN g.dep_time <= g.current_ts - interval '45 minutes' THEN
                CASE WHEN (g.slot_no + g.day_offset + 7 + g.airline_idx) % 23 = 0 THEN 'CANCELLED' ELSE 'DEPARTED' END
            WHEN g.dep_time <= g.current_ts THEN
                CASE WHEN (g.slot_no + g.day_offset + 7 + g.airline_idx) % 23 = 0 THEN 'CANCELLED' ELSE 'BOARDING' END
            ELSE
                CASE
                    WHEN g.slot_no > 10 AND (g.slot_no + g.day_offset + 7 + g.airline_idx) % 23 = 0 THEN 'CANCELLED'
                    WHEN (g.slot_no + g.day_offset + 7 + g.airline_idx) % 11 = 0 THEN 'DELAYED'
                    ELSE 'SCHEDULED'
                END
        END::flight_status AS status,
        ROUND(
            (g.base_eco * g.price_mult
             * (CASE WHEN EXTRACT(HOUR FROM g.dep_time) < 6 THEN 0.90
                     WHEN EXTRACT(HOUR FROM g.dep_time) BETWEEN 12 AND 17 THEN 1.08
                     ELSE 1.00 END)
             * (1.0 + ((g.slot_no + g.day_offset + 7) % 5) * 0.03)
            ) / 10000.0
        ) * 10000.00 AS base_price_economy
    FROM grid g
    JOIN airlines al ON al.code = g.airline_code AND al.deleted_at IS NULL
    JOIN planes pl ON pl.registration_code = g.plane_reg AND pl.deleted_at IS NULL
    JOIN airports dep ON dep.iata_code = g.dep_iata AND dep.deleted_at IS NULL
    JOIN airports arr ON arr.iata_code = g.arr_iata AND arr.deleted_at IS NULL
)
INSERT INTO flights (
    id, flight_number, airline_id, plane_id,
    departure_airport_id, arrival_airport_id,
    departure_time, arrival_time, status,
    base_price_economy, base_price_business
)
SELECT
    fr.id,
    fr.flight_number,
    fr.airline_id,
    fr.plane_id,
    fr.departure_airport_id,
    fr.arrival_airport_id,
    fr.departure_time,
    fr.arrival_time,
    fr.status,
    fr.base_price_economy,
    ROUND((fr.base_price_economy * 2.35) / 10000.0) * 10000.00 AS base_price_business
FROM final_rows fr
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

-- Dọn các chuyến bay ngoài phạm vi +/- 7 ngày (nếu DB cũ từng seed +/- 15 ngày)
DELETE FROM flights
WHERE departure_time < (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '7 days'
   OR departure_time >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') + interval '8 days';
