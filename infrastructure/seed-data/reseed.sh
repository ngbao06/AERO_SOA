#!/bin/sh
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MONGO_USER="${MONGO_ROOT_USER:-admin}"
MONGO_PASS="${MONGO_ROOT_PASSWORD:-mongo_dev_root_secret}"

echo "=========================================================="
echo ">>> [AERO_SOA] Re-seeding PostgreSQL & MongoDB (+/- 15 days)"
echo "=========================================================="

for sql_file in "$SCRIPT_DIR"/*.sql; do
    [ -f "$sql_file" ] || continue
    echo ">>> [PostgreSQL] Executing $(basename "$sql_file")..."
    docker compose exec -T postgres-db psql -v ON_ERROR_STOP=1 -U postgres < "$sql_file"
done

for js_file in "$SCRIPT_DIR"/*.js; do
    [ -f "$js_file" ] || continue
    echo ">>> [MongoDB] Executing $(basename "$js_file")..."
    docker compose exec -T mongo-db mongosh -u "$MONGO_USER" -p "$MONGO_PASS" --authenticationDatabase admin --quiet < "$js_file"
done

echo ">>> [AERO_SOA] All PostgreSQL & MongoDB seed scripts executed successfully!"
