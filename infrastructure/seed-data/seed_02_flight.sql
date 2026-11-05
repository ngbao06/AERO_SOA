-- Minimal deterministic demo data. Fresh database assigns IDs from 1.
\c flight_db;

INSERT INTO
    airlines (code, name, country, status)
VALUES (
        'VN',
        'Vietnam Airlines',
        'Vietnam',
        'ACTIVE'
    );

INSERT INTO
    airports (
        iata_code,
        icao_code,
        name,
        city,
        country,
        timezone,
        status
    )
VALUES (
        'SGN',
        'VVTS',
        'Sân bay Quốc tế Tân Sơn Nhất',
        'TP. Hồ Chí Minh',
        'Vietnam',
        'Asia/Ho_Chi_Minh',
        'ACTIVE'
    ),
    (
        'HAN',
        'VVNB',
        'Sân bay Quốc tế Nội Bài',
        'Hà Nội',
        'Vietnam',
        'Asia/Ho_Chi_Minh',
        'ACTIVE'
    );

INSERT INTO planes (airline_id, registration_code, max_seats, cabin_layout, status) VALUES (
    1,
    'VN-A001',
    12,
    '{"sections":[{"cabinClass":"BUSINESS","rows":[1],"seatsPerRow":["A","B"]},{"cabinClass":"ECONOMY","rows":[2,3],"seatsPerRow":["A","B","C","D","E"]}]}'::jsonb,
    'ACTIVE'
);

INSERT INTO
    flights (
        flight_number,
        airline_id,
        plane_id,
        departure_airport_id,
        arrival_airport_id,
        departure_time,
        arrival_time,
        status,
        base_price_economy,
        base_price_business
    )
VALUES (
        'VN201',
        1,
        1,
        1,
        2,
        now() + interval '1 day',
        now() + interval '1 day 2 hours',
        'SCHEDULED',
        1500000,
        3500000
    ),
    (
        'VN202',
        1,
        1,
        2,
        1,
        now() + interval '2 days',
        now() + interval '2 days 2 hours',
        'SCHEDULED',
        1500000,
        3500000
    );