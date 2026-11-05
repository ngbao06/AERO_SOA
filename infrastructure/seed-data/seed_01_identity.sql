-- Minimal deterministic demo data. Business IDs are generated as 1, 2, 3...
\c identity_db;

-- Password for every demo account: AdminSecret!123
INSERT INTO
    users (
        email,
        password_hash,
        full_name,
        phone,
        role,
        status,
        email_verified_at
    )
VALUES (
        'admin@aero.test',
        '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci',
        'Super Admin',
        '+84901112233',
        'ADMIN',
        'ACTIVE',
        now()
    ),
    (
        'gateagent@aero.test',
        '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci',
        'Gate Agent',
        '+84900000002',
        'GATE_AGENT',
        'ACTIVE',
        now()
    ),
    (
        'passenger1@aero.test',
        '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci',
        'Passenger One',
        '+84900000003',
        'PASSENGER',
        'ACTIVE',
        now()
    );