\c loyalty_db;

-- Seed Tier Rules
INSERT INTO tier_rules (id, tier, minimum_points, minimum_flight_miles, status, created_at, updated_at) VALUES
(gen_random_uuid(), 'SILVER', 0, 0, 'ACTIVE', now(), now()),
(gen_random_uuid(), 'GOLD', 1000, 5000, 'ACTIVE', now(), now()),
(gen_random_uuid(), 'DIAMOND', 5000, 25000, 'ACTIVE', now(), now())
ON CONFLICT (tier) WHERE deleted_at IS NULL DO NOTHING;

-- Seed Vouchers
INSERT INTO vouchers (id, code, discount_type, discount_value, status, expires_at, created_at, updated_at) VALUES
(gen_random_uuid(), 'WELCOME10', 'PERCENT', 10.00, 'AVAILABLE', now() + interval '30 days', now(), now()),
(gen_random_uuid(), 'SUMMER2026', 'FIXED', 500.00, 'AVAILABLE', '2026-08-31 23:59:59', now(), now()),
(gen_random_uuid(), 'LOYALTY50', 'FIXED', 50.00, 'AVAILABLE', now() + interval '365 days', now(), now())
ON CONFLICT (code) WHERE deleted_at IS NULL DO NOTHING;
