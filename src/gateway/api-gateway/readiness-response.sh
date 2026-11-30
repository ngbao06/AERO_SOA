#!/bin/sh
set -eu

check_upstreams() {
    for endpoint in \
        web-client:80 \
        flight-catalog-service:8081 \
        booking-seat-service:8082 \
        payment-service:8083 \
        loyalty-voucher-service:8084 \
        identity-notification-service:8085 \
        analytics-reporting-service:8086
    do
        host="${endpoint%:*}"
        port="${endpoint#*:}"
        if ! nc -z -w 1 "$host" "$port" >/dev/null 2>&1; then
            return 1
        fi
    done
}

check_message_broker() {
    nc -z -w 1 message-broker 5672 >/dev/null 2>&1
}

request_id="$(cat /proc/sys/kernel/random/uuid)"
timestamp="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"

upstreams_status='UP'
broker_status='UP'

if ! check_upstreams; then
    upstreams_status='DOWN'
fi

if ! check_message_broker; then
    broker_status='DOWN'
fi

if [ "$upstreams_status" = "UP" ] && [ "$broker_status" = "UP" ]; then
    status='200 OK'
    body="{\"success\":true,\"message\":\"Gateway is ready\",\"data\":{\"status\":\"READY\",\"checks\":{\"routing\":\"UP\",\"upstreams\":\"${upstreams_status}\",\"messageBroker\":\"${broker_status}\"}},\"error\":null,\"timestamp\":\"${timestamp}\",\"requestId\":\"${request_id}\"}"
else
    status='503 Service Unavailable'
    body="{\"success\":false,\"message\":\"Gateway is not ready\",\"data\":{\"status\":\"NOT_READY\",\"checks\":{\"routing\":\"UP\",\"upstreams\":\"${upstreams_status}\",\"messageBroker\":\"${broker_status}\"}},\"error\":{\"code\":\"SERVICE_UNAVAILABLE\",\"details\":[]},\"timestamp\":\"${timestamp}\",\"requestId\":\"${request_id}\"}"
fi

length="$(printf '%s' "$body" | wc -c | tr -d ' ')"
printf 'HTTP/1.1 %s\r\n' "$status"
printf 'Content-Type: application/json\r\n'
printf 'Content-Length: %s\r\n' "$length"
printf 'X-Request-Id: %s\r\n' "$request_id"
printf 'Connection: close\r\n\r\n'
printf '%s' "$body"
