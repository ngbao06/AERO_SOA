<?php

namespace App\Services\Payment;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\IdempotencyConflictException;
use App\Exceptions\InvalidStatusTransitionException;
use App\Exceptions\ResourceNotFoundException;
use App\Models\Payment;
use App\Models\Refund;
use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Payment\Gateways\GatewayFactory;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    public function __construct(
        protected PaymentRepositoryInterface $paymentRepository,
        protected IdempotencyRepositoryInterface $idempotencyRepository,
        protected GatewayFactory $gatewayFactory
    ) {}

    /**
     * Create payment session with idempotency check and fixed price rule
     */
    public function createPayment(array $data, string $idempotencyKey, ?string $userId = null): array
    {
        $bookingId = $data['bookingId'];
        $method = strtoupper($data['method'] ?? $data['paymentMethod'] ?? 'VNPAY');
        $currentFingerprint = hash('sha256', "{$bookingId}|{$method}");

        // 1. Check Idempotency from Redis/Cache
        $cached = $this->idempotencyRepository->get($idempotencyKey);
        if ($cached) {
            if (($cached['fingerprint'] ?? '') !== $currentFingerprint) {
                throw new IdempotencyConflictException('Idempotency conflict: key already used with different parameters');
            }
            return $cached['data'];
        }

        // 2. Check existing payment in Database with same idempotency key
        $existingPayment = $this->paymentRepository->findByIdempotencyKey($idempotencyKey);
        if ($existingPayment) {
            $existingFingerprint = hash('sha256', "{$existingPayment->booking_id}|{$existingPayment->method->value}");
            if ($existingFingerprint !== $currentFingerprint) {
                throw new IdempotencyConflictException('Idempotency conflict: key already used with different parameters');
            }
            return $this->formatPaymentResponseData($existingPayment);
        }

        // 3. Fixed price rule: if amount passed, validate or take fixed price
        // APIs.md: Payment Service takes fixed price from booking snapshot; default is 1200000.00
        $amount = isset($data['amount']) && (float) $data['amount'] > 0
            ? number_format((float) $data['amount'], 2, '.', '')
            : '1200000.00';

        $ttlSeconds = (int) config('payment.ttl_seconds', 300);
        $expiresAt = now()->addSeconds($ttlSeconds);

        return DB::transaction(function () use ($bookingId, $idempotencyKey, $amount, $method, $expiresAt, $currentFingerprint) {
            /** @var Payment $payment */
            $payment = $this->paymentRepository->create([
                'booking_id' => $bookingId,
                'idempotency_key' => $idempotencyKey,
                'amount' => $amount,
                'method' => $method,
                'status' => PaymentStatus::PROCESSING,
                'expires_at' => $expiresAt,
            ]);

            // Generate checkout redirect URL
            $gateway = $this->gatewayFactory->make($method);
            $checkoutUrl = $gateway->generatePaymentUrl($payment);
            $payment = $this->paymentRepository->update($payment, [
                'checkout_url' => $checkoutUrl,
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'provider' => $method,
                'transaction_reference' => null,
                'type' => 'PAYMENT_CREATED',
                'amount' => $amount,
                'status' => 'PROCESSING',
                'payload' => ['checkoutUrl' => $checkoutUrl],
            ]);

            $responseData = $this->formatPaymentResponseData($payment);

            // Store in Idempotency cache (24 hours TTL)
            $this->idempotencyRepository->set($idempotencyKey, [
                'fingerprint' => $currentFingerprint,
                'paymentId' => $payment->id,
                'data' => $responseData,
            ], (int) config('payment.idempotency_ttl_seconds', 86400));

            return $responseData;
        });
    }

    /**
     * Get payment by ID
     */
    public function getPaymentById(string $paymentId): Payment
    {
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
        }

        // Auto-check expiration if still processing
        if ($payment->isProcessing() && $payment->isExpired()) {
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::FAILED,
            ]);
        }

        return $payment;
    }

    /**
     * Get payment by Booking ID
     */
    public function getPaymentByBookingId(string $bookingId): Payment
    {
        $payment = $this->paymentRepository->findByBookingId($bookingId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment for booking {$bookingId} not found");
        }

        if ($payment->isProcessing() && $payment->isExpired()) {
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::FAILED,
            ]);
        }

        return $payment;
    }

    /**
     * Cancel payment
     */
    public function cancelPayment(string $paymentId, ?string $reason = null): Payment
    {
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
        }

        if ($payment->status !== PaymentStatus::PROCESSING) {
            throw new InvalidStatusTransitionException("Cannot cancel payment with status {$payment->status->value}. Only PROCESSING payments can be cancelled.");
        }

        $payment = $this->paymentRepository->update($payment, [
            'status' => PaymentStatus::CANCELLED,
        ]);

        $this->paymentRepository->logTransaction([
            'payment_id' => $payment->id,
            'provider' => $payment->method->value,
            'transaction_reference' => $payment->provider_transaction_id,
            'type' => 'PAYMENT_CANCELLED',
            'amount' => $payment->amount,
            'status' => 'CANCELLED',
            'payload' => ['reason' => $reason ?? 'Cancelled by user or Saga'],
        ]);

        return $payment;
    }

    /**
     * Refund payment
     */
    public function refundPayment(string $paymentId, float $amount, string $reason): array
    {
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
        }

        if ($payment->status !== PaymentStatus::COMPLETED) {
            throw new InvalidStatusTransitionException("Cannot refund payment with status {$payment->status->value}. Only COMPLETED payments can be refunded.");
        }

        $existingRefunds = $payment->refunds()->where('status', 'REFUNDED')->sum('amount');
        if (($existingRefunds + $amount) > (float) $payment->amount) {
            throw new BusinessRuleViolationException(
                "Refund amount ({$amount}) exceeds the remaining refundable amount (" . ((float) $payment->amount - $existingRefunds) . ")"
            );
        }

        return DB::transaction(function () use ($payment, $amount, $reason) {
            $gateway = $this->gatewayFactory->make($payment->method->value);
            $gatewayResult = $gateway->refund($payment, $amount, $reason);

            $refund = $this->paymentRepository->createRefund($payment, [
                'amount' => $amount,
                'reason' => $reason,
                'status' => 'REFUNDED',
                'provider_refund_id' => $gatewayResult['providerRefundId'] ?? null,
            ]);

            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::REFUNDED,
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'provider' => $payment->method->value,
                'transaction_reference' => $refund->provider_refund_id,
                'type' => 'PAYMENT_REFUNDED',
                'amount' => $amount,
                'status' => 'REFUNDED',
                'payload' => [
                    'refundId' => $refund->id,
                    'reason' => $reason,
                ],
            ]);

            return [
                'payment' => $payment,
                'refund' => $refund,
            ];
        });
    }

    /**
     * Process Webhook / IPN from payment gateway
     */
    public function processWebhook(string $provider, array $payload): array
    {
        $gateway = $this->gatewayFactory->make($provider);

        if (!$gateway->verifyWebhookSignature($payload)) {
            throw new \App\Exceptions\InvalidSignatureException('Invalid webhook checksum signature');
        }

        $parsed = $gateway->parseWebhookResponse($payload);
        $paymentId = $parsed['paymentId'];

        if (!$paymentId) {
            throw new ResourceNotFoundException('Missing payment reference in webhook payload');
        }

        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment {$paymentId} not found");
        }

        // Deduplication: if already finalized, don't re-process
        if (in_array($payment->status, [PaymentStatus::COMPLETED, PaymentStatus::REFUNDED], true)) {
            return [
                'isSuccess' => true,
                'payment' => $payment,
                'message' => 'Payment already completed',
            ];
        }

        $newStatus = $parsed['isSuccess'] ? PaymentStatus::COMPLETED : PaymentStatus::FAILED;

        $payment = $this->paymentRepository->update($payment, [
            'status' => $newStatus,
            'provider_transaction_id' => $parsed['transactionReference'],
        ]);

        $this->paymentRepository->logTransaction([
            'payment_id' => $payment->id,
            'provider' => strtoupper($provider),
            'transaction_reference' => $parsed['transactionReference'],
            'type' => 'IPN_CALLBACK',
            'amount' => $parsed['amount'] ?? $payment->amount,
            'status' => $newStatus->value,
            'payload' => $payload,
        ]);

        return [
            'isSuccess' => $parsed['isSuccess'],
            'payment' => $payment,
            'message' => $parsed['message'],
        ];
    }

    /**
     * Format response data matching APIs.md Section 6.1
     */
    public function formatPaymentResponseData(Payment $payment): array
    {
        return [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'method' => $payment->method->value,
            'status' => $payment->status->value,
            'checkoutUrl' => $payment->checkout_url ?? '',
            'expiresAt' => $payment->expires_at ? $payment->expires_at->toIso8601ZuluString() : '',
        ];
    }
}
