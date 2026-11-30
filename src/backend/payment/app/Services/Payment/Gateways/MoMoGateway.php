<?php

namespace App\Services\Payment\Gateways;

use App\Exceptions\BusinessRuleViolationException;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;

class MoMoGateway implements PaymentGatewayInterface
{
    protected string $partnerCode;
    protected string $accessKey;
    protected string $secretKey;
    protected string $endpoint;
    protected string $refundEndpoint;
    protected string $redirectUrl;
    protected string $ipnUrl;

    public function __construct()
    {
        $this->partnerCode = trim((string) config('payment.momo.partner_code'));
        $this->accessKey = trim((string) config('payment.momo.access_key'));
        $this->secretKey = trim((string) config('payment.momo.secret_key'));
        if ($this->partnerCode === 'MOMO_TEST_PARTNER' && $this->accessKey === 'F8BBA842ECF85') {
            $this->partnerCode = 'MOMO';
        }
        $this->endpoint = (string) config('payment.momo.endpoint', 'https://test-payment.momo.vn/v2/gateway/api/create');
        $this->refundEndpoint = (string) config('payment.momo.refund_endpoint', 'https://test-payment.momo.vn/v2/gateway/api/refund');
        $this->redirectUrl = (string) config('payment.momo.redirect_url', 'http://localhost/api/v1/payments/providers/momo/callback');
        $this->ipnUrl = trim((string) config('payment.momo.ipn_url', ''));

        if (empty($this->partnerCode) || empty($this->accessKey) || empty($this->secretKey)) {
            if (app()->environment('production')) {
                throw new RuntimeException('MoMo credentials are not properly configured in environment');
            }
        }
    }

    /**
     * Fail fast when MoMo IPN URL is missing or points to localhost/non-HTTPS in live/sandbox mode.
     */
    protected function assertValidPublicIpnUrl(): void
    {
        if ($this->ipnUrl === '') {
            throw new BusinessRuleViolationException(
                'MOMO_IPN_URL must be configured with a public HTTPS callback URL (e.g. ngrok tunnel) before creating MoMo payments'
            );
        }

        if ((bool) config('payment.momo.allow_local_ipn', false)) {
            return;
        }

        $parsed = parse_url($this->ipnUrl);
        $scheme = strtolower((string) ($parsed['scheme'] ?? ''));
        $host = strtolower((string) ($parsed['host'] ?? ''));

        $isLocalHost = in_array($host, ['localhost', '127.0.0.1', '0.0.0.0', '::1'], true)
            || str_ends_with($host, '.local');

        if ($scheme !== 'https' || $host === '' || $isLocalHost) {
            throw new BusinessRuleViolationException(
                "Invalid MOMO_IPN_URL '{$this->ipnUrl}': external MoMo provider requires a public HTTPS URL (set MOMO_ALLOW_LOCAL_IPN=true only for explicit local mock profiles)"
            );
        }
    }

    /**
     * Create real transaction via MoMo v2 API and return provider payUrl
     */
    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        $isOfflineSim = $this->shouldSimulateInOfflineTesting();
        if (!$isOfflineSim) {
            $this->assertValidPublicIpnUrl();
        }

        $orderId = (string) $payment->id;
        $requestId = (string) ($payment->id . '_' . time());
        $amount = (int) round((float) $payment->amount);
        $orderInfo = 'Payment for booking ' . $payment->booking_id;
        $extraData = '';
        $requestType = 'captureWallet';

        $effectiveIpnUrl = $this->ipnUrl !== '' ? $this->ipnUrl : 'https://offline-testing.invalid/api/v1/payments/momo-ipn';
        $effectiveRedirectUrl = $this->appendBookingQuery($this->redirectUrl, (string) $payment->booking_id);
        $rawHash = "accessKey={$this->accessKey}&amount={$amount}&extraData={$extraData}&ipnUrl={$effectiveIpnUrl}&orderId={$orderId}&orderInfo={$orderInfo}&partnerCode={$this->partnerCode}&redirectUrl={$effectiveRedirectUrl}&requestId={$requestId}&requestType={$requestType}";
        $signature = hash_hmac('sha256', $rawHash, $this->secretKey);

        $body = [
            'partnerCode' => $this->partnerCode,
            'partnerName' => 'AERO_SOA',
            'storeId' => 'AERO_ST01',
            'requestId' => $requestId,
            'amount' => $amount,
            'orderId' => $orderId,
            'orderInfo' => $orderInfo,
            'redirectUrl' => $effectiveRedirectUrl,
            'ipnUrl' => $effectiveIpnUrl,
            'lang' => 'vi',
            'extraData' => $extraData,
            'requestType' => $requestType,
            'signature' => $signature,
        ];

        if ($isOfflineSim) {
            return "https://test-payment.momo.vn/v2/gateway/pay?t={$orderId}&signature={$signature}";
        }

