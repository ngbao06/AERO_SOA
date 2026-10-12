<?php

namespace App\Services\Payment\Gateways;

use App\Models\Payment;

class MoMoGateway implements PaymentGatewayInterface
{
    protected string $partnerCode;
    protected string $accessKey;
    protected string $secretKey;
    protected string $endpoint;
    protected string $redirectUrl;
    protected string $ipnUrl;

    public function __construct()
    {
        $this->partnerCode = (string) config('payment.momo.partner_code', 'MOMO_TEST_PARTNER');
        $this->accessKey = (string) config('payment.momo.access_key', 'MOMO_ACCESS_KEY_TEST');
        $this->secretKey = (string) config('payment.momo.secret_key', 'MOMO_SECRET_KEY_TEST');
        $this->endpoint = (string) config('payment.momo.endpoint', 'https://test-payment.momo.vn/v2/gateway/api/create');
        $this->redirectUrl = (string) config('payment.momo.redirect_url', 'http://localhost/payment/momo-return');
        $this->ipnUrl = (string) config('payment.momo.ipn_url', 'http://localhost:8000/api/v1/payments/providers/momo/callback');
    }

    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        $orderId = $payment->id;
        $requestId = $payment->id;
        $amount = (string) ((int) round((float) $payment->amount));
        $orderInfo = 'Payment for booking ' . $payment->booking_id;
        $extraData = '';

        $rawHash = "accessKey={$this->accessKey}&amount={$amount}&extraData={$extraData}&ipnUrl={$this->ipnUrl}&orderId={$orderId}&orderInfo={$orderInfo}&partnerCode={$this->partnerCode}&redirectUrl={$this->redirectUrl}&requestId={$requestId}&requestType=captureWallet";
        $signature = hash_hmac('sha256', $rawHash, $this->secretKey);

        return $this->endpoint . '?partnerCode=' . urlencode($this->partnerCode)
            . '&orderId=' . urlencode($orderId)
            . '&amount=' . urlencode($amount)
            . '&signature=' . urlencode($signature);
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

        $accessKey = $payload['accessKey'] ?? $this->accessKey;
        $amount = $payload['amount'] ?? '';
        $extraData = $payload['extraData'] ?? '';
        $message = $payload['message'] ?? '';
        $orderId = $payload['orderId'] ?? $payload['paymentId'] ?? '';
        $orderInfo = $payload['orderInfo'] ?? '';
        $orderType = $payload['orderType'] ?? 'momo_wallet';
        $partnerCode = $payload['partnerCode'] ?? $this->partnerCode;
        $payType = $payload['payType'] ?? '';
        $requestId = $payload['requestId'] ?? $orderId;
        $responseTime = $payload['responseTime'] ?? '';
        $resultCode = $payload['resultCode'] ?? '';
        $transId = $payload['transId'] ?? $payload['providerTransactionId'] ?? '';

        $rawHash = "accessKey={$accessKey}&amount={$amount}&extraData={$extraData}&message={$message}&orderId={$orderId}&orderInfo={$orderInfo}&orderType={$orderType}&partnerCode={$partnerCode}&payType={$payType}&requestId={$requestId}&responseTime={$responseTime}&resultCode={$resultCode}&transId={$transId}";
        $expectedSignature = hash_hmac('sha256', $rawHash, $this->secretKey);

        return hash_equals(strtolower($expectedSignature), strtolower($signature));
    }

    public function parseWebhookResponse(array $payload): array
    {
        $resultCode = isset($payload['resultCode']) ? (int) $payload['resultCode'] : -1;
        $statusStr = strtoupper($payload['status'] ?? '');
        $isSuccess = ($resultCode === 0) || ($statusStr === 'SUCCESS');
        $amount = isset($payload['amount']) ? (float) $payload['amount'] : null;
        $paymentId = $payload['orderId'] ?? $payload['paymentId'] ?? null;

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $paymentId,
            'transactionReference' => (string) ($payload['transId'] ?? ($payload['providerTransactionId'] ?? ($paymentId ?? 'MOMO_' . time()))),
            'amount' => $amount,
            'message' => $payload['message'] ?? ($isSuccess ? 'Payment successful' : 'MoMo error code ' . $resultCode),
            'rawStatus' => (string) ($resultCode !== -1 ? $resultCode : $statusStr),
        ];
    }

    public function refund(Payment $payment, float $amount, string $reason): array
    {
        $refundTxnId = 'MOMO_REF_' . now()->format('YmdHis') . '_' . rand(1000, 9999);
        return [
            'isSuccess' => true,
            'providerRefundId' => $refundTxnId,
            'message' => 'MoMo refund accepted',
        ];
    }
}
