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
# Stage 2: Base PHP-FPM Runtime (Payment Service + OPcache)
# ==============================================================================
FROM php:8.2-fpm-alpine AS payment-fpm

RUN apk add --no-cache \
        curl \
        libpq \
        oniguruma \
        procps \
    && apk add --no-cache --virtual .build-deps \
        $PHPIZE_DEPS \
        linux-headers \
        libpq-dev \
        oniguruma-dev \
    && docker-php-ext-install -j$(nproc) \
        bcmath \
        mbstring \
        pdo_pgsql \
        opcache \
        pcntl \
        sockets \
    && pecl install redis \
    && docker-php-ext-enable redis opcache \
    && apk del .build-deps \
    && rm -rf /tmp/pear /var/cache/apk/*

WORKDIR /var/www/payment

# Copy application source and vendor packages
COPY --chown=www-data:www-data . .
COPY --from=vendor --chown=www-data:www-data /app/vendor ./vendor

# Copy PHP OPcache & security configuration
COPY docker/opcache.ini /usr/local/etc/php/conf.d/99-opcache-security.ini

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
# Stage 3: Background RabbitMQ Saga Worker (Entrypoint-Supervised Daemon)
# ==============================================================================
FROM payment-fpm AS payment-worker

USER www-data

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD pgrep -f "payments:consume-commands" >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["php", "artisan", "payments:consume-commands"]

# ==============================================================================
# Stage 4: Nginx Web Server for Payment Service
# ==============================================================================
FROM nginx:1.25-alpine AS payment-nginx

RUN rm -f /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf /etc/nginx/conf.d/payment.conf
COPY --from=payment-fpm /var/www/payment/public /var/www/payment/public

EXPOSE 8083

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8083/api/v1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
