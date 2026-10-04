<?php

namespace App\Services\Payment;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\IdempotencyConflictException;
use App\Exceptions\InvalidStatusTransitionException;
use App\Exceptions\ResourceNotFoundException;
use App\Models\Payment;
use App\Models\Refund;
use App\Models\PaymentTransaction;
use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Booking\BookingServiceClient;
use App\Services\Payment\Gateways\GatewayFactory;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    public function __construct(
        protected PaymentRepositoryInterface $paymentRepository,
        protected IdempotencyRepositoryInterface $idempotencyRepository,
        protected GatewayFactory $gatewayFactory,
        protected BookingServiceClient $bookingServiceClient
    ) {}

    /**
     * Create payment session with idempotency check, booking verification, and fixed price rule
     */
    public function createPayment(array $data, string $idempotencyKey, ?string $userId = null, array $roles = []): array
    {
        $bookingId = (string) $data['bookingId'];
        $rawMethod = $data['method'] ?? $data['paymentMethod'] ?? 'VNPAY';
        $method = strtoupper($rawMethod);

        if (!in_array($method, ['BANK_TRANSFER', 'VNPAY', 'MOMO'], true)) {
            throw new BusinessRuleViolationException("Invalid payment method: {$method}. Supported methods: BANK_TRANSFER, VNPAY, MOMO.");
        }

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

        // 3. Verify Booking from Booking & Seat Service
        $booking = $this->bookingServiceClient->getBooking($bookingId);
        if (!$booking) {
            throw new ResourceNotFoundException("Booking with ID {$bookingId} not found");
        }

        // 4. Verify Booking ownership
        if ($userId && !in_array('ADMIN', $roles, true) && !empty($booking['userId'])) {
            if ($booking['userId'] !== $userId) {
                throw new ResourceNotFoundException("Booking with ID {$bookingId} not found or does not belong to user");
            }
        }

        // 5. Verify Booking status (Must be PENDING_PAYMENT)
        if (($booking['status'] ?? '') !== 'PENDING_PAYMENT') {
            throw new InvalidStatusTransitionException(
                "Booking {$bookingId} is not in PENDING_PAYMENT status (current status: " . ($booking['status'] ?? 'UNKNOWN') . ")"
            );
        }

        // 6. Fixed price rule: always retrieve verified totalAmount from booking
        $fixedAmount = number_format((float) ($booking['totalAmount'] ?? 1200000.00), 2, '.', '');

        // If client provided an amount, verify it matches booking amount exactly
        if (isset($data['amount']) && (float) $data['amount'] > 0) {
            if (abs((float) $data['amount'] - (float) $fixedAmount) > 0.01) {
                throw new BusinessRuleViolationException(
                    "Payment amount ({$data['amount']}) does not match booking total amount ({$fixedAmount})"
                );
            }
        }

        $ttlSeconds = (int) config('payment.ttl_seconds', 300);
        $expiresAt = now()->addSeconds($ttlSeconds);

        return DB::transaction(function () use ($bookingId, $idempotencyKey, $fixedAmount, $method, $expiresAt, $currentFingerprint) {
            /** @var Payment $payment */
            $payment = $this->paymentRepository->create([
                'booking_id' => $bookingId,
                'idempotency_key' => $idempotencyKey,
                'amount' => $fixedAmount,
                'method' => $method,
                'status' => PaymentStatus::PROCESSING,
                'expires_at' => $expiresAt,
            ]);

            // Generate gateway checkout URL
            $gateway = $this->gatewayFactory->make($method);
            $checkoutUrl = $gateway->generatePaymentUrl($payment);
            $payment->checkout_url = $checkoutUrl;

            // Log transaction audit
            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $fixedAmount,
                'status' => TransactionStatus::PENDING->value,
                'provider_transaction_id' => null,
                'raw_response' => ['checkoutUrl' => $checkoutUrl, 'action' => 'PAYMENT_SESSION_CREATED'],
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
     * Get payment by ID with ownership check
     */
    public function getPaymentById(string $paymentId, ?string $userId = null, array $roles = []): Payment
    {
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
        }

        // Ownership verification
        $this->verifyPaymentOwnership($payment, $userId, $roles);

        // Auto-check expiration if still processing
        if ($payment->isProcessing() && $payment->isExpired()) {
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::FAILED,
            ]);
        }

        return $payment;
    }

    /**
     * Get payment by Booking ID with ownership check
     */
    public function getPaymentByBookingId(string $bookingId, ?string $userId = null, array $roles = []): Payment
    {
        // Ownership verification on booking
        if ($userId && !in_array('ADMIN', $roles, true)) {
            $booking = $this->bookingServiceClient->getBooking($bookingId);
            if ($booking && !empty($booking['userId']) && $booking['userId'] !== $userId) {
                throw new ResourceNotFoundException("Payment for booking {$bookingId} not found or does not belong to user");
            }
        }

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
     * Cancel payment with ownership check (PROCESSING status only)
     */
    public function cancelPayment(string $paymentId, ?string $reason = null, ?string $userId = null, array $roles = []): Payment
    {
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
        }

        // Ownership check
        $this->verifyPaymentOwnership($payment, $userId, $roles);

        if ($payment->status !== PaymentStatus::PROCESSING) {
            throw new InvalidStatusTransitionException(
                "Cannot cancel payment with status {$payment->status->value}. Only PROCESSING payments can be cancelled."
            );
        }

        $payment = $this->paymentRepository->update($payment, [
            'status' => PaymentStatus::CANCELLED,
        ]);

        $this->paymentRepository->logTransaction([
            'payment_id' => $payment->id,
            'type' => TransactionType::PAYMENT->value,
            'amount' => $payment->amount,
            'status' => TransactionStatus::FAILED->value,
            'provider_transaction_id' => $payment->provider_transaction_id,
            'raw_response' => ['action' => 'PAYMENT_CANCELLED', 'reason' => $reason ?? 'Cancelled by passenger'],
        ]);

        return $payment;
    }

    /**
     * Refund completed payment (Full refund, 1 time only, concurrency locked)
     */
    public function refundPayment(string $paymentId, string $reason, ?float $clientAmount = null): array
    {
        return DB::transaction(function () use ($paymentId, $reason, $clientAmount) {
            /** @var Payment|null $payment */
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->first();
            if (!$payment) {
                throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
            }

            // 1. Only COMPLETED payments can be refunded
            if ($payment->status !== PaymentStatus::COMPLETED) {
                throw new InvalidStatusTransitionException(
                    "Cannot refund payment with status {$payment->status->value}. Only COMPLETED payments can be refunded."
                );
            }

            // 2. Only 1 full refund allowed per payment
            $existingRefund = Refund::where('payment_id', $payment->id)
                ->whereIn('status', [RefundStatus::COMPLETED, RefundStatus::PENDING])
                ->first();

            if ($existingRefund || $payment->status === PaymentStatus::REFUNDED) {
                throw new InvalidStatusTransitionException(
                    "Payment {$paymentId} has already been refunded. Multiple refunds are not allowed."
                );
            }

            // 3. Full refund: amount is always 100% of original payment amount
            $fullAmount = (float) $payment->amount;

            // Reject if client provided an amount that differs from fullAmount
            if ($clientAmount !== null && abs($clientAmount - $fullAmount) > 0.01) {
                throw new BusinessRuleViolationException(
                    "Partial refund is not allowed. Full refund of {$fullAmount} is required."
                );
            }

            // 4. Gateway refund execution
            $gateway = $this->gatewayFactory->make($payment->method->value);
            $gatewayResult = $gateway->refund($payment, $fullAmount, $reason);

            $providerRefundId = $gatewayResult['providerRefundId'] ?? ('REF_' . Str::uuid());

            // 5. Unique constraint check on provider_refund_id
            if (Refund::where('provider_refund_id', $providerRefundId)->exists()) {
                throw new BusinessRuleViolationException("Duplicate provider refund reference detected: {$providerRefundId}");
            }

            // 6. Create Refund record with status COMPLETED
            $refund = $this->paymentRepository->createRefund($payment, [
                'amount' => $fullAmount,
                'reason' => $reason,
                'status' => RefundStatus::COMPLETED,
                'provider_refund_id' => $providerRefundId,
            ]);

            // 7. Update Payment status to REFUNDED
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::REFUNDED,
            ]);

            // 8. Log Transaction Audit
            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::REFUND->value,
                'amount' => $fullAmount,
                'status' => TransactionStatus::SUCCESS->value,
                'provider_transaction_id' => $providerRefundId,
                'raw_response' => [
                    'refundId' => (string) $refund->id,
                    'reason' => $reason,
                    'providerRefundId' => $providerRefundId,
                ],
            ]);

            return [
                'payment' => $payment,
                'refund' => $refund,
            ];
        });
    }

    /**
     * Process Webhook / IPN from payment gateway with deduplication, expiration and amount verification
     */
    public function processWebhook(string $provider, array $payload): array
    {
        $normalizedProvider = strtolower($provider);
        if (!in_array($normalizedProvider, ['vnpay', 'momo', 'bank_transfer', 'mock'], true)) {
            throw new BusinessRuleViolationException("Unsupported payment provider: {$provider}");
        }

        $gateway = $this->gatewayFactory->make($normalizedProvider);

        if (!$gateway->verifyWebhookSignature($payload)) {
            throw new \App\Exceptions\InvalidSignatureException('Invalid webhook checksum signature');
        }

        $parsed = $gateway->parseWebhookResponse($payload);
        $paymentId = $parsed['paymentId'];

        if (!$paymentId) {
            throw new ResourceNotFoundException('Missing payment reference in webhook payload');
        }

        /** @var Payment|null $payment */
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment {$paymentId} not found");
        }

        // 1. Verify provider matches payment method
        $expectedMethod = strtoupper($normalizedProvider);
        if ($payment->method->value !== $expectedMethod && $normalizedProvider !== 'mock') {
            throw new BusinessRuleViolationException(
                "Provider mismatch: payment {$paymentId} belongs to {$payment->method->value}, received callback for {$expectedMethod}"
            );
        }

        // 2. Verify callback amount matches payment amount
        if (isset($parsed['amount']) && $parsed['amount'] !== null) {
            if (abs((float) $parsed['amount'] - (float) $payment->amount) > 0.01) {
                throw new BusinessRuleViolationException(
                    "Callback amount mismatch: expected {$payment->amount}, received {$parsed['amount']}"
                );
            }
        }

        $providerTxnId = $parsed['transactionReference'] ?? null;

        // 3. Deduplication: check if already finalized or if this callback was already processed for this payment
        if (in_array($payment->status, [PaymentStatus::COMPLETED, PaymentStatus::REFUNDED], true)) {
            return [
                'isSuccess' => true,
                'duplicate' => true,
                'payment' => $payment,
                'message' => 'Payment callback already processed (deduplicated)',
                'provider' => $payment->method->value,
                'transactionReference' => $providerTxnId ?? $payment->provider_transaction_id,
            ];
        }

        if ($providerTxnId) {
            $existingTx = PaymentTransaction::where('payment_id', $payment->id)
                ->where('provider_transaction_id', $providerTxnId)
                ->first();

            if ($existingTx) {
                return [
                    'isSuccess' => true,
                    'duplicate' => true,
                    'payment' => $payment,
                    'message' => 'Payment callback already processed (deduplicated)',
                    'provider' => $payment->method->value,
                    'transactionReference' => $providerTxnId,
                ];
            }
        }

        // 4. Expiration check
        if ($payment->isExpired() && $payment->isProcessing()) {
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::FAILED,
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $payment->amount,
                'status' => TransactionStatus::FAILED->value,
                'provider_transaction_id' => $providerTxnId,
                'raw_response' => ['error' => 'Payment session expired prior to IPN callback', 'payload' => $payload],
            ]);

            throw new BusinessRuleViolationException("Payment session {$paymentId} has expired");
        }

        // 5. Update payment status
        $newStatus = $parsed['isSuccess'] ? PaymentStatus::COMPLETED : PaymentStatus::FAILED;

        $payment = $this->paymentRepository->update($payment, [
            'status' => $newStatus,
            'provider_transaction_id' => $providerTxnId,
        ]);

        $this->paymentRepository->logTransaction([
            'payment_id' => $payment->id,
            'type' => TransactionType::PAYMENT->value,
            'amount' => $parsed['amount'] ?? $payment->amount,
            'status' => $parsed['isSuccess'] ? TransactionStatus::SUCCESS->value : TransactionStatus::FAILED->value,
            'provider_transaction_id' => $providerTxnId,
            'raw_response' => $payload,
        ]);

        return [
            'isSuccess' => $parsed['isSuccess'],
            'payment' => $payment,
            'message' => $parsed['message'],
            'provider' => $payment->method->value,
            'transactionReference' => $providerTxnId,
        ];
    }

    /**
     * Check if payment belongs to the authenticated user
     */
    protected function verifyPaymentOwnership(Payment $payment, ?string $userId, array $roles): void
    {
        if ($userId && !in_array('ADMIN', $roles, true)) {
            $booking = $this->bookingServiceClient->getBooking((string) $payment->booking_id);
            if ($booking && !empty($booking['userId']) && $booking['userId'] !== $userId) {
                throw new ResourceNotFoundException("Payment with ID {$payment->id} not found or does not belong to user");
            }
        }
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
