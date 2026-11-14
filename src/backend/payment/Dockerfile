# syntax=docker/dockerfile:1.7
FROM composer:2 AS vendor

WORKDIR /app
COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/cache \
    composer install --no-dev --no-interaction --no-progress --prefer-dist \
    --optimize-autoloader --no-scripts

COPY . .
RUN composer dump-autoload --no-dev --classmap-authoritative --no-interaction

FROM php:8.2-fpm-alpine AS payment-fpm

RUN apk add --no-cache libpq oniguruma rabbitmq-c libstdc++ \
    && apk add --no-cache --virtual .build-deps \
        $PHPIZE_DEPS linux-headers oniguruma-dev postgresql-dev rabbitmq-c-dev \
    && docker-php-ext-install -j"$(getconf _NPROCESSORS_ONLN)" bcmath mbstring pdo_pgsql \
    && pecl install redis amqp \
    && docker-php-ext-enable redis amqp \
    && apk del .build-deps \
    && addgroup -S -g 10001 app \
    && adduser -S -D -H -u 10001 -G app app \
    && sed -i 's/^user = .*/user = app/; s/^group = .*/group = app/; s|^listen = .*|listen = 9000|' /usr/local/etc/php-fpm.d/www.conf

WORKDIR /var/www/html
COPY --from=vendor --chown=10001:10001 /app .
COPY docker/entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R 10001:10001 storage bootstrap/cache \
    && sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 9000
USER 10001:10001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD pidof php-fpm >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["php-fpm", "-F"]

FROM payment-fpm AS payment-worker
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD pgrep -f "payments:consume-commands" >/dev/null || exit 1
CMD ["php", "artisan", "payments:consume-commands"]

FROM nginxinc/nginx-unprivileged:1.27.5-alpine AS payment-nginx

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=vendor /app/public /var/www/html/public

EXPOSE 8083
USER 101:101
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8083/up >/dev/null || exit 1
