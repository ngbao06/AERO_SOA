#!/bin/sh
set -eu

key_dir="${JWT_KEY_DIR:-/run/aero-jwt}"
private_key="$key_dir/private.pem"
public_key="$key_dir/public.pem"

mkdir -p "$key_dir"
if [ ! -s "$private_key" ] || [ ! -s "$public_key" ]; then
  umask 077
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$private_key"
  openssl pkey -in "$private_key" -pubout -out "$public_key"
fi

chown -R node:node "$key_dir"
export JWT_PRIVATE_KEY="$(cat "$private_key")"
export JWT_PUBLIC_KEY="$(cat "$public_key")"

exec su-exec node "$@"
