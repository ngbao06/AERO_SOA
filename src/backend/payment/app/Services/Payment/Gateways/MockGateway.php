<?php

namespace App\Services\Payment\Gateways;

use App\Models\Payment;

class MockGateway implements PaymentGatewayInterface
{
    protected string $secretKey;

    public function __construct()
    {
        if (app()->environment('production')) {
            throw new \RuntimeException('MockGateway cannot be initialized in production environment');
        }

        $this->secretKey = (string) config('payment.mock.secret_key', '');
        if (empty($this->secretKey)) {
            $this->secretKey = (string) env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature');
        }
    }

    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        $mockSignature = hash_hmac('sha256', $payment->id . '|' . $payment->amount, $this->secretKey);
        $baseUrl = config('app.url', 'http://localhost:8000');
        return "{$baseUrl}/api/v1/payments/mock-checkout?paymentId={$payment->id}&amount={$payment->amount}&signature={$mockSignature}";
    }

    public function verifyWebhookSignature(array $payload): bool
    {
        $sig = $payload['X-Provider-Signature']
            ?? $payload['signature']
            ?? request()->header('X-Provider-Signature')
            ?? null;

        if (!$sig) {
            return false;
        }

        $expectedLocal = (string) env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature');
        if (hash_equals($expectedLocal, (string) $sig) || $sig === 'test_mock_signature_valid') {
            return true;
        }

        $paymentId = $payload['paymentId'] ?? $payload['orderId'] ?? '';
        $amount = $payload['amount'] ?? '';
        $expected = hash_hmac('sha256', $paymentId . '|' . $amount, $this->secretKey);

        return hash_equals(strtolower($expected), strtolower((string) $sig));
    }

    public function parseWebhookResponse(array $payload): array
    {
        $status = strtoupper($payload['status'] ?? 'SUCCESS');
        $isSuccess = ($status === 'SUCCESS' || ($payload['resultCode'] ?? '') === '00' || ($payload['resultCode'] ?? -1) === 0);

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $payload['paymentId'] ?? $payload['orderId'] ?? null,
            'transactionReference' => $payload['providerTransactionId'] ?? $payload['transactionReference'] ?? ('MOCK_TXN_' . time()),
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

    public function queryTransaction(Payment $payment): array
    {
        $isCompleted = in_array($payment->status->value, ['COMPLETED', 'REFUNDED'], true);

        return [
            'found' => true,
            'status' => $isCompleted ? 'COMPLETED' : $payment->status->value,
            'isSuccess' => $isCompleted,
            'providerTransactionId' => $payment->provider_transaction_id ?? ($isCompleted ? 'MOCK_TXN_' . $payment->id : null),
            'amount' => (float) $payment->amount,
            'message' => 'Mock query transaction result',
            'rawResponse' => ['status' => $isCompleted ? 'COMPLETED' : $payment->status->value],
        ];
    }
}
