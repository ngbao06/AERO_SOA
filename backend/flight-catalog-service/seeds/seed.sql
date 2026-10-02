-- ============================================================================
-- FLIGHT CATALOG SERVICE - SEED DATA (flight_db)
-- Danh mục: Hãng bay (Airlines), Sân bay (Airports), Tàu bay (Planes), Chuyến bay (Flights)
-- ============================================================================

\c flight_db;

-- ----------------------------------------------------------------------------
-- 1. AIRLINES (3 Hãng hàng không nội địa chính)
-- ----------------------------------------------------------------------------
INSERT INTO airlines (id, code, name, country, status)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'VN', 'Vietnam Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000002', 'VJ', 'VietJet Air', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000003', 'QH', 'Bamboo Airways', 'Vietnam', 'ACTIVE')
ON CONFLICT (code) WHERE deleted_at IS NULL DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. AIRPORTS (5 Sân bay trọng điểm tại Việt Nam)
-- ----------------------------------------------------------------------------
INSERT INTO airports (id, iata_code, icao_code, name, city, country, timezone, status)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'SGN', 'VVTS', 'Tan Son Nhat International Airport', 'Ho Chi Minh City', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000002', 'HAN', 'VVNB', 'Noi Bai International Airport', 'Ha Noi', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000003', 'DAD', 'VVDN', 'Da Nang International Airport', 'Da Nang', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000004', 'CXR', 'VVCR', 'Cam Ranh International Airport', 'Khanh Hoa', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000005', 'PQC', 'VVPQ', 'Phu Quoc International Airport', 'Kien Giang', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE')
ON CONFLICT (iata_code) WHERE deleted_at IS NULL DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. PLANES (4 Tàu bay với sơ đồ 180 ghế chuẩn: 12 Business + 168 Economy)
-- ----------------------------------------------------------------------------
-- JSON layout: Rows 1-3 (Business: A, C, D, G => 12 seats), Rows 4-31 (Economy: A, B, C, D, E, F => 168 seats)
DO $$
DECLARE
    v_layout JSONB;
    v_rows JSONB := '[]'::JSONB;
    v_row JSONB;
    v_seats JSONB;
    r INT;
    v_vn_id UUID;
    v_vj_id UUID;
    v_qh_id UUID;
BEGIN
    SELECT id INTO v_vn_id FROM airlines WHERE code = 'VN' AND deleted_at IS NULL LIMIT 1;
    SELECT id INTO v_vj_id FROM airlines WHERE code = 'VJ' AND deleted_at IS NULL LIMIT 1;
    SELECT id INTO v_qh_id FROM airlines WHERE code = 'QH' AND deleted_at IS NULL LIMIT 1;

    -- Xây dựng JSONB sơ đồ 180 ghế
    FOR r IN 1..3 LOOP
        v_seats := jsonb_build_array(
            jsonb_build_object('number', r || 'A', 'cabinClass', 'BUSINESS'),
            jsonb_build_object('number', r || 'C', 'cabinClass', 'BUSINESS'),
            jsonb_build_object('number', r || 'D', 'cabinClass', 'BUSINESS'),
            jsonb_build_object('number', r || 'G', 'cabinClass', 'BUSINESS')
        );
        v_rows := v_rows || jsonb_build_object('rowNumber', r, 'seats', v_seats);
    END LOOP;

    FOR r IN 4..31 LOOP
        v_seats := jsonb_build_array(
            jsonb_build_object('number', r || 'A', 'cabinClass', 'ECONOMY'),
            jsonb_build_object('number', r || 'B', 'cabinClass', 'ECONOMY'),
            jsonb_build_object('number', r || 'C', 'cabinClass', 'ECONOMY'),
            jsonb_build_object('number', r || 'D', 'cabinClass', 'ECONOMY'),
            jsonb_build_object('number', r || 'E', 'cabinClass', 'ECONOMY'),
            jsonb_build_object('number', r || 'F', 'cabinClass', 'ECONOMY')
        );
        v_rows := v_rows || jsonb_build_object('rowNumber', r, 'seats', v_seats);
    END LOOP;

    v_layout := jsonb_build_object('rows', v_rows);

    -- Tàu bay 1 (Vietnam Airlines - VN-A890)
    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000001', v_vn_id, 'VN-A890', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;

    -- Tàu bay 2 (Vietnam Airlines - VN-A891)
    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000002', v_vn_id, 'VN-A891', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;

    -- Tàu bay 3 (VietJet Air - VN-A699)
    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000003', v_vj_id, 'VN-A699', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;

    -- Tàu bay 4 (Bamboo Airways - VN-A588)
    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000004', v_qh_id, 'VN-A588', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;
END $$;

-- ----------------------------------------------------------------------------
-- 4. FLIGHTS (12 Chuyến bay kết nối các chặng nội địa)
-- ----------------------------------------------------------------------------
INSERT INTO flights (
    id, flight_number, airline_id, plane_id,
    departure_airport_id, arrival_airport_id,
    departure_time, arrival_time, status,
    base_price_economy, base_price_business
)
SELECT
    f.id, f.flight_number, al.id, pl.id,
    dep.id, arr.id,
    f.dep_time, f.arr_time, 'SCHEDULED'::flight_status,
    f.eco_price, f.bus_price
