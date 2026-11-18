#!/bin/sh
set -e

echo ">>> [AERO_SOA] Granting schema, table, and ownership permissions to service users..."

FLIGHT_USER="${POSTGRES_FLIGHT_USER:-flight_user}"
FLIGHT_DB="${POSTGRES_FLIGHT_DB:-flight_db}"

BOOKING_USER="${POSTGRES_BOOKING_USER:-booking_user}"
BOOKING_DB="${POSTGRES_BOOKING_DB:-booking_db}"

LOYALTY_USER="${POSTGRES_LOYALTY_USER:-loyalty_user}"
LOYALTY_DB="${POSTGRES_LOYALTY_DB:-loyalty_db}"

IDENTITY_USER="${POSTGRES_IDENTITY_USER:-identity_user}"
IDENTITY_DB="${POSTGRES_IDENTITY_DB:-identity_db}"

PAYMENT_USER="${POSTGRES_PAYMENT_USER:-payment_user}"
PAYMENT_DB="${POSTGRES_PAYMENT_DB:-payment_db}"

grant_db_permissions() {
    TARGET_DB="$1"
    TARGET_USER="$2"

    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$TARGET_DB" <<-EOSQL
        ALTER SCHEMA public OWNER TO "$TARGET_USER";
        GRANT ALL ON SCHEMA public TO "$TARGET_USER";
        GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO "$TARGET_USER";
        GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO "$TARGET_USER";
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO "$TARGET_USER";
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO "$TARGET_USER";

        DO \$\$
        DECLARE
            obj RECORD;
        BEGIN
            FOR obj IN
                SELECT tablename AS name
                FROM pg_tables
                WHERE schemaname = 'public'
                  AND tableowner IS DISTINCT FROM '$TARGET_USER'
            LOOP
                EXECUTE format('ALTER TABLE public.%I OWNER TO %I', obj.name, '$TARGET_USER');
            END LOOP;

            FOR obj IN
                SELECT sequencename AS name
                FROM pg_sequences
                WHERE schemaname = 'public'
                  AND sequenceowner IS DISTINCT FROM '$TARGET_USER'
            LOOP
                EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', obj.name, '$TARGET_USER');
            END LOOP;

            FOR obj IN
                SELECT t.typname AS name
                FROM pg_type t
                JOIN pg_namespace n ON n.oid = t.typnamespace
                WHERE n.nspname = 'public'
                  AND t.typtype = 'e'
                  AND pg_get_userbyid(t.typowner) IS DISTINCT FROM '$TARGET_USER'
            LOOP
                EXECUTE format('ALTER TYPE public.%I OWNER TO %I', obj.name, '$TARGET_USER');
            END LOOP;
        END
        \$\$;
EOSQL
}

grant_db_permissions "$FLIGHT_DB" "$FLIGHT_USER"
grant_db_permissions "$BOOKING_DB" "$BOOKING_USER"
grant_db_permissions "$LOYALTY_DB" "$LOYALTY_USER"
grant_db_permissions "$IDENTITY_DB" "$IDENTITY_USER"
grant_db_permissions "$PAYMENT_DB" "$PAYMENT_USER"

echo ">>> [AERO_SOA] All service users granted full permissions and ownership on their databases successfully! <<<"
