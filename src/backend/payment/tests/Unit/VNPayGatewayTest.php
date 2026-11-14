<?php

namespace Tests\Unit;

use Tests\TestCase;
use App\Models\Payment;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Services\Payment\Gateways\VNPayGateway;
use Illuminate\Support\Str;

class VNPayGatewayTest extends TestCase
{
    public function test_vnpay_url_generation_contains_hmac_sha512_hash(): void
    {
        $gateway = new VNPayGateway();
        $payment = new Payment([
            'booking_id' => (string) Str::uuid(),
            'amount' => 1200000.00,
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);
        $payment->id = (string) Str::uuid();

        $url = $gateway->generatePaymentUrl($payment);

        $this->assertStringContainsString('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html', $url);
        $this->assertStringContainsString('vnp_SecureHash=', $url);
        $this->assertStringContainsString('vnp_Amount=120000000', $url); // 1200000 * 100
        $this->assertStringContainsString('vnp_Command=pay', $url);
    }

    public function test_vnpay_signature_verification_success(): void
    {
        $gateway = new VNPayGateway();
        $secret = config('payment.vnpay.hash_secret', 'SECRETKEYFORVNPAYHMACSHA512SECRET');

        $params = [
            'vnp_Amount' => '120000000',
            'vnp_BankCode' => 'NCB',
            'vnp_Command' => 'pay',
            'vnp_OrderInfo' => 'Payment for booking test',
            'vnp_PayDate' => now()->format('YmdHis'),
            'vnp_ResponseCode' => '00',
            'vnp_TmnCode' => 'TESTTMN1',
            'vnp_TransactionNo' => '14000123',
            'vnp_TransactionStatus' => '00',
            'vnp_TxnRef' => (string) Str::uuid(),
        ];

        ksort($params);
        $hashData = '';
        $i = 0;
        foreach ($params as $k => $v) {
            if ($i == 1) {
                $hashData .= '&' . urlencode($k) . '=' . urlencode($v);
            } else {
                $hashData .= urlencode($k) . '=' . urlencode($v);
                $i = 1;
            }
        }
        $params['vnp_SecureHash'] = hash_hmac('sha512', $hashData, $secret);

        $isValid = $gateway->verifyWebhookSignature($params);
        $this->assertTrue($isValid);

        $parsed = $gateway->parseWebhookResponse($params);
        $this->assertTrue($parsed['isSuccess']);
        $this->assertEquals(1200000.0, $parsed['amount']);
    }

    public function test_vnpay_signature_verification_rejects_expired_pay_date_drift(): void
    {
        $gateway = new VNPayGateway();
        $secret = config('payment.vnpay.hash_secret', 'SECRETKEYFORVNPAYHMACSHA512SECRET');

        $params = [
            'vnp_Amount' => '120000000',
            'vnp_BankCode' => 'NCB',
            'vnp_Command' => 'pay',
            'vnp_OrderInfo' => 'Payment for booking test',
            'vnp_PayDate' => now()->subMinutes(10)->format('YmdHis'), // 600s > 300s tolerance
            'vnp_ResponseCode' => '00',
            'vnp_TmnCode' => 'TESTTMN1',
            'vnp_TransactionNo' => '14000123',
            'vnp_TransactionStatus' => '00',
            'vnp_TxnRef' => (string) Str::uuid(),
        ];

        ksort($params);
        $hashData = '';
        $i = 0;
        foreach ($params as $k => $v) {
            if ($i == 1) {
                $hashData .= '&' . urlencode($k) . '=' . urlencode($v);
            } else {
                $hashData .= urlencode($k) . '=' . urlencode($v);
                $i = 1;
            }
        }
        $params['vnp_SecureHash'] = hash_hmac('sha512', $hashData, $secret);

        $this->assertFalse($gateway->verifyWebhookSignature($params));
    }
}
