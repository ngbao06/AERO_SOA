-- Minimal deterministic demo data. Numeric references match the fresh service seeds.
\c loyalty_db;

INSERT INTO
    tier_rules (
        tier,
        minimum_points,
        minimum_flight_miles,
        status
    )
VALUES ('SILVER', 0, 0, 'ACTIVE'),
    (
        'GOLD',
        10000,
        10000,
        'ACTIVE'
    ),
    (
        'DIAMOND',
        50000,
        50000,
        'ACTIVE'
    )
ON CONFLICT (tier) WHERE deleted_at IS NULL DO NOTHING;

INSERT INTO
    loyalty_members (user_id, tier, points_balance)
VALUES (3, 'SILVER', 1500)
ON CONFLICT (user_id) WHERE deleted_at IS NULL DO NOTHING;

INSERT INTO
    vouchers (
        code,
        discount_type,
        discount_value,
        status,
        expires_at,
        owner_user_id
    )
VALUES (
        'WELCOME10',
        'PERCENT',
        10,
        'AVAILABLE',
        now() + interval '1 year',
        3
    ),
    (
        'FLYNOW200K',
        'FIXED',
        200000,
        'AVAILABLE',
        now() + interval '1 year',
        3
    ),
    (
        'SUMMER2026',
        'PERCENT',
        15,
        'AVAILABLE',
        now() + interval '1 year',
        3
    ),
    (
        'AEROVIP',
        'PERCENT',
        20,
        'AVAILABLE',
        now() + interval '1 year',
        3
    )
ON CONFLICT (code) WHERE deleted_at IS NULL DO NOTHING;
