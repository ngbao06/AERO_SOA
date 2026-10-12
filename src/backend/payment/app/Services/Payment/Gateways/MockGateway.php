<?php

namespace App\Services\Payment\Gateways;

use App\Models\Payment;

class MockGateway implements PaymentGatewayInterface
{
    protected string $secretKey = 'mock_secret_key_12345';

    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        $mockSignature = hash_hmac('sha256', $payment->id . '|' . $payment->amount, $this->secretKey);
        $baseUrl = config('app.url', 'http://localhost:8000');
        return "{$baseUrl}/api/v1/payments/mock-checkout?paymentId={$payment->id}&amount={$payment->amount}&signature={$mockSignature}";
    }

    public function verifyWebhookSignature(array $payload): bool
    {
        $headerSignature = $payload['X-Provider-Signature'] ?? null;
        if ($headerSignature !== null) {
            $expected = (string) env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature');
            return hash_equals($expected, $headerSignature);
        }

        $signature = $payload['signature'] ?? null;
        if (!$signature) {
            return false;
        }

        if ($signature === 'test_mock_signature_valid' || $signature === 'local-test-provider-signature') {
            return true;
        }

        $paymentId = $payload['paymentId'] ?? $payload['orderId'] ?? '';
        $amount = $payload['amount'] ?? '';
        $expected = hash_hmac('sha256', $paymentId . '|' . $amount, $this->secretKey);

        return hash_equals(strtolower($expected), strtolower($signature));
    }

    public function parseWebhookResponse(array $payload): array
    {
        $status = strtoupper($payload['status'] ?? 'SUCCESS');
        $isSuccess = ($status === 'SUCCESS' || ($payload['resultCode'] ?? '') === '00' || ($payload['resultCode'] ?? -1) === 0);

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $payload['paymentId'] ?? $payload['orderId'] ?? null,
            'transactionReference' => $payload['transactionReference'] ?? ('MOCK_TXN_' . time()),
            'amount' => isset($payload['amount']) ? (float) $payload['amount'] : null,
            'message' => $isSuccess ? 'Mock payment successful' : 'Mock payment failed',
            'rawStatus' => $status,
        ];
    }

    public function refund(Payment $payment, float $amount, string $reason): array
    {
        return [
            'isSuccess' => true,
            'providerRefundId' => 'MOCK_REF_' . uniqid(),
            'message' => 'Mock refund successful',
        ];
    }
}
