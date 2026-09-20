\c loyalty_db;

-- Seed Tier Rules
INSERT INTO tier_rules (tier, minimum_points, minimum_flight_miles, status) VALUES
('SILVER', 0, 0, 'ACTIVE'),
('GOLD', 1000, 5000, 'ACTIVE'),
('DIAMOND', 5000, 25000, 'ACTIVE')
ON CONFLICT (tier) DO NOTHING;

-- Seed Vouchers
INSERT INTO vouchers (code, discount_type, discount_value, status, expires_at) VALUES
('WELCOME10', 'PERCENT', 10.00, 'AVAILABLE', now() + interval '30 days'),
('SUMMER2026', 'FIXED', 500.00, 'AVAILABLE', '2026-08-31 23:59:59'),
('LOYALTY50', 'FIXED', 50.00, 'AVAILABLE', now() + interval '365 days')
ON CONFLICT (code) DO NOTHING;
