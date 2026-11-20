<?php

$publicUrl = rtrim((string) env('PAYMENT_PUBLIC_URL', env('APP_PUBLIC_URL', env('GATEWAY_URL', 'http://localhost'))), '/');

return [
    'ttl_seconds' => (int) env('PAYMENT_TTL_SECONDS', 300), // 5 minutes TTL for payment
    'idempotency_ttl_seconds' => (int) env('IDEMPOTENCY_TTL_SECONDS', 86400), // 24 hours
    'webhook_tolerance_seconds' => (int) env('PAYMENT_WEBHOOK_TOLERANCE_SECONDS', 300), // 5 minutes replay protection window

    'vnpay' => [
        'tmn_code' => env('VNPAY_TMN_CODE', ''),
        'hash_secret' => env('VNPAY_HASH_SECRET', ''),
        'url' => env('VNPAY_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'),
        'refund_url' => env('VNPAY_REFUND_URL', 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction'),
        'return_url' => env('VNPAY_RETURN_URL', "{$publicUrl}/api/v1/payments/providers/vnpay/callback"),
    ],

    'momo' => [
        'partner_code' => env('MOMO_PARTNER_CODE', ''),
        'access_key' => env('MOMO_ACCESS_KEY', ''),
        'secret_key' => env('MOMO_SECRET_KEY', ''),
        'endpoint' => env('MOMO_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/create'),
        'refund_endpoint' => env('MOMO_REFUND_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/refund'),
        'query_endpoint' => env('MOMO_QUERY_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/query'),
        'redirect_url' => env('MOMO_REDIRECT_URL', "{$publicUrl}/api/v1/payments/providers/momo/callback"),
        'ipn_url' => env('MOMO_IPN_URL', ''),
        'allow_local_ipn' => filter_var(env('MOMO_ALLOW_LOCAL_IPN', false), FILTER_VALIDATE_BOOLEAN),
    ],

    'bank_transfer' => [
        'bank_code' => env('BANK_TRANSFER_CODE', 'MB'),
        'account_number' => env('BANK_TRANSFER_ACCOUNT_NO', ''),
        'account_name' => env('BANK_TRANSFER_ACCOUNT_NAME', 'AERO SOA AIRLINE'),
        'webhook_secret' => env('BANK_TRANSFER_WEBHOOK_SECRET', ''),
    ],

    'mock' => [
        'secret_key' => env('MOCK_GATEWAY_SECRET', ''),
        'provider_signature' => env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature'),
    ],

    'jwt' => [
        'secret' => env('JWT_SECRET', ''),
        'public_key' => env('JWT_PUBLIC_KEY', ''),
        'issuer' => env('JWT_ISSUER', 'aero-identity-service'),
        'audience' => env('JWT_AUDIENCE', 'aero-soa'),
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
