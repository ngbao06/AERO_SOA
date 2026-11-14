#!/bin/sh
set -e

mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache

if [ "$(id -u)" = "0" ]; then
    chown -R www-data:www-data storage bootstrap/cache 2>/dev/null || true
    chmod -R 775 storage bootstrap/cache 2>/dev/null || true
fi

if [ ! -f .env ] && [ -f .env.example ]; then
    cp .env.example .env
fi

# Warm Laravel config & route caches in non-testing environments using active container env vars
if [ "${APP_ENV:-production}" != "testing" ]; then
    php artisan config:cache --no-interaction >/dev/null 2>&1 || true
    php artisan route:cache --no-interaction >/dev/null 2>&1 || true
fi

# Run migrations if enabled (e.g., local / dev / staging)
if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
    echo "[payment-service] Running database migrations..."
    php artisan migrate --force --no-interaction || echo "[payment-service] Warning: Migration skipped or DB not ready"
fi

# If launched as RabbitMQ command consumer daemon without Supervisor, supervise & auto-restart on crash
if [ "$1" = "php" ] && [ "$2" = "artisan" ] && [ "$3" = "payments:consume-commands" ]; then
    IS_BOUNDED=false
    for arg in "$@"; do
        case "$arg" in
            --once|--limit=*)
                IS_BOUNDED=true
                ;;
        esac
    done

    if [ "$IS_BOUNDED" = "false" ]; then
        echo "[payment-worker] Starting supervised RabbitMQ worker loop (auto-restart enabled)..."
        TERM_REQUESTED=false
        trap 'TERM_REQUESTED=true; kill -TERM "$CHILD_PID" 2>/dev/null || true' INT TERM

        while [ "$TERM_REQUESTED" = "false" ]; do
            "$@" &
            CHILD_PID=$!
            wait "$CHILD_PID"
            EXIT_CODE=$?

            if [ "$TERM_REQUESTED" = "true" ]; then
                echo "[payment-worker] Graceful shutdown completed."
                exit 0
            fi

            echo "[payment-worker] Worker exited with code ${EXIT_CODE}. Restarting in 2 seconds..."
            sleep 2
        done
        exit 0
    fi
fi

exec "$@"
