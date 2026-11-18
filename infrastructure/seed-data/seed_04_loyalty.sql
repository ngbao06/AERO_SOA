-- ============================================================================
-- SEED DATA: Loyalty & Voucher Service (PostgreSQL - loyalty_db)
-- Đồng bộ toàn bộ Tier Rules, Loyalty Members (26 users) và 16 Vouchers từ adminMockData.js
-- ============================================================================
\c loyalty_db;

-- 1. TIER RULES (Đồng bộ điểm tối thiểu và dặm bay từ adminMockData.js)
INSERT INTO tier_rules (id, tier, minimum_points, minimum_flight_miles, status, created_at, updated_at) VALUES
    ('ea000000-0000-0000-0000-000000000001', 'SILVER',  5000,  2500,  'ACTIVE', now(), now()),
    ('ea000000-0000-0000-0000-000000000002', 'GOLD',    15000, 8000,  'ACTIVE', now(), now()),
    ('ea000000-0000-0000-0000-000000000003', 'DIAMOND', 40000, 20000, 'ACTIVE', now(), now())
ON CONFLICT (tier) WHERE deleted_at IS NULL DO UPDATE SET
    minimum_points = EXCLUDED.minimum_points,
    minimum_flight_miles = EXCLUDED.minimum_flight_miles,
    status = EXCLUDED.status,
    updated_at = NOW();

-- 2. LOYALTY MEMBERS (Tài khoản E2E + toàn bộ 26 người dùng từ adminMockData.js)
INSERT INTO loyalty_members (id, user_id, tier, points_balance, created_at, updated_at) VALUES
    ('eb000000-0000-0000-0000-000000000001', 'a1b2c3d4-0000-0000-0000-000000000003', 'SILVER',  500,    now(), now()),
    ('eb000000-0000-0000-0000-000000000002', 'a1b2c3d4-0000-0000-0000-000000000004', 'GOLD',    15000,  now(), now()),
    ('eb000000-0000-0000-0000-000000000011', 'a1b2c3d4-0000-0000-0000-000000000001', 'DIAMOND', 125000, now(), now()),
    ('eb000000-0000-0000-0000-000000000012', 'a1b2c3d4-0000-0000-0000-000000000012', 'DIAMOND', 98000,  now(), now()),
    ('eb000000-0000-0000-0000-000000000021', 'a1b2c3d4-0000-0000-0000-000000000021', 'GOLD',    15000,  now(), now()),
    ('eb000000-0000-0000-0000-000000000022', 'a1b2c3d4-0000-0000-0000-000000000022', 'GOLD',    14200,  now(), now()),
    ('eb000000-0000-0000-0000-000000000023', 'a1b2c3d4-0000-0000-0000-000000000023', 'SILVER',  6500,   now(), now()),
    ('eb000000-0000-0000-0000-000000000024', 'a1b2c3d4-0000-0000-0000-000000000024', 'SILVER',  4200,   now(), now()),
    ('eb000000-0000-0000-0000-000000000101', 'a1b2c3d4-0000-0000-0000-000000000101', 'DIAMOND', 48500,  now(), now()),
    ('eb000000-0000-0000-0000-000000000102', 'a1b2c3d4-0000-0000-0000-000000000102', 'GOLD',    22400,  now(), now()),
    ('eb000000-0000-0000-0000-000000000103', 'a1b2c3d4-0000-0000-0000-000000000103', 'GOLD',    18900,  now(), now()),
    ('eb000000-0000-0000-0000-000000000104', 'a1b2c3d4-0000-0000-0000-000000000104', 'DIAMOND', 64200,  now(), now()),
    ('eb000000-0000-0000-0000-000000000105', 'a1b2c3d4-0000-0000-0000-000000000105', 'SILVER',  7800,   now(), now()),
    ('eb000000-0000-0000-0000-000000000106', 'a1b2c3d4-0000-0000-0000-000000000106', 'GOLD',    26100,  now(), now()),
    ('eb000000-0000-0000-0000-000000000107', 'a1b2c3d4-0000-0000-0000-000000000107', 'SILVER',  5400,   now(), now()),
    ('eb000000-0000-0000-0000-000000000108', 'a1b2c3d4-0000-0000-0000-000000000108', 'DIAMOND', 52300,  now(), now()),
    ('eb000000-0000-0000-0000-000000000109', 'a1b2c3d4-0000-0000-0000-000000000109', 'SILVER',  3200,   now(), now()),
    ('eb000000-0000-0000-0000-000000000110', 'a1b2c3d4-0000-0000-0000-000000000110', 'GOLD',    14700,  now(), now()),
    ('eb000000-0000-0000-0000-000000000111', 'a1b2c3d4-0000-0000-0000-000000000111', 'SILVER',  8900,   now(), now()),
    ('eb000000-0000-0000-0000-000000000112', 'a1b2c3d4-0000-0000-0000-000000000112', 'GOLD',    19500,  now(), now()),
    ('eb000000-0000-0000-0000-000000000113', 'a1b2c3d4-0000-0000-0000-000000000113', 'SILVER',  0,      now(), now()),
    ('eb000000-0000-0000-0000-000000000114', 'a1b2c3d4-0000-0000-0000-000000000114', 'SILVER',  4600,   now(), now()),
    ('eb000000-0000-0000-0000-000000000115', 'a1b2c3d4-0000-0000-0000-000000000115', 'SILVER',  1200,   now(), now()),
    ('eb000000-0000-0000-0000-000000000116', 'a1b2c3d4-0000-0000-0000-000000000116', 'GOLD',    21800,  now(), now()),
    ('eb000000-0000-0000-0000-000000000117', 'a1b2c3d4-0000-0000-0000-000000000117', 'SILVER',  6300,   now(), now()),
    ('eb000000-0000-0000-0000-000000000118', 'a1b2c3d4-0000-0000-0000-000000000118', 'DIAMOND', 41200,  now(), now()),
    ('eb000000-0000-0000-0000-000000000119', 'a1b2c3d4-0000-0000-0000-000000000119', 'SILVER',  500,    now(), now()),
    ('eb000000-0000-0000-0000-000000000120', 'a1b2c3d4-0000-0000-0000-000000000120', 'GOLD',    16400,  now(), now())
