-- ============================================================================
-- SEED DATA: Loyalty & Voucher Service (PostgreSQL - loyalty_db)
-- ============================================================================
\c loyalty_db;

-- 1. TIER RULES
INSERT INTO tier_rules (id, tier, minimum_points, minimum_flight_miles, status, created_at, updated_at) VALUES
    ('ea000000-0000-0000-0000-000000000001', 'SILVER', 0, 0, 'ACTIVE', now(), now()),
    ('ea000000-0000-0000-0000-000000000002', 'GOLD', 1000, 5000, 'ACTIVE', now(), now()),
    ('ea000000-0000-0000-0000-000000000003', 'DIAMOND', 5000, 25000, 'ACTIVE', now(), now())
ON CONFLICT (tier) WHERE deleted_at IS NULL DO NOTHING;

-- 2. LOYALTY MEMBERS
INSERT INTO loyalty_members (id, user_id, tier, points_balance, created_at, updated_at) VALUES
    ('eb000000-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000003', 'SILVER', 500, now(), now()),
    ('eb000000-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000004', 'GOLD', 15000, now(), now())
ON CONFLICT (user_id) WHERE deleted_at IS NULL DO NOTHING;

-- 3. VOUCHERS
INSERT INTO vouchers (id, code, discount_type, discount_value, status, expires_at, created_at, updated_at) VALUES
    ('cd1b2c3d-0000-0000-0000-000000000001', 'WELCOME10', 'PERCENT', 10.00, 'AVAILABLE', now() + interval '30 days', now(), now()),
    ('ec000000-0000-0000-0000-000000000002', 'FLIGHT50K', 'FIXED', 50000.00, 'AVAILABLE', now() + interval '30 days', now(), now()),
    ('ec000000-0000-0000-0000-000000000003', 'SUMMER2026', 'FIXED', 500.00, 'AVAILABLE', '2026-08-31 23:59:59', now(), now()),
    ('ec000000-0000-0000-0000-000000000004', 'LOYALTY50', 'FIXED', 50.00, 'AVAILABLE', now() + interval '365 days', now(), now()),
    ('ec000000-0000-0000-0000-000000000005', 'EXPIREDVOUCHER', 'PERCENT', 20.00, 'EXPIRED', now() - interval '1 day', now(), now()),
    ('ec000000-0000-0000-0000-000000000006', 'USEDVOUCHER', 'FIXED', 100000.00, 'USED', now() + interval '30 days', now(), now())
ON CONFLICT (code) WHERE deleted_at IS NULL DO NOTHING;
