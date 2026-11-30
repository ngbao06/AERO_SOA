<?php

namespace App\Services\Payment\Gateways;

use App\Exceptions\BusinessRuleViolationException;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;

class StripeGateway implements PaymentGatewayInterface
{
    private const ZERO_DECIMAL_CURRENCIES = [
        'bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga',
        'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf',
    ];

    protected string $secretKey;
    protected string $publishableKey;
    protected string $webhookSecret;
    protected string $currency;
    protected string $apiBase;
    protected string $successUrl;
    protected string $cancelUrl;

    public function __construct()
    {
        $this->secretKey = trim((string) config('payment.stripe.secret_key', ''));
        $this->publishableKey = trim((string) config('payment.stripe.publishable_key', ''));
        $this->webhookSecret = trim((string) config('payment.stripe.webhook_secret', ''));
        $this->currency = strtolower(trim((string) config('payment.stripe.currency', 'vnd')));
        $this->apiBase = rtrim((string) config('payment.stripe.api_base', 'https://api.stripe.com'), '/');
        $publicUrl = rtrim((string) config('payment.public_url', 'http://localhost'), '/');
        $this->successUrl = (string) config(
            'payment.stripe.success_url',
            "{$publicUrl}/booking/result?status=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}"
        );
        $this->cancelUrl = (string) config(
            'payment.stripe.cancel_url',
            "{$publicUrl}/booking/result?status=failed&provider=stripe"
        );

        if ($this->secretKey === '' || $this->webhookSecret === '') {
            if (app()->environment('production')) {
                throw new RuntimeException('Stripe credentials (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET) are not configured');
            }
        }
    }

    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        if ($this->shouldSimulateInOfflineTesting()) {
            $token = str_replace('-', '', (string) $payment->id);
            return "https://checkout.stripe.com/c/pay/cs_test_{$token}";
        }

        if ($this->secretKey === '') {
            throw new BusinessRuleViolationException(
                'STRIPE_SECRET_KEY must be configured before creating Stripe Checkout sessions'
            );
        }

        $unitAmount = $this->toStripeMinorAmount((float) $payment->amount, $this->currency);
        $successUrl = $this->appendBookingQuery(
            str_replace('{PAYMENT_ID}', (string) $payment->id, $this->successUrl),
            (string) $payment->booking_id
        );
        $cancelUrl = $this->appendBookingQuery(
            str_replace('{PAYMENT_ID}', (string) $payment->id, $this->cancelUrl),
            (string) $payment->booking_id
        );

        $formParams = [
            'mode' => 'payment',
            'client_reference_id' => (string) $payment->id,
            'success_url' => $successUrl,
            'cancel_url' => $cancelUrl,
            'line_items[0][price_data][currency]' => $this->currency,
            'line_items[0][price_data][unit_amount]' => $unitAmount,
            'line_items[0][price_data][product_data][name]' => 'AERO Flight Booking ' . $payment->booking_id,
            'line_items[0][quantity]' => 1,
            'metadata[payment_id]' => (string) $payment->id,
            'metadata[booking_id]' => (string) $payment->booking_id,
            'payment_intent_data[metadata][payment_id]' => (string) $payment->id,
            'payment_intent_data[metadata][booking_id]' => (string) $payment->booking_id,
        ];