ON CONFLICT (user_id) WHERE deleted_at IS NULL DO UPDATE SET
    tier = EXCLUDED.tier,
    points_balance = EXCLUDED.points_balance,
    updated_at = NOW();

-- 3. VOUCHERS (Vouchers E2E tests + 16 Vouchers giả lập trước/sau ngày hiện tại)
INSERT INTO vouchers (
    id, code, discount_type, discount_value, status, expires_at, owner_user_id, used_by_booking_id, used_at, created_at, updated_at
) VALUES
    -- E2E test vouchers
    ('cd1b2c3d-0000-0000-0000-000000000001', 'WELCOME10',      'PERCENT', 10.00,     'AVAILABLE', NOW() + INTERVAL '60 days', NULL, NULL, NULL, NOW() - INTERVAL '15 days', NOW()),
    ('ec000000-0000-0000-0000-000000000002', 'FLIGHT50K',      'FIXED',   50000.00,  'AVAILABLE', NOW() + INTERVAL '30 days', NULL, NULL, NULL, NOW() - INTERVAL '14 days', NOW()),
    ('ec000000-0000-0000-0000-000000000003', 'SUMMER2026',     'FIXED',   500.00,    'AVAILABLE', NOW() + INTERVAL '45 days', NULL, NULL, NULL, NOW() - INTERVAL '13 days', NOW()),
    ('ec000000-0000-0000-0000-000000000004', 'LOYALTY50',      'FIXED',   50.00,     'AVAILABLE', NOW() + INTERVAL '365 days', NULL, NULL, NULL, NOW() - INTERVAL '12 days', NOW()),
    ('ec000000-0000-0000-0000-000000000005', 'EXPIREDVOUCHER', 'PERCENT', 20.00,     'EXPIRED',   NOW() - INTERVAL '1 day', NULL, NULL, NULL, NOW() - INTERVAL '15 days', NOW()),
    ('ec000000-0000-0000-0000-000000000006', 'USEDVOUCHER',    'FIXED',   100000.00, 'USED',      NOW() + INTERVAL '30 days', NULL, NULL, NOW() - INTERVAL '2 days', NOW() - INTERVAL '10 days', NOW()),

    -- 15 Vouchers còn lại từ adminMockData.js (vc-02 .. vc-16; vc-01 là WELCOME10 ở trên)
    ('ec000000-0000-0000-0000-000000000102', 'AUTUMN2026',     'FIXED',   200000.00, 'AVAILABLE', NOW() + INTERVAL '15 days', NULL, NULL, NULL, NOW() - INTERVAL '15 days', NOW()),
    ('ec000000-0000-0000-0000-000000000103', 'SGNHAN150K',     'FIXED',   150000.00, 'AVAILABLE', NOW() + INTERVAL '12 days', NULL, NULL, NULL, NOW() - INTERVAL '14 days', NOW()),
    ('ec000000-0000-0000-0000-000000000104', 'VIPDIAMOND25',   'PERCENT', 25.00,     'AVAILABLE', NOW() + INTERVAL '45 days', 'a1b2c3d4-0000-0000-0000-000000000101', NULL, NULL, NOW() - INTERVAL '13 days', NOW()),
    ('ec000000-0000-0000-0000-000000000105', 'VIPGOLD15',      'PERCENT', 15.00,     'USED',      NOW() + INTERVAL '15 days', 'a1b2c3d4-0000-0000-0000-000000000102', 'b0008902-0000-0000-0000-000000008902', NOW() - INTERVAL '13 days', NOW() - INTERVAL '15 days', NOW()),
    ('ec000000-0000-0000-0000-000000000106', 'VNPAYQR100K',    'FIXED',   100000.00, 'AVAILABLE', NOW() + INTERVAL '25 days', NULL, NULL, NULL, NOW() - INTERVAL '11 days', NOW()),
    ('ec000000-0000-0000-0000-000000000107', 'MOMODEAL80K',    'FIXED',   80000.00,  'AVAILABLE', NOW() + INTERVAL '25 days', NULL, NULL, NULL, NOW() - INTERVAL '10 days', NOW()),
    ('ec000000-0000-0000-0000-000000000108', 'FLYBUSINESS500', 'FIXED',   500000.00, 'AVAILABLE', NOW() + INTERVAL '40 days', NULL, NULL, NULL, NOW() - INTERVAL '9 days', NOW()),
    ('ec000000-0000-0000-0000-000000000109', 'PHUQUOC20',      'PERCENT', 20.00,     'AVAILABLE', NOW() + INTERVAL '10 days', NULL, NULL, NULL, NOW() - INTERVAL '8 days', NOW()),
    ('ec000000-0000-0000-0000-000000000110', 'DANANGTRIP',     'FIXED',   180000.00, 'USED',      NOW() + INTERVAL '14 days', 'a1b2c3d4-0000-0000-0000-000000000103', 'b0008912-0000-0000-0000-000000008912', NOW() - INTERVAL '3 days', NOW() - INTERVAL '12 days', NOW()),
    ('ec000000-0000-0000-0000-000000000111', 'COMPENSATE300',  'FIXED',   300000.00, 'AVAILABLE', NOW() + INTERVAL '60 days', 'a1b2c3d4-0000-0000-0000-000000000104', NULL, NULL, NOW() - INTERVAL '7 days', NOW()),
    ('ec000000-0000-0000-0000-000000000112', 'FLASH1010',      'PERCENT', 12.00,     'USED',      NOW() + INTERVAL '8 days', NULL, 'b0008901-0000-0000-0000-000000008901', NOW() - INTERVAL '14 days', NOW() - INTERVAL '15 days', NOW()),
    ('ec000000-0000-0000-0000-000000000113', 'WEEKEND120K',    'FIXED',   120000.00, 'AVAILABLE', NOW() + INTERVAL '15 days', NULL, NULL, NULL, NOW() - INTERVAL '6 days', NOW()),
    ('ec000000-0000-0000-0000-000000000114', 'SUMMEROLD',      'PERCENT', 15.00,     'CANCELLED', NOW() - INTERVAL '10 days', NULL, NULL, NULL, NOW() - INTERVAL '15 days', NOW()),
    ('ec000000-0000-0000-0000-000000000115', 'TET2027EARLY',   'FIXED',   350000.00, 'AVAILABLE', NOW() + INTERVAL '90 days', NULL, NULL, NULL, NOW() - INTERVAL '4 days', NOW()),
    ('ec000000-0000-0000-0000-000000000116', 'AERO9999',       'PERCENT', 18.00,     'AVAILABLE', NOW() + INTERVAL '30 days', 'a1b2c3d4-0000-0000-0000-000000000108', NULL, NULL, NOW() - INTERVAL '2 days', NOW())
ON CONFLICT (code) WHERE deleted_at IS NULL DO UPDATE SET
    discount_type = EXCLUDED.discount_type,
    discount_value = EXCLUDED.discount_value,
    status = EXCLUDED.status,
    expires_at = EXCLUDED.expires_at,
    owner_user_id = EXCLUDED.owner_user_id,
    used_at = EXCLUDED.used_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();
