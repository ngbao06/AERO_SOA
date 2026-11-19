-- ============================================================================
-- SEED DATA: Identity Service (PostgreSQL - identity_db)
-- Đồng bộ người dùng chuẩn E2E/Postman tests + nhân sự vận hành + hành khách đa dạng (+/- 7 ngày)
-- ============================================================================
\c identity_db;

-- Password hash for 'AdminSecret!123' (bcrypt 12 rounds)
-- $2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci

INSERT INTO users (
    id, email, password_hash, full_name, phone, date_of_birth, role, status, email_verified_at, created_at, updated_at
) VALUES
    -- 1. Tài khoản cố định cho Postman / E2E Tests & Super Admin (u-admin-01)
    ('a1b2c3d4-0000-0000-0000-000000000001', 'admin@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Super Admin', '+84901112233', '1988-03-15', 'ADMIN', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000002', 'gateagent@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Gate Agent 1', '+84900000002', '1993-07-20', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000003', 'passenger1@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Passenger One', '+84900000003', '1995-05-10', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000004', 'passenger2@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Passenger Two (VIP)', '+84900000004', '1991-11-22', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000005', 'pending@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Pending User', '+84900000005', '1999-02-14', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '1 day', NOW()),

    -- 2. Ban điều hành & Nhân viên Cửa khởi hành (Gate Agents)
    ('a1b2c3d4-0000-0000-0000-000000000012', 'ops.director@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Nguyễn Gia Bảo (CEO)', '+84902223344', '1984-09-01', 'ADMIN', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000021', 'gate.sgn01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lê Hoàng Nam (Gate SGN T1)', '+84913334455', '1992-04-12', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000022', 'gate.han01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Phạm Thu Hà (Gate HAN T1)', '+84914445566', '1994-08-19', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000023', 'gate.dad01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Võ Thành Đạt (Gate DAD)', '+84915556677', '1991-12-03', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000024', 'gate.pqc01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đặng Ngọc Ánh (Gate PQC)', '+84916667788', '1996-01-25', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000025', 'gate.cxr01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trần Minh Quang (Gate CXR)', '+84917778899', '1993-06-17', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000026', 'gate.hph01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Nguyễn Thị Lan (Gate HPH)', '+84918889900', '1995-10-08', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000027', 'gate.sin01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lim Wei Ming (Gate SIN)', '+6591234567', '1990-02-28', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000028', 'gate.icn01@aero.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Kim Min-jun (Gate ICN)', '+821023456789', '1989-11-11', 'GATE_AGENT', 'ACTIVE', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),

    -- 3. Hành khách (u-pass-01 .. u-pass-30) trải đều trong 7 ngày gần nhất
    ('a1b2c3d4-0000-0000-0000-000000000101', 'an.nguyen@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Nguyễn Văn An', '+84981234501', '1990-01-15', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000102', 'binh.tran@viettel.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trần Thị Bình', '+84981234502', '1992-03-22', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000103', 'long.le@fpt.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lê Hoàng Long', '+84981234503', '1989-07-04', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000104', 'tuan.pham@vng.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Phạm Minh Tuấn', '+84981234504', '1994-09-18', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000105', 'huong.hoang@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Hoàng Mai Hương', '+84981234505', '1997-04-30', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000106', 'khoa.vu@techcombank.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Vũ Đăng Khoa', '+84981234506', '1991-06-12', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000107', 'linh.do@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đỗ Thùy Linh', '+84981234507', '1998-12-05', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000108', 'duc.bui@vingroup.net', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Bùi Anh Đức', '+84981234508', '1988-08-21', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000109', 'thao.ngo@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Ngô Phương Thảo', '+84981234509', '1996-02-17', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000110', 'son.duong@masan.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Dương Trường Sơn', '+84981234510', '1993-10-09', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000111', 'vy.ly@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lý Khánh Vy', '+84981234511', '1997-07-14', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000112', 'hai.truong@bidv.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trương Quang Hải', '+84981234512', '1992-05-26', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000113', 'ngoc.dinh@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đinh Bảo Ngọc', '+84981234513', '2000-03-08', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000114', 'kiet.phan@outlook.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Phan Tuấn Kiệt', '+84981234514', '1994-11-02', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000115', 'my.ha@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Hà Trà My', '+84981234515', '1995-09-19', 'PASSENGER', 'SUSPENDED', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000116', 'hung.trinh@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trịnh Quốc Hưng', '+84981234516', '1989-04-03', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000117', 'trang.doan@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đoàn Minh Trang', '+84981234517', '1996-08-11', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000118', 'lam.ho@shopee.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Hồ Tùng Lâm', '+84981234518', '1991-12-27', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000119', 'quynh.luong@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lương Như Quỳnh', '+84981234519', '1999-06-23', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW() - INTERVAL '1 day', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000120', 'thang.cao@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Cao Đức Thắng', '+84981234520', '1995-01-30', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000121', 'minh.vo@momo.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Võ Nhật Minh', '+84981234521', '1993-04-14', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000122', 'chau.le@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Lê Bảo Châu', '+84981234522', '1998-07-29', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000123', 'khanh.dang@grab.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Đặng Duy Khánh', '+84981234523', '1990-10-16', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000124', 'yen.nguyen@vinamilk.com.vn', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Nguyễn Hải Yến', '+84981234524', '1987-02-09', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000125', 'dat.huynh@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Huỳnh Tấn Đạt', '+84981234525', '1994-05-03', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000126', 'mai.bui@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Bùi Tuyết Mai', '+84981234526', '1996-11-18', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000127', 'david.tan@singaporeair.sg', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'David Tan Wei Jie', '+6598765432', '1986-08-25', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000128', 'jiyeon.park@naver.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Park Ji-yeon', '+821098765432', '1995-03-19', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000129', 'phuc.truong@gmail.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Trương Hồng Phúc', '+84981234529', '1991-09-07', 'PASSENGER', 'INACTIVE', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000130', 'tam.vo@yahoo.com', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Võ Minh Tâm', '+84981234530', '1997-12-12', 'PASSENGER', 'ACTIVE', NOW() - INTERVAL '12 hours', NOW() - INTERVAL '12 hours', NOW())
ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    date_of_birth = EXCLUDED.date_of_birth,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    email_verified_at = EXCLUDED.email_verified_at,
    created_at = EXCLUDED.created_at,
    updated_at = NOW();
