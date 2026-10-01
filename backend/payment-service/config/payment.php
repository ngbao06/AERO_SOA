<?php

return [
    'ttl_seconds' => env('PAYMENT_TTL_SECONDS', 300), // 5 minutes TTL for payment
    'idempotency_ttl_seconds' => env('IDEMPOTENCY_TTL_SECONDS', 86400), // 24 hours

    'vnpay' => [
        'tmn_code' => env('VNPAY_TMN_CODE', 'TESTTMN1'),
        'hash_secret' => env('VNPAY_HASH_SECRET', 'SECRETKEYFORVNPAYHMACSHA512SECRET'),
        'url' => env('VNPAY_URL', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'),
        'return_url' => env('VNPAY_RETURN_URL', 'http://localhost/payment/vnpay-return'),
    ],

    'momo' => [
        'partner_code' => env('MOMO_PARTNER_CODE', 'MOMO_TEST_PARTNER'),
        'access_key' => env('MOMO_ACCESS_KEY', 'MOMO_ACCESS_KEY_TEST'),
        'secret_key' => env('MOMO_SECRET_KEY', 'MOMO_SECRET_KEY_TEST'),
        'endpoint' => env('MOMO_ENDPOINT', 'https://test-payment.momo.vn/v2/gateway/api/create'),
        'redirect_url' => env('MOMO_REDIRECT_URL', 'http://localhost/payment/momo-return'),
        'ipn_url' => env('MOMO_IPN_URL', 'http://localhost:8000/api/v1/payments/providers/momo/callback'),
    ],
];
