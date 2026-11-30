<?php

namespace Tests\Unit;

use Tests\TestCase;
use App\Exceptions\BusinessRuleViolationException;
use App\Models\Payment;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Services\Payment\Gateways\MoMoGateway;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class MoMoGatewayTest extends TestCase
{
    public function test_momo_url_generation_returns_pay_url(): void
    {
        $gateway = new MoMoGateway();
        $payment = new Payment([
            'booking_id' => (string) Str::uuid(),
            'amount' => 1200000.00,
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);
        $payment->id = (string) Str::uuid();

        $url = $gateway->generatePaymentUrl($payment);

        $this->assertStringStartsWith('https://test-payment.momo.vn/v2/gateway/pay', $url);
    }

    public function test_momo_signature_verification_success(): void
    {
        $gateway = new MoMoGateway();
        $secret = (string) config('payment.momo.secret_key');

        $payload = [
            'partnerCode' => (string) config('payment.momo.partner_code'),
            'orderId' => (string) Str::uuid(),
            'requestId' => (string) Str::uuid(),
            'amount' => '1200000',
            'orderInfo' => 'Payment for booking',
            'orderType' => 'momo_wallet',
            'transId' => '230000999',
            'resultCode' => '0',
            'message' => 'Successful.',
            'payType' => 'qr',
            'responseTime' => (string) (now()->getTimestamp() * 1000),
            'extraData' => '',
            'accessKey' => (string) config('payment.momo.access_key'),
        ];

        $rawHash = "accessKey={$payload['accessKey']}&amount={$payload['amount']}&extraData={$payload['extraData']}&message={$payload['message']}&orderId={$payload['orderId']}&orderInfo={$payload['orderInfo']}&orderType={$payload['orderType']}&partnerCode={$payload['partnerCode']}&payType={$payload['payType']}&requestId={$payload['requestId']}&responseTime={$payload['responseTime']}&resultCode={$payload['resultCode']}&transId={$payload['transId']}";
        $payload['signature'] = hash_hmac('sha256', $rawHash, $secret);

        $this->assertTrue($gateway->verifyWebhookSignature($payload));

        $parsed = $gateway->parseWebhookResponse($payload);
        $this->assertTrue($parsed['isSuccess']);
        $this->assertEquals(1200000.0, $parsed['amount']);
        $this->assertEquals('230000999', $parsed['transactionReference']);
    }

    public function test_momo_signature_verification_rejects_expired_timestamp_drift(): void
    {
        $gateway = new MoMoGateway();
        $secret = (string) config('payment.momo.secret_key');

        $payload = [
            'partnerCode' => (string) config('payment.momo.partner_code'),
            'orderId' => (string) Str::uuid(),
            'requestId' => (string) Str::uuid(),
            'amount' => '1200000',
            'orderInfo' => 'Payment for booking',
            'orderType' => 'momo_wallet',
            'transId' => '230000999',
            'resultCode' => '0',
            'message' => 'Successful.',
            'payType' => 'qr',
            'responseTime' => (string) ((now()->getTimestamp() - 600) * 1000), // 600s > 300s tolerance
            'extraData' => '',
            'accessKey' => (string) config('payment.momo.access_key'),
        ];

        $rawHash = "accessKey={$payload['accessKey']}&amount={$payload['amount']}&extraData={$payload['extraData']}&message={$payload['message']}&orderId={$payload['orderId']}&orderInfo={$payload['orderInfo']}&orderType={$payload['orderType']}&partnerCode={$payload['partnerCode']}&payType={$payload['payType']}&requestId={$payload['requestId']}&responseTime={$payload['responseTime']}&resultCode={$payload['resultCode']}&transId={$payload['transId']}";
        $payload['signature'] = hash_hmac('sha256', $rawHash, $secret);

        $this->assertFalse($gateway->verifyWebhookSignature($payload));
    }

    public function test_momo_fails_fast_when_ipn_url_is_missing_or_localhost(): void
    {
        $payment = new Payment([
            'booking_id' => (string) Str::uuid(),
            'amount' => 1200000.00,
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);
        $payment->id = (string) Str::uuid();

        // Register Http::fake so MoMoGateway exits offline simulation mode and runs live validation
        Http::fake([
            'https://test-payment.momo.vn/*' => Http::response([
                'resultCode' => 0,
                'payUrl' => 'https://test-payment.momo.vn/v2/gateway/pay?t=ok',
            ], 200),
        ]);

        // 1. Empty IPN URL -> fail fast
        config(['payment.momo.ipn_url' => '', 'payment.momo.allow_local_ipn' => false]);
        try {
            (new MoMoGateway())->generatePaymentUrl($payment);
            $this->fail('Expected BusinessRuleViolationException for empty MOMO_IPN_URL');
        } catch (BusinessRuleViolationException $e) {
            $this->assertStringContainsString('MOMO_IPN_URL', $e->getMessage());
        }

        // 2. Localhost IPN URL -> fail fast
        config(['payment.momo.ipn_url' => 'http://localhost/api/v1/payments/momo-ipn', 'payment.momo.allow_local_ipn' => false]);
        try {
            (new MoMoGateway())->generatePaymentUrl($payment);
            $this->fail('Expected BusinessRuleViolationException for localhost MOMO_IPN_URL');
        } catch (BusinessRuleViolationException $e) {
            $this->assertStringContainsString('public HTTPS URL', $e->getMessage());
        }

        // 3. Valid public HTTPS IPN URL -> succeeds
        config(['payment.momo.ipn_url' => 'https://aero-demo.ngrok-free.dev/api/v1/payments/momo-ipn', 'payment.momo.allow_local_ipn' => false]);
        $payUrl = (new MoMoGateway())->generatePaymentUrl($payment);
        $this->assertSame('https://test-payment.momo.vn/v2/gateway/pay?t=ok', $payUrl);
    }

    public function test_gateways_enforce_tls_verification_and_momo_fails_closed_on_tls_error(): void
    {
        $momoSource = (string) file_get_contents(app_path('Services/Payment/Gateways/MoMoGateway.php'));
        $stripeSource = (string) file_get_contents(app_path('Services/Payment/Gateways/StripeGateway.php'));
        $this->assertStringNotContainsString('withoutVerifying', $momoSource);
        $this->assertStringNotContainsString('withoutVerifying', $stripeSource);

        $payment = new Payment([
            'booking_id' => (string) Str::uuid(),
            'amount' => 1200000.00,
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);
        $payment->id = (string) Str::uuid();

        config([
            'payment.momo.ipn_url' => 'https://aero-demo.ngrok-free.dev/api/v1/payments/momo-ipn',
            'payment.momo.allow_local_ipn' => false,
        ]);

        Http::fake([
            'https://test-payment.momo.vn/*' => function () {
                throw new \Illuminate\Http\Client\ConnectionException('cURL error 60: SSL certificate problem: self-signed certificate');
            },
        ]);

        $this->expectException(BusinessRuleViolationException::class);
        $this->expectExceptionMessage('SSL certificate problem');
        (new MoMoGateway())->generatePaymentUrl($payment);
    }
}
