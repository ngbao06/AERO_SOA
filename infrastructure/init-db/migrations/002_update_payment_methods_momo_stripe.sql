-- ============================================================================
-- MIGRATION 002: Update payment_method enum to ('MOMO', 'STRIPE')
-- Atomically converts existing VNPAY and BANK_TRANSFER rows to STRIPE and
-- preserves MOMO rows, then replaces the enum cleanly.
-- Idempotent: safe to re-run on databases already migrated.
-- ============================================================================
\c payment_db;

DO $$
DECLARE
    has_legacy_methods BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid
        WHERE t.typname = 'payment_method'
          AND e.enumlabel IN ('VNPAY', 'BANK_TRANSFER')
    ) INTO has_legacy_methods;

    IF has_legacy_methods THEN
        CREATE TYPE payment_method_v2 AS ENUM ('MOMO', 'STRIPE');

        ALTER TABLE payments
            ALTER COLUMN method TYPE payment_method_v2
            USING (
                CASE
                    WHEN method::text = 'MOMO' THEN 'MOMO'::payment_method_v2
                    ELSE 'STRIPE'::payment_method_v2
                END
            );

        DROP TYPE payment_method;
        ALTER TYPE payment_method_v2 RENAME TO payment_method;
    END IF;
END $$;
