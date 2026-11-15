# ==============================================================================
# Stage 1: Composer Dependencies
# ==============================================================================
FROM composer:2.7 AS vendor

WORKDIR /app
COPY composer.json composer.lock* ./
RUN composer install \
    --no-dev \
    --no-interaction \
    --no-plugins \
    --no-scripts \
    --prefer-dist \
    --optimize-autoloader \
    --ignore-platform-reqs

# ==============================================================================
# Stage 2: Base PHP-FPM Runtime (Payment Service + OPcache + Supervisor)
# ==============================================================================
FROM php:8.2-fpm-alpine AS payment-fpm

RUN apk add --no-cache \
    curl \
    libpq-dev \
    oniguruma-dev \
    linux-headers \
    supervisor \
    $PHPIZE_DEPS \
    && docker-php-ext-install -j$(nproc) \
        bcmath \
        mbstring \
        pdo_pgsql \
        opcache \
        pcntl \
    && pecl install redis \
    && docker-php-ext-enable redis opcache \
    && apk del $PHPIZE_DEPS linux-headers \
    && rm -rf /tmp/pear /var/cache/apk/*

WORKDIR /var/www/payment

# Copy application source and vendor packages
COPY --chown=www-data:www-data . .
COPY --from=vendor --chown=www-data:www-data /app/vendor ./vendor

# Copy PHP OPcache & security configuration and Supervisor worker config
COPY docker/opcache.ini /usr/local/etc/php/conf.d/99-opcache-security.ini
COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# Prepare writable directories and pre-compile Laravel config & route caches
RUN mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && (cp -n .env.example .env || true) \
    && php artisan config:cache --no-interaction \
    && php artisan route:cache --no-interaction \
    && chown -R www-data:www-data storage bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache

COPY docker/entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 9000

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
    CMD php-fpm -t || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["php-fpm"]

# ==============================================================================
# Stage 3: Background RabbitMQ Saga Worker (Supervisor / Auto-Restart Daemon)
# ==============================================================================
FROM payment-fpm AS payment-worker

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD pgrep -f "payments:consume-commands" >/dev/null || pgrep -f "supervisord" >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/conf.d/supervisord.conf"]

# ==============================================================================
# Stage 4: Nginx Web Server for Payment Service
# ==============================================================================
FROM nginx:1.25-alpine AS payment-nginx

RUN rm -f /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf /etc/nginx/conf.d/payment.conf
COPY --from=payment-fpm /var/www/payment/public /var/www/payment/public

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/api/v1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