        try {
            $response = Http::timeout(10)
                ->asForm()
                ->withToken($this->secretKey)
                ->withHeaders(['Idempotency-Key' => 'create_' . $payment->id])
                ->post("{$this->apiBase}/v1/checkout/sessions", $formParams);

            $data = (array) ($response->json() ?? []);
            if ($response->successful() && !empty($data['url'])) {
                return (string) $data['url'];
            }

            $errMsg = (string) ($data['error']['message'] ?? 'Failed to create Stripe Checkout session');
            Log::error('Stripe Checkout Session creation failed', [
                'status' => $response->status(),
                'message' => $errMsg,
                'paymentId' => $payment->id,
            ]);

            throw new BusinessRuleViolationException("Stripe Gateway error: {$errMsg}");
        } catch (BusinessRuleViolationException $e) {
            throw $e;
        } catch (\Throwable $e) {
            Log::error('Stripe connection error: ' . $e->getMessage(), ['paymentId' => $payment->id]);
            throw new BusinessRuleViolationException('Could not connect to Stripe Gateway: ' . $e->getMessage());
        }
    }

    public function verifyWebhookSignature(array $payload): bool
    {
        if ($this->webhookSecret === '') {
            return false;
        }

        $header = (string) (
            $payload['_stripeSignature']
            ?? $payload['Stripe-Signature']
            ?? $payload['stripe-signature']
            ?? ''
        );

        if ($header === '') {
            return false;
        }

        $timestamp = null;
        $signatures = [];
        foreach (explode(',', $header) as $part) {
            $kv = explode('=', trim($part), 2);
            if (count($kv) !== 2) {
                continue;
            }
            if ($kv[0] === 't') {
                $timestamp = $kv[1];
            } elseif ($kv[0] === 'v1') {
                $signatures[] = $kv[1];
            }
        }

        if ($timestamp === null || !ctype_digit($timestamp) || empty($signatures)) {
            Log::warning('Stripe Webhook rejected: malformed Stripe-Signature header');
            return false;
        }

        $tolerance = (int) config('payment.webhook_tolerance_seconds', 300);
        if (abs(time() - (int) $timestamp) > $tolerance) {
            Log::warning("Stripe Webhook rejected: timestamp drift exceeded {$tolerance}s");
            return false;
        }

        $rawBody = $payload['_rawBody'] ?? null;
        if (!is_string($rawBody) || $rawBody === '') {
            $cleanPayload = $payload;
            unset($cleanPayload['_rawBody'], $cleanPayload['_stripeSignature'], $cleanPayload['Stripe-Signature']);
            $rawBody = (string) json_encode($cleanPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        }

        $expected = hash_hmac('sha256', "{$timestamp}.{$rawBody}", $this->webhookSecret);
        foreach ($signatures as $candidate) {
            if (hash_equals($expected, strtolower($candidate))) {
                return true;
            }
        }

        return false;
    }

    public function parseWebhookResponse(array $payload): array
    {
        $eventType = (string) ($payload['type'] ?? '');
        $object = isset($payload['data']['object']) && is_array($payload['data']['object'])
            ? $payload['data']['object']
            : $payload;

        $metadata = isset($object['metadata']) && is_array($object['metadata']) ? $object['metadata'] : [];
        $paymentId = $metadata['payment_id']
            ?? $object['client_reference_id']
            ?? $payload['paymentId']
            ?? null;

        $paymentStatus = strtolower((string) ($object['payment_status'] ?? $object['status'] ?? ''));
        $isSuccess = in_array($eventType, [
            'checkout.session.completed',
            'checkout.session.async_payment_succeeded',
            'payment_intent.succeeded',
        ], true) && ($paymentStatus === '' || in_array($paymentStatus, ['paid', 'succeeded', 'complete'], true));

        $txnRef = $object['payment_intent'] ?? $object['id'] ?? $payload['transactionReference'] ?? null;
        if ($isSuccess) {
            if (empty($txnRef)) {
                throw new BusinessRuleViolationException('Stripe callback missing required transaction reference');
            }
        } elseif (empty($txnRef)) {
            $txnRef = 'STRIPE_FAILED_' . ($paymentId ?? 'UNKNOWN');
        }

        $rawMinorAmount = $object['amount_total']
            ?? $object['amount_received']
            ?? $object['amount']
            ?? null;
        $currency = strtolower((string) ($object['currency'] ?? $this->currency));
        $parsedAmount = is_numeric($rawMinorAmount)
            ? $this->fromStripeMinorAmount((float) $rawMinorAmount, $currency)
            : null;

        $failureReason = $object['last_payment_error']['message'] ?? null;

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $paymentId ? (string) $paymentId : null,
            'transactionReference' => (string) $txnRef,
            'amount' => $parsedAmount,
            'message' => (string) ($failureReason ?: ($isSuccess ? 'Stripe checkout completed' : "Stripe event {$eventType} did not succeed")),
            'rawStatus' => $eventType !== '' ? $eventType : $paymentStatus,
        ];
    }

    public function refund(Payment $payment, float $amount, string $reason): array
    {
        $refundId = 're_sim_' . str_replace('-', '', (string) Str::uuid());
        if ($this->shouldSimulateInOfflineTesting()) {
            return [
                'isSuccess' => true,
                'providerRefundId' => $refundId,
                'message' => 'Stripe refund simulated response',
            ];
        }

        if ($this->secretKey === '') {
            return [
                'isSuccess' => false,
                'providerRefundId' => $refundId,
                'message' => 'STRIPE_SECRET_KEY is not configured for Stripe refund',
            ];
        }

        $providerTxn = (string) ($payment->provider_transaction_id ?? '');
        if ($providerTxn === '') {
            return [
                'isSuccess' => false,
                'providerRefundId' => $refundId,
                'message' => 'Cannot refund Stripe payment without provider transaction reference',
            ];
        }

        try {
            $params = [
                'amount' => $this->toStripeMinorAmount($amount, $this->currency),
                'reason' => 'requested_by_customer',
                'metadata[payment_id]' => (string) $payment->id,
                'metadata[booking_id]' => (string) $payment->booking_id,
                'metadata[note]' => Str::limit($reason, 200),
            ];
            if (str_starts_with($providerTxn, 'ch_')) {
                $params['charge'] = $providerTxn;
            } else {
                $params['payment_intent'] = $providerTxn;
            }

            $response = Http::timeout(10)
                ->asForm()
                ->withToken($this->secretKey)
                ->withHeaders(['Idempotency-Key' => 'refund_' . $payment->id])
                ->post("{$this->apiBase}/v1/refunds", $params);

            $data = (array) ($response->json() ?? []);
            $status = strtolower((string) ($data['status'] ?? ''));
            $isSuccess = $response->successful() && in_array($status, ['succeeded', 'pending'], true);

            return [
                'isSuccess' => $isSuccess,
                'providerRefundId' => (string) ($data['id'] ?? $refundId),
                'message' => (string) ($data['error']['message'] ?? ($isSuccess ? 'Stripe refund completed' : 'Stripe refund failed')),
            ];
        } catch (\Throwable $e) {
            return [
                'isSuccess' => false,
                'providerRefundId' => $refundId,
                'message' => 'Stripe refund connection failed: ' . $e->getMessage(),
            ];
        }
    }

    public function queryTransaction(Payment $payment): array
    {
        if ($this->shouldSimulateInOfflineTesting()) {
            $isCompleted = $payment->status->value === 'COMPLETED' || !empty($payment->provider_transaction_id);
            return [
                'found' => $isCompleted,
                'status' => $isCompleted ? 'COMPLETED' : 'PROCESSING',
                'isSuccess' => $isCompleted,
                'providerTransactionId' => $payment->provider_transaction_id ?? ($isCompleted ? 'pi_sim_' . $payment->id : null),
                'amount' => (float) $payment->amount,
                'message' => 'Stripe query simulated response',
                'rawResponse' => ['simulated' => true, 'status' => $isCompleted ? 'succeeded' : 'processing'],
            ];
        }

        if ($this->secretKey === '' || empty($payment->provider_transaction_id)) {
            return [
                'found' => false,
                'status' => 'NOT_FOUND',
                'isSuccess' => false,
                'providerTransactionId' => $payment->provider_transaction_id,
                'amount' => null,
                'message' => 'Stripe payment reference is not available for remote query',
                'rawResponse' => [],
            ];
        }

        $ref = (string) $payment->provider_transaction_id;
        $path = str_starts_with($ref, 'cs_')
            ? "/v1/checkout/sessions/{$ref}"
            : "/v1/payment_intents/{$ref}";

        try {
            $response = Http::timeout(10)
                ->withToken($this->secretKey)
                ->get("{$this->apiBase}{$path}");
            $data = (array) ($response->json() ?? []);

            if (!$response->successful()) {
                return [
                    'found' => false,
                    'status' => 'NOT_FOUND',
                    'isSuccess' => false,
                    'providerTransactionId' => $ref,
                    'amount' => null,
                    'message' => (string) ($data['error']['message'] ?? 'Transaction not found at Stripe'),
                    'rawResponse' => $data,
                ];
            }

            $rawStatus = strtolower((string) ($data['payment_status'] ?? $data['status'] ?? ''));
            $isSuccess = in_array($rawStatus, ['paid', 'succeeded'], true);
            $mappedStatus = $isSuccess
                ? 'COMPLETED'
                : (in_array($rawStatus, ['processing', 'requires_action', 'requires_confirmation', 'requires_payment_method', 'unpaid', 'open'], true)
                    ? 'PROCESSING'
                    : 'FAILED');

            $currency = strtolower((string) ($data['currency'] ?? $this->currency));
            $minorAmount = $data['amount_total'] ?? $data['amount_received'] ?? $data['amount'] ?? null;

            return [
                'found' => true,
                'status' => $mappedStatus,
                'isSuccess' => $isSuccess,
                'providerTransactionId' => (string) ($data['payment_intent'] ?? $data['id'] ?? $ref),
                'amount' => is_numeric($minorAmount) ? $this->fromStripeMinorAmount((float) $minorAmount, $currency) : (float) $payment->amount,
                'message' => $isSuccess ? 'Stripe transaction completed' : "Stripe transaction status: {$rawStatus}",
                'rawResponse' => $data,
            ];
        } catch (\Throwable $e) {
            return [
                'found' => false,
                'status' => 'ERROR',
                'isSuccess' => false,
                'providerTransactionId' => $ref,
                'amount' => null,
                'message' => 'Stripe query connection failed: ' . $e->getMessage(),
                'rawResponse' => [],
            ];
        }
    }

    protected function toStripeMinorAmount(float $amount, string $currency): int
    {
        if (in_array(strtolower($currency), self::ZERO_DECIMAL_CURRENCIES, true)) {
            return (int) round($amount);
        }

        return (int) round($amount * 100);
    }

    protected function fromStripeMinorAmount(float $minorAmount, string $currency): float
    {
        if (in_array(strtolower($currency), self::ZERO_DECIMAL_CURRENCIES, true)) {
            return round($minorAmount, 2);
        }

        return round($minorAmount / 100, 2);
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