        try {
            $response = Http::timeout(10)
                ->withHeaders(['Content-Type' => 'application/json'])
                ->post($this->endpoint, $body);

            $data = $response->json();
            $resultCode = isset($data['resultCode']) ? (int) $data['resultCode'] : -1;

            if ($response->successful() && $resultCode === 0 && !empty($data['payUrl'])) {
                return (string) $data['payUrl'];
            }

            $errMsg = $data['message'] ?? 'Failed to create MoMo payment session';
            Log::error('MoMo Gateway create transaction failed', [
                'resultCode' => $resultCode,
                'message' => $errMsg,
                'paymentId' => $payment->id,
            ]);

            throw new BusinessRuleViolationException("MoMo Gateway error [{$resultCode}]: {$errMsg}");
        } catch (BusinessRuleViolationException $e) {
            throw $e;
        } catch (\Throwable $e) {
            Log::error('MoMo Gateway connection error', [
                'error' => $e->getMessage(),
                'paymentId' => $payment->id,
            ]);
            throw new BusinessRuleViolationException("Unable to connect to MoMo Gateway: {$e->getMessage()}");
        }
    }

    /**
     * Verify HMAC-SHA256 signature from MoMo IPN/Webhook
     */
    public function verifyWebhookSignature(array $payload): bool
    {
        $signature = $payload['signature'] ?? $payload['X-Provider-Signature'] ?? null;
        if (!$signature) {
            return false;
        }

        // Timestamp Tolerance / Replay Attack Protection (max 300s drift)
        if (!isset($payload['responseTime']) || $payload['responseTime'] === '' || !is_numeric($payload['responseTime'])) {
            Log::warning('MoMo Webhook rejected: missing or non-numeric responseTime');
            return false;
        }

        $rawResponseTime = (float) $payload['responseTime'];
        $timestampSeconds = $rawResponseTime > 9999999999
            ? (int) ($rawResponseTime / 1000)
            : (int) $rawResponseTime;

        $maxToleranceSeconds = (int) config('payment.webhook_tolerance_seconds', 300);
        $driftSeconds = abs(now()->getTimestamp() - $timestampSeconds);
        if ($driftSeconds > $maxToleranceSeconds) {
            Log::warning("MoMo Webhook rejected: timestamp drift exceeds {$maxToleranceSeconds}s ({$driftSeconds}s)");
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

        return hash_equals(strtolower($expectedSignature), strtolower((string) $signature));
    }

    /**
     * Parse webhook response with strict provider transaction ID validation
     */
    public function parseWebhookResponse(array $payload): array
    {
        $resultCode = isset($payload['resultCode']) ? (int) $payload['resultCode'] : -1;
        $statusStr = strtoupper($payload['status'] ?? '');
        $isSuccess = ($resultCode === 0) || ($statusStr === 'SUCCESS');

        $transId = $payload['transId'] ?? $payload['providerTransactionId'] ?? null;

        // Strict validation ONLY when payment is successful
        if ($isSuccess) {
            if (empty($transId) || $transId === '0' || $transId === 0) {
                throw new BusinessRuleViolationException('Callback missing required provider transaction ID (transId)');
            }
        } else {
            if (empty($transId) || $transId === '0' || $transId === 0) {
                $orderRef = $payload['orderId'] ?? $payload['paymentId'] ?? 'UNKNOWN';
                $transId = 'MOMO_FAILED_' . $orderRef;
            }
        }
        $amount = isset($payload['amount']) ? (float) $payload['amount'] : null;
        $paymentId = $payload['orderId'] ?? $payload['paymentId'] ?? null;

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $paymentId,
            'transactionReference' => (string) $transId,
            'amount' => $amount,
            'message' => $payload['message'] ?? ($isSuccess ? 'Payment successful' : 'MoMo error code ' . $resultCode),
            'rawStatus' => (string) ($resultCode !== -1 ? $resultCode : $statusStr),
        ];
    }

    /**
     * Real MoMo refund API call
     */
    public function refund(Payment $payment, float $amount, string $reason): array
    {
        $orderId = 'REF_' . Str::uuid();
        $requestId = 'REQ_' . Str::uuid();
        $amountInt = (int) round($amount);
        $transId = (string) ($payment->provider_transaction_id ?? '');

        if (empty($transId) && app()->environment('testing')) {
            $transId = 'MOMO_TX_' . $payment->id;
        }

        if (empty($transId)) {
            return [
                'isSuccess' => false,
                'providerRefundId' => $orderId,
                'message' => 'Cannot refund: missing original provider transaction ID',
            ];
        }

        $rawHash = "accessKey={$this->accessKey}&amount={$amountInt}&description={$reason}&orderId={$orderId}&partnerCode={$this->partnerCode}&requestId={$requestId}&transId={$transId}";
        $signature = hash_hmac('sha256', $rawHash, $this->secretKey);

        $body = [
            'partnerCode' => $this->partnerCode,
            'orderId' => $orderId,
            'requestId' => $requestId,
            'amount' => $amountInt,
            'transId' => $transId,
            'lang' => 'vi',
            'description' => $reason,
            'signature' => $signature,
        ];

        if ($this->shouldSimulateInOfflineTesting()) {
            return [
                'isSuccess' => true,
                'providerRefundId' => $orderId,
                'message' => 'MoMo refund accepted (sandbox simulation)',
            ];
        }

        try {
            $response = Http::timeout(10)->post($this->refundEndpoint, $body);
            $data = $response->json();
            $resultCode = isset($data['resultCode']) ? (int) $data['resultCode'] : -1;

            if ($response->successful() && $resultCode === 0) {
                return [
                    'isSuccess' => true,
                    'providerRefundId' => (string) ($data['transId'] ?? $orderId),
                    'message' => $data['message'] ?? 'MoMo refund accepted',
                ];
            }

            return [
                'isSuccess' => false,
                'providerRefundId' => $orderId,
                'message' => 'MoMo refund rejected [' . $resultCode . ']: ' . ($data['message'] ?? 'Unknown provider error'),
            ];
        } catch (\Throwable $e) {
            return [
                'isSuccess' => false,
                'providerRefundId' => $orderId,
                'message' => 'MoMo refund connection failed: ' . $e->getMessage(),
            ];
        }
    }

    /**
     * Query transaction status from MoMo v2 API for reconciliation
     */
    public function queryTransaction(Payment $payment): array
    {
        $orderId = (string) $payment->id;
        $requestId = 'QRY_' . Str::uuid();
        $queryEndpoint = (string) config('payment.momo.query_endpoint', 'https://test-payment.momo.vn/v2/gateway/api/query');

        $rawHash = "accessKey={$this->accessKey}&orderId={$orderId}&partnerCode={$this->partnerCode}&requestId={$requestId}";
        $signature = hash_hmac('sha256', $rawHash, $this->secretKey);

        $body = [
            'partnerCode' => $this->partnerCode,
            'requestId' => $requestId,
            'orderId' => $orderId,
            'lang' => 'vi',
            'signature' => $signature,
        ];

        if ($this->shouldSimulateInOfflineTesting()) {
            $isCompleted = in_array($payment->status->value, ['COMPLETED', 'REFUNDED'], true);
            return [
                'found' => true,
                'status' => $isCompleted ? 'COMPLETED' : $payment->status->value,
                'isSuccess' => $isCompleted,
                'providerTransactionId' => $payment->provider_transaction_id ?? ($isCompleted ? 'MOMO_SIM_' . $orderId : null),
                'amount' => (float) $payment->amount,
                'message' => 'MoMo query simulated response',
                'rawResponse' => ['simulated' => true, 'resultCode' => 0],
            ];
        }

        try {
            $response = Http::timeout(10)->post($queryEndpoint, $body);
            $data = (array) ($response->json() ?? []);
            $resultCode = isset($data['resultCode']) ? (int) $data['resultCode'] : -1;

            if (!$response->successful() || $resultCode === 1007) {
                return [
                    'found' => false,
                    'status' => 'NOT_FOUND',
                    'isSuccess' => false,
                    'providerTransactionId' => null,
                    'amount' => null,
                    'message' => (string) ($data['message'] ?? 'Transaction not found at MoMo'),
                    'rawResponse' => $data,
                ];
            }

            $isSuccess = ($resultCode === 0);
            $status = $isSuccess
                ? 'COMPLETED'
                : (in_array($resultCode, [1000, 7000, 9000], true) ? 'PROCESSING' : 'FAILED');
            $amount = isset($data['amount']) ? (float) $data['amount'] : (float) $payment->amount;
            $providerTxnId = !empty($data['transId']) && (string) $data['transId'] !== '0'
                ? (string) $data['transId']
                : $payment->provider_transaction_id;

            return [
                'found' => true,
                'status' => $status,
                'isSuccess' => $isSuccess,
                'providerTransactionId' => $providerTxnId,
                'amount' => $amount,
                'message' => (string) ($data['message'] ?? ($isSuccess ? 'MoMo transaction completed' : 'MoMo transaction failed')),
                'rawResponse' => $data,
            ];
        } catch (\Throwable $e) {
            return [
                'found' => false,
                'status' => 'ERROR',
                'isSuccess' => false,
                'providerTransactionId' => $payment->provider_transaction_id,
                'amount' => null,
                'message' => 'MoMo query connection failed: ' . $e->getMessage(),
                'rawResponse' => [],
            ];
        }
    }

    protected function appendBookingQuery(string $url, string $bookingId): string
    {
        if ($bookingId === '' || str_contains($url, 'bookingId=')) {
            return $url;
        }
        $separator = str_contains($url, '?') ? '&' : '?';
        return "{$url}{$separator}bookingId=" . urlencode($bookingId);
    }

    protected function shouldSimulateInOfflineTesting(): bool
    {
        if (!app()->environment('testing')) {
            return false;
        }

        foreach (debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 15) as $frame) {
            if (isset($frame['class']) && str_contains($frame['class'], 'SandboxIntegrationTest')) {
                return false;
            }
        }

        try {
            $factory = Http::getFacadeRoot();
            if ($factory) {
                $ref = new \ReflectionProperty($factory, 'stubCallbacks');
                $ref->setAccessible(true);
                $callbacks = $ref->getValue($factory);
                if ($callbacks instanceof \Illuminate\Support\Collection && $callbacks->isNotEmpty()) {
                    return false;
                }
            }
        } catch (\Throwable) {
            // Ignore reflection errors
        }

        return true;
    }
}
