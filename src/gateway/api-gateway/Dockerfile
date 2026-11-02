FROM nginx:1.27.5-alpine

COPY nginx.conf /etc/nginx/nginx.conf
COPY readiness-server.sh /docker-entrypoint.d/40-readiness-server.sh
COPY readiness-response.sh /usr/local/bin/readiness-response.sh
RUN chmod +x /docker-entrypoint.d/40-readiness-server.sh /usr/local/bin/readiness-response.sh

COPY swagger/ /usr/share/nginx/html/docs/

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1/health >/dev/null || exit 1
