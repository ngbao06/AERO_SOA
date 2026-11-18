-- ============================================================================
-- SEED DATA: Identity Service (PostgreSQL - identity_db)
-- Đồng bộ toàn bộ người dùng từ adminMockData.js + tài khoản E2E/Postman tests
-- ============================================================================
\c identity_db;

-- Password hash for 'AdminSecret!123' (bcrypt 12 rounds)
-- $2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci

INSERT INTO users (
    id, email, password_hash, full_name, phone, role, status, email_verified_at, created_at, updated_at
) VALUES
    -- 1. Tài khoản cố định cho Postman / E2E Tests & Super Admin (u-admin-01)
    ('a1b2c3d4-0000-0000-0000-000000000001', 'admin@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Super Admin', '+84901112233', 'ADMIN', 'ACTIVE', NOW() - INTERVAL '15 days', NOW() - INTERVAL '15 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000002', 'gateagent@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Gate Agent 1', '+84900000002', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '14 days', NOW() - INTERVAL '14 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000003', 'passenger1@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Passenger One', '+84900000003', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '13 days', NOW() - INTERVAL '13 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000004', 'passenger2@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Passenger Two (VIP)', '+84900000004', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '12 days', NOW() - INTERVAL '12 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000005', 'pending@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Pending User', '+84900000005', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '1 day', NOW()),

    -- 2. Ban điều hành & Nhân viên Cửa khởi hành (Gate Agents) từ adminMockData.js
    ('a1b2c3d4-0000-0000-0000-000000000012', 'ops.director@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Nguyễn Gia Bảo (CEO)', '+84902223344', 'ADMIN', 'ACTIVE', NOW() - INTERVAL '15 days', NOW() - INTERVAL '15 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000021', 'gate.sgn01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lê Hoàng Nam (Gate SGN T1)', '+84913334455', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '14 days', NOW() - INTERVAL '14 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000022', 'gate.han01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Phạm Thu Hà (Gate HAN T1)', '+84914445566', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '13 days', NOW() - INTERVAL '13 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000023', 'gate.dad01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Võ Thành Đạt (Gate DAD)', '+84915556677', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '12 days', NOW() - INTERVAL '12 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000024', 'gate.pqc01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đặng Ngọc Ánh (Gate PQC)', '+84916667788', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '11 days', NOW() - INTERVAL '11 days', NOW()),

    -- 3. Hành khách (u-pass-01 .. u-pass-20) từ adminMockData.js
    ('a1b2c3d4-0000-0000-0000-000000000101', 'an.nguyen@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Nguyễn Văn An', '+84981234501', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '14 days', NOW() - INTERVAL '14 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000102', 'binh.tran@viettel.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trần Thị Bình', '+84981234502', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '13 days', NOW() - INTERVAL '13 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000103', 'long.le@fpt.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lê Hoàng Long', '+84981234503', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '12 days', NOW() - INTERVAL '12 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000104', 'tuan.pham@vng.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Phạm Minh Tuấn', '+84981234504', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '11 days', NOW() - INTERVAL '11 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000105', 'huong.hoang@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Hoàng Mai Hương', '+84981234505', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000106', 'khoa.vu@techcombank.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Vũ Đăng Khoa', '+84981234506', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000107', 'linh.do@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đỗ Thùy Linh', '+84981234507', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000108', 'duc.bui@vingroup.net', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Bùi Anh Đức', '+84981234508', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000109', 'thao.ngo@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Ngô Phương Thảo', '+84981234509', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000110', 'son.duong@masan.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Dương Trường Sơn', '+84981234510', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000111', 'vy.ly@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lý Khánh Vy', '+84981234511', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000112', 'hai.truong@bidv.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trương Quang Hải', '+84981234512', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000113', 'ngoc.dinh@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đinh Bảo Ngọc', '+84981234513', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000114', 'kiet.phan@outlook.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Phan Tuấn Kiệt', '+84981234514', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000115', 'my.ha@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Hà Trà My', '+84981234515', 'PASSENGER', 'SUSPENDED', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000116', 'hung.trinh@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trịnh Quốc Hưng', '+84981234516', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000117', 'trang.doan@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đoàn Minh Trang', '+84981234517', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000118', 'lam.ho@shopee.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Hồ Tùng Lâm', '+84981234518', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000119', 'quynh.luong@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lương Như Quỳnh', '+84981234519', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '1 day', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000120', 'thang.cao@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Cao Đức Thắng', '+84981234520', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day', NOW())
ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    email_verified_at = EXCLUDED.email_verified_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();
