-- Minimal deterministic demo data. Fresh database assigns IDs from 1.
\c flight_db;

-- 1. AIRLINES
INSERT INTO airlines (code, name, country, status)
VALUES
    ('VN', 'Vietnam Airlines', 'Vietnam', 'ACTIVE'),
    ('VJ', 'VietJet Air', 'Vietnam', 'ACTIVE'),
    ('QH', 'Bamboo Airways', 'Vietnam', 'ACTIVE'),
    ('VU', 'Vietravel Airlines', 'Vietnam', 'ACTIVE'),
    ('BL', 'Pacific Airlines', 'Vietnam', 'ACTIVE'),
    ('SQ', 'Singapore Airlines', 'Singapore', 'ACTIVE')
ON CONFLICT (code) WHERE deleted_at IS NULL DO UPDATE SET
    name = EXCLUDED.name,
    country = EXCLUDED.country,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 2. AIRPORTS
INSERT INTO airports (iata_code, icao_code, name, city, country, timezone, status)
VALUES
    ('SGN', 'VVTS', 'Sân bay Quốc tế Tân Sơn Nhất', 'TP. Hồ Chí Minh', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('HAN', 'VVNB', 'Sân bay Quốc tế Nội Bài', 'Hà Nội', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('DAD', 'VVDN', 'Sân bay Quốc tế Đà Nẵng', 'Đà Nẵng', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('CXR', 'VVCR', 'Sân bay Quốc tế Cam Ranh', 'Khánh Hòa', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('PQC', 'VVPQ', 'Sân bay Quốc tế Phú Quốc', 'Kiên Giang', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE'),
    ('HPH', 'VVCI', 'Sân bay Quốc tế Cát Bi', 'Hải Phòng', 'Vietnam', 'Asia/Ho_Chi_Minh', 'ACTIVE')
ON CONFLICT (iata_code) WHERE deleted_at IS NULL DO UPDATE SET
    icao_code = EXCLUDED.icao_code,
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    country = EXCLUDED.country,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 3. PLANES
INSERT INTO planes (airline_id, registration_code, max_seats, cabin_layout, status)
SELECT
    al.id,
    p.reg,
    180,
    '{"sections": [{"cabinClass": "BUSINESS", "rows": [1, 2, 3, 4], "seatsPerRow": ["A", "B", "C", "D", "E", "F"]}, {"cabinClass": "ECONOMY", "rows": [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30], "seatsPerRow": ["A", "B", "C", "D", "E", "F"]}]}'::jsonb,
    'ACTIVE'::plane_status
FROM (VALUES
    ('VN', 'VN-A001'),
    ('VJ', 'VN-A650'),
    ('QH', 'VN-A588'),
    ('VU', 'VN-A268'),
    ('BL', 'VN-A561'),
    ('SQ', '9V-SMA')
) AS p(airline_code, reg)
JOIN airlines al ON al.code = p.airline_code AND al.deleted_at IS NULL
ON CONFLICT (registration_code) WHERE deleted_at IS NULL DO UPDATE SET
    airline_id = EXCLUDED.airline_id,
    cabin_layout = EXCLUDED.cabin_layout,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 4. FLIGHTS
INSERT INTO flights (
    flight_number, airline_id, plane_id, departure_airport_id, arrival_airport_id,
    departure_time, arrival_time, status, base_price_economy, base_price_business
)
SELECT
    f.flight_number,
    al.id,
    pl.id,
    dep.id,
    arr.id,
    f.dep_time,
    f.arr_time,
    f.status::flight_status,
    f.eco_price,
    f.bus_price
FROM (VALUES
    ('VN201', 'VN', 'VN-A001', 'SGN', 'HAN', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 2 hours', 'SCHEDULED', 1500000.00, 3500000.00),
    ('VN202', 'VN', 'VN-A001', 'HAN', 'SGN', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 2 hours', 'SCHEDULED', 1500000.00, 3500000.00),
    ('QH152', 'QH', 'VN-A588', 'DAD', 'HAN', NOW() + INTERVAL '1 day 4 hours', NOW() + INTERVAL '1 day 5 hours 30 mins', 'SCHEDULED', 1200000.00, 2800000.00),
    ('BL510', 'BL', 'VN-A561', 'HAN', 'CXR', NOW() + INTERVAL '1 day 6 hours', NOW() + INTERVAL '1 day 8 hours', 'SCHEDULED', 1350000.00, 3100000.00),
    ('VJ134', 'VJ', 'VN-A650', 'SGN', 'DAD', NOW() + INTERVAL '2 days 3 hours', NOW() + INTERVAL '2 days 4 hours 30 mins', 'SCHEDULED', 1100000.00, 2600000.00),
    ('VU302', 'VU', 'VN-A268', 'SGN', 'PQC', NOW() + INTERVAL '3 days 1 hour', NOW() + INTERVAL '3 days 2 hours', 'DELAYED', 950000.00, 2200000.00)
) AS f(flight_number, airline_code, plane_reg, dep_iata, arr_iata, dep_time, arr_time, status, eco_price, bus_price)
JOIN airlines al ON al.code = f.airline_code AND al.deleted_at IS NULL
JOIN planes pl ON pl.registration_code = f.plane_reg AND pl.deleted_at IS NULL
JOIN airports dep ON dep.iata_code = f.dep_iata AND dep.deleted_at IS NULL
JOIN airports arr ON arr.iata_code = f.arr_iata AND arr.deleted_at IS NULL
WHERE NOT EXISTS (
    SELECT 1 FROM flights WHERE flight_number = f.flight_number AND deleted_at IS NULL
);
