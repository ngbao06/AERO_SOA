-- ============================================================================
-- SEED DATA: Identity Service (PostgreSQL - identity_db)
-- ============================================================================
\c identity_db;

-- Password hash for 'AdminSecret!123' (bcrypt 12 rounds)
-- $2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci

INSERT INTO users (
    id, email, password_hash, full_name, phone, role, status, email_verified_at, created_at, updated_at
) VALUES 
    ('a1b2c3d4-0000-0000-0000-000000000001', 'admin@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'System Admin', '+84900000001', 'ADMIN', 'ACTIVE', NOW(), NOW(), NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000002', 'gateagent@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Gate Agent 1', '+84900000002', 'GATE_AGENT', 'ACTIVE', NOW(), NOW(), NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000003', 'passenger1@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Passenger One', '+84900000003', 'PASSENGER', 'ACTIVE', NOW(), NOW(), NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000004', 'passenger2@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Passenger Two (VIP)', '+84900000004', 'PASSENGER', 'ACTIVE', NOW(), NOW(), NOW()),
    ('a1b2c3d4-0000-0000-0000-000000000005', 'pending@aero.test', '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci', 'Pending User', '+84900000005', 'PASSENGER', 'PENDING_VERIFICATION', NULL, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;
