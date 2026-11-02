#!/bin/sh
set -e

if [ "$1" = "php-fpm" ]; then
    # Always run lightweight background scheduler for payment TTL expiration & transactional outbox relay
    (
        while true; do
            php /var/www/html/artisan payments:expire >/dev/null 2>&1 || true
            php /var/www/html/artisan payments:publish-outbox >/dev/null 2>&1 || true
            sleep 15
        done
    ) &

    # Optional embedded RabbitMQ command consumer (disabled when dedicated payment-worker container runs)
    if [ "${PAYMENT_EMBEDDED_WORKER:-false}" = "true" ]; then
        (
            while true; do
                php /var/www/html/artisan payments:consume-commands || true
                sleep 3
            done
        ) &
    fi
fi

exec "$@"
