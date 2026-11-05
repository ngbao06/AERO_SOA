-- Minimal deterministic demo data. Numeric references match the fresh service seeds.
\c booking_db;

INSERT INTO
    seats (
        flight_id,
        seat_number,
        cabin_class,
        status
    )
VALUES (1, '1A', 'BUSINESS', 'SOLD'),
    (
        1,
        '1B',
        'BUSINESS',
        'AVAILABLE'
    ),
    (
        1,
        '2A',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '2B',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '2C',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '2D',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '2E',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '3A',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '3B',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '3C',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '3D',
        'ECONOMY',
        'AVAILABLE'
    ),
    (
        1,
        '3E',
        'ECONOMY',
        'AVAILABLE'
    )
ON CONFLICT (flight_id, seat_number) WHERE deleted_at IS NULL DO NOTHING;

INSERT INTO
    bookings (
        user_id,
        flight_id,
        status,
        subtotal_amount,
        discount_amount,
        total_amount,
        saga_id,
        expires_at
    )
VALUES (
        3,
        1,
        'CONFIRMED',
        3500000,
        0,
        3500000,
        'SGA-A1B2C3D4',
        now() + interval '1 day'
    )
ON CONFLICT (saga_id) WHERE deleted_at IS NULL DO NOTHING;

INSERT INTO
    tickets (
        booking_id,
        seat_id,
        pnr_code,
        status,
        cabin_class,
        passenger_full_name,
        issued_at
    )
VALUES (
        1,
        1,
        'AERO0001',
        'ISSUED',
        'BUSINESS',
        'Nguyễn Văn An',
        now()
    )
ON CONFLICT (pnr_code) WHERE deleted_at IS NULL DO UPDATE SET
    passenger_full_name = EXCLUDED.passenger_full_name,
    updated_at = NOW();
