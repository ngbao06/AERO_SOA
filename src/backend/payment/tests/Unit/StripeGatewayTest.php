<?php

namespace Tests\Unit;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleViolationException;
use App\Models\Payment;
use App\Services\Payment\Gateways\StripeGateway;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class StripeGatewayTest extends TestCase
{
    public function test_stripe_checkout_url_creation_via_stripe_api(): void
    {
        config([
            'payment.stripe.secret_key' => 'sk_test_aero_123456',
            'payment.stripe.webhook_secret' => 'whsec_test_aero_123456',
            'payment.stripe.currency' => 'vnd',
            'payment.stripe.api_base' => 'https://api.stripe.com',
        ]);

        Http::fake([
            'https://api.stripe.com/v1/checkout/sessions' => Http::response([
                'id' => 'cs_test_a1b2c3',
                'url' => 'https://checkout.stripe.com/c/pay/cs_test_a1b2c3',
            ], 200),
        ]);

        $gateway = new StripeGateway();
        $payment = new Payment([
            'booking_id' => (string) Str::uuid(),
            'amount' => 1500000.00,
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);
        $payment->id = (string) Str::uuid();

        $url = $gateway->generatePaymentUrl($payment);

        $this->assertEquals('https://checkout.stripe.com/c/pay/cs_test_a1b2c3', $url);
        Http::assertSent(function ($request) use ($payment) {
            return $request->url() === 'https://api.stripe.com/v1/checkout/sessions'
                && $request['mode'] === 'payment'
                && $request['client_reference_id'] === (string) $payment->id
                && (int) $request['line_items[0][price_data][unit_amount]'] === 1500000;
        });
    }

    public function test_stripe_fails_fast_without_secret_key_when_http_faked(): void
    {
        config(['payment.stripe.secret_key' => '']);
        Http::fake();

        $gateway = new StripeGateway();
        $payment = new Payment([
            'booking_id' => (string) Str::uuid(),
            'amount' => 1200000.00,
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);
        $payment->id = (string) Str::uuid();

        $this->expectException(BusinessRuleViolationException::class);
        $gateway->generatePaymentUrl($payment);
    }

    public function test_stripe_webhook_signature_verification_and_parsing(): void
    {
        $secret = 'whsec_aero_stripe_signing_secret';
        config([
            'payment.stripe.webhook_secret' => $secret,
            'payment.stripe.currency' => 'vnd',
        ]);

        $paymentId = (string) Str::uuid();
        $event = [
            'id' => 'evt_test_1',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_999',
                    'client_reference_id' => $paymentId,
                    'payment_intent' => 'pi_test_999',
                    'payment_status' => 'paid',
                    'currency' => 'vnd',
                    'amount_total' => 1500000,
                    'metadata' => [
                        'payment_id' => $paymentId,
                    ],
                ],
            ],
        ];
        $rawBody = json_encode($event, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);

        $payload = array_merge($event, [
            '_rawBody' => $rawBody,
            '_stripeSignature' => "t={$ts},v1={$sig}",
        ]);

        $gateway = new StripeGateway();
        $this->assertTrue($gateway->verifyWebhookSignature($payload));

        $parsed = $gateway->parseWebhookResponse($payload);
        $this->assertTrue($parsed['isSuccess']);
        $this->assertEquals($paymentId, $parsed['paymentId']);
        $this->assertEquals('pi_test_999', $parsed['transactionReference']);
        $this->assertEquals(1500000.0, $parsed['amount']);
    }

    public function test_stripe_webhook_rejects_expired_timestamp_drift(): void
    {
        $secret = 'whsec_aero_stripe_signing_secret';
        config([
            'payment.stripe.webhook_secret' => $secret,
            'payment.webhook_tolerance_seconds' => 300,
        ]);

        $rawBody = '{"id":"evt_stale","type":"checkout.session.completed"}';
        $staleTs = time() - 600;
        $sig = hash_hmac('sha256', "{$staleTs}.{$rawBody}", $secret);

        $gateway = new StripeGateway();
        $this->assertFalse($gateway->verifyWebhookSignature([
            '_rawBody' => $rawBody,
            '_stripeSignature' => "t={$staleTs},v1={$sig}",
        ]));
    }
}
