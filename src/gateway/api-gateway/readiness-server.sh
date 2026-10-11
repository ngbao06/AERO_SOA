#!/bin/sh
set -eu

# BusyBox nc starts one handler per connection, so the handler evaluates the
# upstreams when /ready is requested instead of caching the startup result.
nc -lk -p 8080 -e /usr/local/bin/readiness-response.sh &
