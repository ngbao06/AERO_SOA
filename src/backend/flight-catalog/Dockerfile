# syntax=docker/dockerfile:1.7
FROM golang:1.27.1-alpine AS builder

ARG TARGETOS
ARG TARGETARCH

WORKDIR /src

COPY go.mod go.sum ./
RUN --mount=type=cache,id=aero-flight-go-mod-v2,target=/go/pkg/mod \
    find /go/pkg/mod/cache -type f -empty -delete 2>/dev/null || true \
    && go mod download

COPY . .
RUN --mount=type=cache,id=aero-flight-go-mod-v2,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    go test ./...
RUN --mount=type=cache,id=aero-flight-go-mod-v2,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=${TARGETOS:-linux} GOARCH=${TARGETARCH} \
    go build -trimpath -ldflags="-s -w" -o /out/flight-catalog ./cmd/server

FROM alpine:3.22 AS runtime

RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S -g 10001 app \
    && adduser -S -D -H -u 10001 -G app app

WORKDIR /app
COPY --from=builder --chown=10001:10001 /out/flight-catalog ./flight-catalog

ENV FLIGHT_PORT=8081
EXPOSE 8081 50051

USER 10001:10001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8081/readyz >/dev/null || exit 1

ENTRYPOINT ["/app/flight-catalog"]
