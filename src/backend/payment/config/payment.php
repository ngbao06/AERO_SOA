<?php

$publicUrl = rtrim((string) env('PAYMENT_PUBLIC_URL', env('APP_PUBLIC_URL', env('GATEWAY_URL', 'http://localhost'))), '/');

return [
    'public_url' => $publicUrl,
    'ttl_seconds' => (int) env('PAYMENT_TTL_SECONDS', 300), // 5 minutes TTL for payment
    'idempotency_ttl_seconds' => (int) env('IDEMPOTENCY_TTL_SECONDS', 86400), // 24 hours
    'webhook_tolerance_seconds' => (int) env('PAYMENT_WEBHOOK_TOLERANCE_SECONDS', 300), // 5 minutes replay protection window

    'momo' => [
        'partner_code' => env('MOMO_PARTNER_CODE', ''),
        'access_key' => env('MOMO_ACCESS_KEY', ''),
        'secret_key' => env('MOMO_SECRET_KEY', ''),
        'endpoint' => env('MOMO_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/create'),
        'refund_endpoint' => env('MOMO_REFUND_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/refund'),
        'query_endpoint' => env('MOMO_QUERY_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/query'),
        'redirect_url' => env('MOMO_REDIRECT_URL', "{$publicUrl}/booking/result"),
        'ipn_url' => env('MOMO_IPN_URL', ''),
        'allow_local_ipn' => filter_var(env('MOMO_ALLOW_LOCAL_IPN', false), FILTER_VALIDATE_BOOLEAN),
    ],

    'stripe' => [
        'secret_key' => env('STRIPE_SECRET_KEY', ''),
        'publishable_key' => env('STRIPE_PUBLISHABLE_KEY', ''),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET', ''),
        'currency' => strtolower((string) env('STRIPE_CURRENCY', 'vnd')),
        'api_base' => env('STRIPE_API_BASE', 'https://api.stripe.com'),
        'success_url' => env('STRIPE_SUCCESS_URL', "{$publicUrl}/booking/result?status=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}"),
        'cancel_url' => env('STRIPE_CANCEL_URL', "{$publicUrl}/booking/result?status=failed&provider=stripe"),
    ],

    'mock' => [
        'secret_key' => env('MOCK_GATEWAY_SECRET', ''),
        'provider_signature' => env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature'),
    ],

    'rabbitmq' => [
        'host' => env('RABBITMQ_HOST', '127.0.0.1'),
        'port' => (int) env('RABBITMQ_PORT', 5672),
        'user' => env('RABBITMQ_USER', env('RABBITMQ_DEFAULT_USER', 'aero_admin')),
        'password' => env('RABBITMQ_PASSWORD', env('RABBITMQ_DEFAULT_PASS', '')),
        'vhost' => env('RABBITMQ_VHOST', '/'),
        'exchange' => env('RABBITMQ_EXCHANGE', 'aero.saga.events'),
        'events_exchange' => env('RABBITMQ_EVENTS_EXCHANGE', env('RABBITMQ_EXCHANGE', 'aero.saga.events')),
        'saga_events_exchange' => env('RABBITMQ_SAGA_EVENTS_EXCHANGE', 'aero.saga.events'),
        'commands_exchange' => env('RABBITMQ_COMMANDS_EXCHANGE', 'aero.saga.commands'),
        'saga_commands_exchange' => env('RABBITMQ_SAGA_COMMANDS_EXCHANGE', 'aero.saga.commands'),
        'commands_queue' => env('RABBITMQ_COMMANDS_QUEUE', 'payment.commands.queue'),
        'commands_routing_key' => env('RABBITMQ_COMMANDS_ROUTING_KEY', 'payment.command.*'),
        'dlx_exchange' => env('RABBITMQ_DLX_EXCHANGE', 'aero.dlx'),
        'dlq_routing_key' => env('RABBITMQ_DLQ_ROUTING_KEY', 'dead-letter.payment'),
    ],
];
