#!/bin/sh
set -e

echo "=========================================================="
echo ">>> [AERO_SOA] Executing seed data scripts from /seed-data..."
echo "=========================================================="

for sql_file in /seed-data/*.sql; do
    if [ -f "$sql_file" ]; then
        echo ">>> [AERO_SOA] Executing $sql_file..."
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" -f "$sql_file"
    fi
done

echo ">>> [AERO_SOA] All seed data scripts executed successfully! <<<"
