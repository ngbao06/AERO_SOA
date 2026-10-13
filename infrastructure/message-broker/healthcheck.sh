#!/bin/sh
set -eu

rabbitmq-diagnostics -q check_running >/dev/null

user="${RABBITMQ_DEFAULT_USER:?RABBITMQ_DEFAULT_USER is required}"
password="${RABBITMQ_DEFAULT_PASS:?RABBITMQ_DEFAULT_PASS is required}"
ready_marker=/tmp/aero-rabbitmq-user-ready

if [ -f "$ready_marker" ] \
    && rabbitmqctl authenticate_user "$user" "$password" >/dev/null 2>&1; then
    exit 0
fi

rm -f "$ready_marker"

# Importing definitions during boot suppresses RabbitMQ's automatic default-user
# creation. Reconcile the Compose-managed user here before dependent services start.
if ! rabbitmqctl change_password "$user" "$password" >/dev/null 2>&1; then
    rabbitmqctl add_user "$user" "$password" >/dev/null
fi

rabbitmqctl set_user_tags "$user" administrator >/dev/null
rabbitmqctl set_permissions -p / "$user" '.*' '.*' '.*' >/dev/null
rabbitmqctl authenticate_user "$user" "$password" >/dev/null
touch "$ready_marker"
