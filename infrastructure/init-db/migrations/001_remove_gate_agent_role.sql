-- ============================================================================
-- MIGRATION 001: Remove deprecated GATE_AGENT role from identity_db
-- Safely migrates existing GATE_AGENT users to PASSENGER without data loss,
-- then recreates PostgreSQL enum user_role with ('PASSENGER', 'ADMIN').
-- Idempotent: safe to re-run on databases already migrated.
-- ============================================================================
\c identity_db;

DO $$
DECLARE
    has_gate_agent BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid
        WHERE t.typname = 'user_role'
          AND e.enumlabel = 'GATE_AGENT'
    ) INTO has_gate_agent;

    IF has_gate_agent THEN
        -- 1. Preserve all existing user rows by migrating GATE_AGENT -> PASSENGER
        UPDATE users
        SET role = 'PASSENGER',
            updated_at = NOW()
        WHERE role::text = 'GATE_AGENT';

        -- 2. Swap enum type cleanly
        CREATE TYPE user_role_v2 AS ENUM ('PASSENGER', 'ADMIN');

        ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
        ALTER TABLE users
            ALTER COLUMN role TYPE user_role_v2
            USING (
                CASE
                    WHEN role::text = 'ADMIN' THEN 'ADMIN'::user_role_v2
                    ELSE 'PASSENGER'::user_role_v2
                END
            );
        ALTER TABLE users ALTER COLUMN role SET DEFAULT 'PASSENGER'::user_role_v2;

        DROP TYPE user_role;
        ALTER TYPE user_role_v2 RENAME TO user_role;
    END IF;
END $$;
