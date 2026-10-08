-- ============================================================================
-- SEED DATA: Flight Catalog Service (PostgreSQL - flight_db)
-- ============================================================================
\c flight_db;

-- 1. AIRLINES
INSERT INTO airlines (id, code, name, country, status)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'VN', 'Vietnam Airlines', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000002', 'VJ', 'VietJet Air', 'Vietnam', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000003', 'QH', 'Bamboo Airways', 'Vietnam', 'ACTIVE')
ON CONFLICT (code) WHERE deleted_at IS NULL DO NOTHING;

-- 2. AIRPORTS
INSERT INTO airports (id, iata_code, icao_code, name, city, country, timezone, status)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'SGN', 'VVTS', 'Tan Son Nhat International Airport', 'Ho Chi Minh City', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000002', 'HAN', 'VVNB', 'Noi Bai International Airport', 'Ha Noi', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000003', 'DAD', 'VVDN', 'Da Nang International Airport', 'Da Nang', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000004', 'CXR', 'VVCR', 'Cam Ranh International Airport', 'Khanh Hoa', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('b0000000-0000-0000-0000-000000000005', 'PQC', 'VVPQ', 'Phu Quoc International Airport', 'Kien Giang', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE')
ON CONFLICT (iata_code) WHERE deleted_at IS NULL DO NOTHING;

-- 3. PLANES
DO $$
DECLARE
    v_layout JSONB;
    v_rows JSONB := '[]'::JSONB;
    v_seats JSONB;
    r INT;
    v_vn_id UUID;
    v_vj_id UUID;
    v_qh_id UUID;
BEGIN
    SELECT id INTO v_vn_id FROM airlines WHERE code = 'VN' AND deleted_at IS NULL LIMIT 1;
    SELECT id INTO v_vj_id FROM airlines WHERE code = 'VJ' AND deleted_at IS NULL LIMIT 1;
    SELECT id INTO v_qh_id FROM airlines WHERE code = 'QH' AND deleted_at IS NULL LIMIT 1;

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

    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000001', v_vn_id, 'VN-A890', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;

    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000002', v_vn_id, 'VN-A891', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;

    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000003', v_vj_id, 'VN-A699', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;

    INSERT INTO planes (id, airline_id, registration_code, max_seats, cabin_layout, status)
    VALUES ('c0000000-0000-0000-0000-000000000004', v_qh_id, 'VN-A588', 180, v_layout, 'ACTIVE')
    ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO NOTHING;
END $$;

-- 4. FLIGHTS
INSERT INTO flights (
    id, flight_number, airline_id, plane_id,
    departure_airport_id, arrival_airport_id,
    departure_time, arrival_time, status,
    base_price_economy, base_price_business
)
SELECT
    f.id, f.flight_number, al.id, pl.id,
    dep.id, arr.id,
    f.dep_time, f.arr_time, f.status::flight_status,
    f.eco_price, f.bus_price
FROM (
    VALUES
        -- Fixed Test Flight cho Postman Environment & E2E tests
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

        -- Dummy flight cho Booking Service migration unit tests
        ('4f66e925-466a-486c-b85c-827747cd24e2'::uuid, 'VN999', 'VN', 'VN-A891', 'HAN', 'SGN',
         (date_trunc('day', now() + interval '1 day') + interval '6 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '8 hours 15 minutes'),
         'SCHEDULED', 1200000.00, 3000000.00),

        -- Catalog Flights
        ('d0000000-0000-0000-0000-000000000001'::uuid, 'VN210', 'VN', 'VN-A890', 'SGN', 'HAN',
         (date_trunc('day', now() + interval '1 day') + interval '6 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '8 hours 15 minutes'),
         'SCHEDULED', 1500000.00, 3500000.00),

        ('d0000000-0000-0000-0000-000000000002'::uuid, 'VN214', 'VN', 'VN-A890', 'SGN', 'HAN',
         (date_trunc('day', now() + interval '1 day') + interval '9 hours 30 minutes'),
         (date_trunc('day', now() + interval '1 day') + interval '11 hours 45 minutes'),
         'SCHEDULED', 1650000.00, 3800000.00),

        ('d0000000-0000-0000-0000-000000000006'::uuid, 'VJ130', 'VJ', 'VN-A699', 'SGN', 'HAN',
         (date_trunc('day', now() + interval '1 day') + interval '8 hours'),
         (date_trunc('day', now() + interval '1 day') + interval '10 hours 10 minutes'),
         'SCHEDULED', 1250000.00, 2800000.00)
) AS f(id, flight_number, airline_code, plane_reg, dep_iata, arr_iata, dep_time, arr_time, status, eco_price, bus_price)
JOIN airlines al ON al.code = f.airline_code AND al.deleted_at IS NULL
JOIN planes pl ON pl.registration_code = f.plane_reg AND pl.deleted_at IS NULL
JOIN airports dep ON dep.iata_code = f.dep_iata AND dep.deleted_at IS NULL
JOIN airports arr ON arr.iata_code = f.arr_iata AND arr.deleted_at IS NULL
WHERE NOT EXISTS (
    SELECT 1 FROM flights fl WHERE fl.id = f.id
);
