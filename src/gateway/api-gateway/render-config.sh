#!/bin/sh
set -eu

: "${AERO_PUBLIC_ORIGIN:=https://aerosoa.com}"
envsubst '${AERO_PUBLIC_ORIGIN}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf
