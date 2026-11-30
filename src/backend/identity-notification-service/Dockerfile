# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS dependencies

WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund

FROM node:22-alpine AS runtime

RUN apk add --no-cache openssl su-exec font-dejavu

ENV NODE_ENV=production \
    IDENTITY_PORT=8085

WORKDIR /app
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json index.js ./
COPY --chown=node:node src ./src
COPY docker/entrypoint.sh /usr/local/bin/aero-identity-entrypoint
RUN chmod 755 /usr/local/bin/aero-identity-entrypoint

EXPOSE 8085
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8085/health >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/aero-identity-entrypoint"]
CMD ["node", "index.js"]
