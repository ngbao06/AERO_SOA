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
        $signature = $payload['signature'] ?? null;
        if (!$signature) {
            return false;
        }

        $accessKey = $payload['accessKey'] ?? $this->accessKey;
        $amount = $payload['amount'] ?? '';
        $extraData = $payload['extraData'] ?? '';
        $message = $payload['message'] ?? '';
        $orderId = $payload['orderId'] ?? '';
        $orderInfo = $payload['orderInfo'] ?? '';
        $orderType = $payload['orderType'] ?? 'momo_wallet';
        $partnerCode = $payload['partnerCode'] ?? $this->partnerCode;
        $payType = $payload['payType'] ?? '';
        $requestId = $payload['requestId'] ?? '';
        $responseTime = $payload['responseTime'] ?? '';
        $resultCode = $payload['resultCode'] ?? '';
        $transId = $payload['transId'] ?? '';

        $rawHash = "accessKey={$accessKey}&amount={$amount}&extraData={$extraData}&message={$message}&orderId={$orderId}&orderInfo={$orderInfo}&orderType={$orderType}&partnerCode={$partnerCode}&payType={$payType}&requestId={$requestId}&responseTime={$responseTime}&resultCode={$resultCode}&transId={$transId}";
        $expectedSignature = hash_hmac('sha256', $rawHash, $this->secretKey);

        return hash_equals(strtolower($expectedSignature), strtolower($signature));
    }

    public function parseWebhookResponse(array $payload): array
    {
        $resultCode = (int) ($payload['resultCode'] ?? -1);
        $isSuccess = ($resultCode === 0);
        $amount = isset($payload['amount']) ? (float) $payload['amount'] : null;

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $payload['orderId'] ?? null,
            'transactionReference' => (string) ($payload['transId'] ?? ($payload['orderId'] ?? 'MOMO_' . time())),
            'amount' => $amount,
            'message' => $payload['message'] ?? ($isSuccess ? 'Payment successful' : 'MoMo error code ' . $resultCode),
            'rawStatus' => (string) $resultCode,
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