FROM (
    VALUES
        -- Ngày mai: SGN -> HAN
        ('d0000000-0000-0000-0000-000000000001'::uuid, 'VN210', 'VN', 'VN-A890', 'SGN', 'HAN',
         (date_trunc('day', now() + interval '1 day') + interval '6 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '8 hours 15 minutes'),
         1500000.00, 3500000.00),

        ('d0000000-0000-0000-0000-000000000002'::uuid, 'VN214', 'VN', 'VN-A890', 'SGN', 'HAN',
         (date_trunc('day', now() + interval '1 day') + interval '9 hours 30 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '11 hours 45 minutes'),
         1650000.00, 3800000.00),

        -- Ngày mai: HAN -> SGN
        ('d0000000-0000-0000-0000-000000000003'::uuid, 'VN215', 'VN', 'VN-A890', 'HAN', 'SGN',
         (date_trunc('day', now() + interval '1 day') + interval '13 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '15 hours 15 minutes'),
         1600000.00, 3600000.00),

        -- Ngày mai: SGN -> DAD
        ('d0000000-0000-0000-0000-000000000004'::uuid, 'VN120', 'VN', 'VN-A891', 'SGN', 'DAD',
         (date_trunc('day', now() + interval '1 day') + interval '7 hours 15 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '8 hours 35 minutes'),
         1200000.00, 2600000.00),

        -- Ngày mai: DAD -> SGN
        ('d0000000-0000-0000-0000-000000000005'::uuid, 'VN125', 'VN', 'VN-A891', 'DAD', 'SGN',
         (date_trunc('day', now() + interval '1 day') + interval '10 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '11 hours 20 minutes'),
         1200000.00, 2600000.00),

        -- Ngày mai: SGN -> HAN (VietJet)
        ('d0000000-0000-0000-0000-000000000006'::uuid, 'VJ130', 'VJ', 'VN-A699', 'SGN', 'HAN',
         (date_trunc('day', now() + interval '1 day') + interval '8 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '10 hours 10 minutes'),
         1250000.00, 2800000.00),

        -- Ngày mai: HAN -> SGN (VietJet)
        ('d0000000-0000-0000-0000-000000000007'::uuid, 'VJ135', 'VJ', 'VN-A699', 'HAN', 'SGN',
         (date_trunc('day', now() + interval '1 day') + interval '11 hours 15 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '13 hours 25 minutes'),
         1300000.00, 2900000.00),

        -- Ngày mai: SGN -> PQC
        ('d0000000-0000-0000-0000-000000000008'::uuid, 'VJ322', 'VJ', 'VN-A699', 'SGN', 'PQC',
         (date_trunc('day', now() + interval '1 day') + interval '14 hours 30 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '15 hours 30 minutes'),
         850000.00, 1900000.00),

        -- Ngày mai: PQC -> SGN
        ('d0000000-0000-0000-0000-000000000009'::uuid, 'VJ323', 'VJ', 'VN-A699', 'PQC', 'SGN',
         (date_trunc('day', now() + interval '1 day') + interval '16 hours 30 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '17 hours 30 minutes'),
         900000.00, 1950000.00),

        -- Ngày mai: SGN -> DAD (Bamboo Airways)
        ('d0000000-0000-0000-0000-000000000010'::uuid, 'QH152', 'QH', 'VN-A588', 'SGN', 'DAD',
         (date_trunc('day', now() + interval '1 day') + interval '8 hours 45 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '10 hours 5 minutes'),
         1150000.00, 2500000.00),

        -- Ngày kia: DAD -> HAN (Bamboo Airways)
        ('d0000000-0000-0000-0000-000000000011'::uuid, 'QH155', 'QH', 'VN-A588', 'DAD', 'HAN',
         (date_trunc('day', now() + interval '2 days') + interval '11 hours 30 minutes'),
         (date_trunc('day', now() + interval '2 days') + interval '12 hours 50 minutes'),
         1100000.00, 2400000.00),

        -- Ngày kia: HAN -> CXR (Bamboo Airways)
        ('d0000000-0000-0000-0000-000000000012'::uuid, 'QH202', 'QH', 'VN-A588', 'HAN', 'CXR',
         (date_trunc('day', now() + interval '2 days') + interval '14 hours'),
         (date_trunc('day', now() + interval '2 days') + interval '15 hours 55 minutes'),
         1400000.00, 3100000.00),
         
        -- Chuyến bay cố định cho Automation Test (Không bị lỗi Time-bound)
        ('d0000000-0000-0000-0000-000000000999'::uuid, 'VN888', 'VN', 'VN-A890', 'HAN', 'SGN',
         '2030-10-01 08:00:00+00',
         '2030-10-01 10:15:00+00',
         1500000.00, 3500000.00)
) AS f(id, flight_number, airline_code, plane_reg, dep_iata, arr_iata, dep_time, arr_time, eco_price, bus_price)
JOIN airlines al ON al.code = f.airline_code AND al.deleted_at IS NULL
JOIN planes pl ON pl.registration_code = f.plane_reg AND pl.deleted_at IS NULL
JOIN airports dep ON dep.iata_code = f.dep_iata AND dep.deleted_at IS NULL
JOIN airports arr ON arr.iata_code = f.arr_iata AND arr.deleted_at IS NULL
WHERE NOT EXISTS (
    SELECT 1 FROM flights fl
    WHERE fl.flight_number = f.flight_number
      AND fl.departure_time = f.dep_time
      AND fl.deleted_at IS NULL
);
