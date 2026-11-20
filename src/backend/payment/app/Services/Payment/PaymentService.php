<?php

namespace App\Services\Payment;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\ForbiddenException;
use App\Exceptions\IdempotencyConflictException;
use App\Exceptions\InvalidStatusTransitionException;
use App\Exceptions\ResourceNotFoundException;
use App\Models\Payment;
use App\Models\Refund;
use App\Models\PaymentTransaction;
use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Booking\BookingServiceClient;
use App\Services\Event\OutboxService;
use App\Services\Payment\Gateways\GatewayFactory;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    public function __construct(
        protected PaymentRepositoryInterface $paymentRepository,
        protected IdempotencyRepositoryInterface $idempotencyRepository,
        protected GatewayFactory $gatewayFactory,
        protected BookingServiceClient $bookingServiceClient,
        protected OutboxService $outboxService
    ) {}

    /**
     * Create payment session with atomic idempotency check, booking verification, and fixed price rule
     */
    public function createPayment(array $data, string $idempotencyKey, ?string $userId = null, array $roles = []): array
    {
        $bookingId = (string) $data['bookingId'];
        $rawMethod = $data['method'] instanceof PaymentMethod ? $data['method']->value : (string) ($data['method'] ?? '');
        $method = strtoupper($rawMethod);

        if (!in_array($method, ['MOMO', 'STRIPE'], true)) {
            throw new BusinessRuleViolationException("Invalid payment method: {$method}. Supported methods: MOMO, STRIPE.");
        }

        $currentFingerprint = hash('sha256', "{$bookingId}|{$method}");

        // 1. Atomic Redis Idempotency reservation (SET NX EX 86400)
        $idempotencyTtl = (int) config('payment.idempotency_ttl_seconds', 86400);
        $acquired = $this->idempotencyRepository->setNx($idempotencyKey, [
            'status' => 'IN_PROGRESS',
            'fingerprint' => $currentFingerprint,
            'createdAt' => now()->toIso8601ZuluString(),
        ], $idempotencyTtl);

        if (!$acquired) {
            $cached = $this->idempotencyRepository->get($idempotencyKey);
            if ($cached) {
                if (($cached['fingerprint'] ?? '') !== $currentFingerprint) {
                    throw new IdempotencyConflictException('Idempotency conflict: key already used with different parameters');
                }
                if (($cached['status'] ?? '') === 'IN_PROGRESS') {
                    throw new IdempotencyConflictException('A payment request with this idempotency key is currently being processed');
                }
                if (!empty($cached['data'])) {
                    return $cached['data'];
                }
            }
        }

        try {
            // 2. Check existing payment in Database with same idempotency key
            $existingPayment = $this->paymentRepository->findByIdempotencyKey($idempotencyKey);
            if ($existingPayment) {
                $existingFingerprint = hash('sha256', "{$existingPayment->booking_id}|{$existingPayment->method->value}");
                if ($existingFingerprint !== $currentFingerprint) {
                    throw new IdempotencyConflictException('Idempotency conflict: key already used with different parameters');
                }

                $checkoutUrl = '';
                $creationTx = $existingPayment->transactions()
                    ->where('type', TransactionType::PAYMENT->value)
                    ->latest()
                    ->first();

                if ($creationTx && is_array($creationTx->raw_response) && !empty($creationTx->raw_response['checkoutUrl'])) {
                    $checkoutUrl = (string) $creationTx->raw_response['checkoutUrl'];
                } elseif ($existingPayment->isProcessing() && !$existingPayment->isExpired()) {
                    $gateway = $this->gatewayFactory->make($existingPayment->method->value);
                    $checkoutUrl = $gateway->generatePaymentUrl($existingPayment);
                }

                $responseData = $this->formatCreatePaymentResponse($existingPayment, $checkoutUrl);

                // Store original response in Idempotency cache for replay
                $this->idempotencyRepository->set($idempotencyKey, [
                    'status' => 'COMPLETED',
                    'fingerprint' => $currentFingerprint,
                    'paymentId' => $existingPayment->id,
                    'data' => $responseData,
                ], $idempotencyTtl);

                return $responseData;
            }

            // 3. Verify Booking from Booking & Seat Service
            $booking = $this->bookingServiceClient->getBooking($bookingId, $userId);
            if (!$booking) {
                throw new ResourceNotFoundException("Booking with ID {$bookingId} not found");
            }

            // 4. Verify Booking ownership (Fail-closed)
            if ($userId && !in_array('ADMIN', $roles, true)) {
                if (empty($booking['userId']) || $booking['userId'] !== $userId) {
                    throw new ForbiddenException("Access denied: booking {$bookingId} does not belong to authenticated user");
                }
            }

            // 5. Verify Booking status (Must be PENDING_PAYMENT)
            if (($booking['status'] ?? '') !== 'PENDING_PAYMENT') {
                throw new InvalidStatusTransitionException(
                    "Booking {$bookingId} is not in PENDING_PAYMENT status (current status: " . ($booking['status'] ?? 'UNKNOWN') . ")"
                );
            }

            // 6. Fixed price rule: always retrieve verified totalAmount from booking snapshot
            if (!isset($booking['totalAmount']) || !is_numeric($booking['totalAmount'])) {
                throw new \RuntimeException("Booking {$bookingId} has no verified totalAmount");
            }
            $fixedAmount = number_format((float) $booking['totalAmount'], 2, '.', '');

            // 7. Synchronize payment TTL with remaining seat lock duration
            $ttlSeconds = (int) config('payment.ttl_seconds', 300);
            $defaultExpiresAt = now()->addSeconds($ttlSeconds);

            if (!empty($booking['expiresAt']) || !empty($booking['expires_at'])) {
                $seatLockExpiresAt = Carbon::parse($booking['expiresAt'] ?? $booking['expires_at']);
                if ($seatLockExpiresAt->isPast()) {
                    throw new BusinessRuleViolationException('Booking seat lock has already expired');
                }
                $expiresAt = $seatLockExpiresAt->lessThan($defaultExpiresAt) ? $seatLockExpiresAt : $defaultExpiresAt;
            } else {
                $expiresAt = $defaultExpiresAt;
            }

            $sagaId = (string) ($booking['sagaId'] ?? $data['sagaId'] ?? request()?->header('X-Saga-Id') ?? $bookingId);

            $responseData = DB::transaction(function () use ($bookingId, $idempotencyKey, $fixedAmount, $method, $expiresAt, $currentFingerprint, $idempotencyTtl, $sagaId) {
                /** @var Payment|null $existingActivePayment */
                $existingActivePayment = Payment::where('booking_id', $bookingId)
                    ->where('status', PaymentStatus::PROCESSING)
                    ->lockForUpdate()
                    ->latest('created_at')
                    ->first();

                if ($existingActivePayment && !$existingActivePayment->isExpired()) {
                    $latestTx = $existingActivePayment->transactions()
                        ->where('type', TransactionType::PAYMENT->value)
                        ->latest('created_at')
                        ->first();
                    $existingCheckoutUrl = ($latestTx && is_array($latestTx->raw_response) && !empty($latestTx->raw_response['checkoutUrl']))
                        ? (string) $latestTx->raw_response['checkoutUrl']
                        : '';
                    $hasValidStripeRef = $method !== PaymentMethod::STRIPE->value
                        || (!empty($existingActivePayment->provider_transaction_id) && str_starts_with((string) $existingActivePayment->provider_transaction_id, 'cs_'));

                    if ($existingActivePayment->method->value === $method && $existingCheckoutUrl !== '' && $hasValidStripeRef) {
                        $responseData = $this->formatCreatePaymentResponse($existingActivePayment, $existingCheckoutUrl);

                        $this->idempotencyRepository->set("payment:saga:{$existingActivePayment->id}", ['sagaId' => $sagaId], $idempotencyTtl);
                        $this->idempotencyRepository->set($idempotencyKey, [
                            'status' => 'COMPLETED',
                            'fingerprint' => $currentFingerprint,
                            'paymentId' => $existingActivePayment->id,
                            'sagaId' => $sagaId,
                            'bookingId' => $bookingId,
                            'data' => $responseData,
                        ], $idempotencyTtl);

                        return $responseData;
                    }

                    $payment = $this->paymentRepository->update($existingActivePayment, [
                        'idempotency_key' => $idempotencyKey,
                        'amount' => $fixedAmount,
                        'method' => $method,
                        'status' => PaymentStatus::PROCESSING,
                        'provider_transaction_id' => null,
                        'expires_at' => $expiresAt,
                    ]);
                } else {
                    /** @var Payment $payment */
                    $payment = $this->paymentRepository->create([
                        'booking_id' => $bookingId,
                        'idempotency_key' => $idempotencyKey,
                        'amount' => $fixedAmount,
                        'method' => $method,
                        'status' => PaymentStatus::PROCESSING,
                        'expires_at' => $expiresAt,
                    ]);
                }

                // Generate gateway checkout URL (not stored in payments table)
                $gateway = $this->gatewayFactory->make($method);
                $checkoutUrl = $gateway->generatePaymentUrl($payment);
                if ($method === PaymentMethod::STRIPE->value) {
                    $sessionId = basename((string) parse_url($checkoutUrl, PHP_URL_PATH));
                    if (!str_starts_with($sessionId, 'cs_')) {
                        throw new BusinessRuleViolationException('Stripe Checkout Session reference is missing');
                    }
                    $payment = $this->paymentRepository->update($payment, [
                        'provider_transaction_id' => $sessionId,
                    ]);
                }

                // Log transaction audit linking saga_id and booking_id
                $this->paymentRepository->logTransaction([
                    'payment_id' => $payment->id,
                    'type' => TransactionType::PAYMENT->value,
                    'amount' => $fixedAmount,
                    'status' => TransactionStatus::PENDING->value,
                    'provider_transaction_id' => null,
                    'raw_response' => [
                        'sagaId' => $sagaId,
                        'bookingId' => $bookingId,
                        'checkoutUrl' => $checkoutUrl,
                        'action' => 'PAYMENT_SESSION_CREATED',
                    ],
                ]);

                // Record PaymentInitiated outbox event so Booking Saga receives paymentId immediately
                $this->outboxService->recordPaymentInitiated($payment, $checkoutUrl, $sagaId);

                // Format create-payment response
                $responseData = $this->formatCreatePaymentResponse($payment, $checkoutUrl);

                // Store completed response and saga mapping in Idempotency cache for atomic replay
                $this->idempotencyRepository->set("payment:saga:{$payment->id}", ['sagaId' => $sagaId], $idempotencyTtl);
                $this->idempotencyRepository->set($idempotencyKey, [
                    'status' => 'COMPLETED',
                    'fingerprint' => $currentFingerprint,
                    'paymentId' => $payment->id,
                    'sagaId' => $sagaId,
                    'bookingId' => $bookingId,
                    'data' => $responseData,
                ], $idempotencyTtl);

                return $responseData;
            });

            $this->outboxService->flushPendingAfterCommit();

            return $responseData;
        } catch (\Throwable $e) {
            if ($acquired) {
                $this->idempotencyRepository->delete($idempotencyKey);
            }
            throw $e;
        }
    }

    /**
     * Get payment by ID with fail-closed ownership check
     */
    public function getPaymentById(string $paymentId, ?string $userId = null, array $roles = []): Payment
    {
        $payment = $this->paymentRepository->findById($paymentId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment with ID {$paymentId} not found");
        }

        // Ownership verification (Fail-closed)
        $this->verifyPaymentOwnership($payment, $userId, $roles);

        // Auto-check expiration if still processing (transition to CANCELLED per SRS)
        if ($payment->isProcessing() && $payment->isExpired()) {
            $sagaId = $this->resolveSagaId($payment);
            DB::transaction(function () use (&$payment, $sagaId) {
                $payment = $this->paymentRepository->update($payment, [
                    'status' => PaymentStatus::CANCELLED,
                    'updated_at' => now(),
                ]);

                $this->paymentRepository->logTransaction([
                    'payment_id' => $payment->id,
                    'type' => TransactionType::PAYMENT->value,
                    'amount' => $payment->amount,
                    'status' => TransactionStatus::FAILED->value,
                    'provider_transaction_id' => $payment->provider_transaction_id,
                    'raw_response' => [
                        'action' => 'PAYMENT_EXPIRED',
                        'sagaId' => $sagaId,
                        'bookingId' => (string) $payment->booking_id,
                        'reason' => 'Payment TTL expired upon query',
                    ],
                ]);

                $this->outboxService->recordPaymentExpired($payment, $sagaId);
            });

            $this->outboxService->flushPendingAfterCommit();
        }

        return $payment;
    }

    /**
     * Get payment by Booking ID with fail-closed ownership check
     */
    public function getPaymentByBookingId(string $bookingId, ?string $userId = null, array $roles = []): Payment
    {
        // Ownership verification on booking (Fail-closed)
        if ($userId && !in_array('ADMIN', $roles, true)) {
            $booking = $this->bookingServiceClient->getBooking($bookingId, $userId);
            if (!$booking || empty($booking['userId']) || $booking['userId'] !== $userId) {
                throw new ForbiddenException("Access denied: booking {$bookingId} does not belong to authenticated user");
            }
        }

        $payment = $this->paymentRepository->findByBookingId($bookingId);
        if (!$payment) {
            throw new ResourceNotFoundException("Payment for booking {$bookingId} not found");
        }

        if ($payment->isProcessing() && $payment->isExpired()) {
            $sagaId = $this->resolveSagaId($payment);
            DB::transaction(function () use (&$payment, $sagaId) {
                $payment = $this->paymentRepository->update($payment, [
                    'status' => PaymentStatus::CANCELLED,
                    'updated_at' => now(),
                ]);

                $this->paymentRepository->logTransaction([
                    'payment_id' => $payment->id,
                    'type' => TransactionType::PAYMENT->value,
                    'amount' => $payment->amount,
                    'status' => TransactionStatus::FAILED->value,
                    'provider_transaction_id' => $payment->provider_transaction_id,
                    'raw_response' => [
                        'action' => 'PAYMENT_EXPIRED',
                        'sagaId' => $sagaId,
                        'bookingId' => (string) $payment->booking_id,
                        'reason' => 'Payment TTL expired upon query',
                    ],
                ]);

                $this->outboxService->recordPaymentExpired($payment, $sagaId);
            });

            $this->outboxService->flushPendingAfterCommit();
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

        // Ownership check (Fail-closed)
        $this->verifyPaymentOwnership($payment, $userId, $roles);

        if ($payment->status !== PaymentStatus::PROCESSING) {
            throw new InvalidStatusTransitionException(
                "Cannot cancel payment with status {$payment->status->value}. Only PROCESSING payments can be cancelled."
            );
        }

        $sagaId = $this->resolveSagaId($payment);

        DB::transaction(function () use (&$payment, $reason, $sagaId) {
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::CANCELLED,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $payment->amount,
                'status' => TransactionStatus::FAILED->value,
                'provider_transaction_id' => $payment->provider_transaction_id,
                'raw_response' => ['action' => 'PAYMENT_CANCELLED', 'reason' => $reason ?? 'Cancelled by passenger'],
            ]);

            $this->outboxService->recordPaymentFailed(
                $payment,
                $reason ?? 'Payment cancelled by passenger',
                'PAYMENT_DECLINED',
                $sagaId
            );
        });

        $this->outboxService->flushPendingAfterCommit();

        return $payment;
    }

    /**
     * Refund completed payment (Full refund, 1 time only, concurrency locked)
     */
    public function refundPayment(string $paymentId, string $reason, ?float $clientAmount = null): array
    {
        $result = DB::transaction(function () use ($paymentId, $reason, $clientAmount) {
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
            try {
                $gatewayResult = $gateway->refund($payment, $fullAmount, $reason);
            } catch (\Throwable $e) {
                $gatewayResult = [
                    'isSuccess' => false,
                    'providerRefundId' => 'REF_' . Str::uuid(),
                    'message' => $e->getMessage(),
                ];
            }

            $isSuccess = (bool) ($gatewayResult['isSuccess'] ?? false);
            $providerRefundId = $gatewayResult['providerRefundId'] ?? ('REF_' . Str::uuid());

            // 5. Unique constraint check on provider_refund_id
            if (Refund::where('provider_refund_id', $providerRefundId)->exists()) {
                throw new BusinessRuleViolationException("Duplicate provider refund reference detected: {$providerRefundId}");
            }

            $existingFailedRefund = Refund::where('payment_id', $payment->id)
                ->where('status', RefundStatus::FAILED)
                ->first();

            // When provider fails: record refund as FAILED, log FAILED transaction, do not transition payment
            if (!$isSuccess) {
                if ($existingFailedRefund) {
                    $existingFailedRefund->update([
                        'reason' => $reason,
                        'provider_refund_id' => $providerRefundId,
                    ]);
                    $refund = $existingFailedRefund;
                } else {
                    $refund = $this->paymentRepository->createRefund($payment, [
                        'amount' => $fullAmount,
                        'reason' => $reason,
                        'status' => RefundStatus::FAILED,
                        'provider_refund_id' => $providerRefundId,
                    ]);
                }

                $this->paymentRepository->logTransaction([
                    'payment_id' => $payment->id,
                    'type' => TransactionType::REFUND->value,
                    'amount' => $fullAmount,
                    'status' => TransactionStatus::FAILED->value,
                    'provider_transaction_id' => $providerRefundId,
                    'raw_response' => [
                        'refundId' => (string) $refund->id,
                        'reason' => $reason,
                        'providerRefundId' => $providerRefundId,
                        'gatewayResult' => $gatewayResult,
                        'error' => $gatewayResult['message'] ?? 'Gateway refund execution failed',
                    ],
                ]);

                return [
                    'isSuccess' => false,
                    'payment' => $payment,
                    'refund' => $refund,
                    'message' => $gatewayResult['message'] ?? 'Payment gateway refund failed',
                ];
            }

            // 6. When provider succeeds: create Refund record with status COMPLETED
            if ($existingFailedRefund) {
                $existingFailedRefund->update([
                    'reason' => $reason,
                    'status' => RefundStatus::COMPLETED,
                    'provider_refund_id' => $providerRefundId,
                ]);
                $refund = $existingFailedRefund;
            } else {
                $refund = $this->paymentRepository->createRefund($payment, [
                    'amount' => $fullAmount,
                    'reason' => $reason,
                    'status' => RefundStatus::COMPLETED,
                    'provider_refund_id' => $providerRefundId,
                ]);
            }

            // 7. Update Payment status to REFUNDED
            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::REFUNDED,
                'updated_at' => now(),
            ]);

            $sagaId = $this->resolveSagaId($payment);

            // 8. Log Transaction Audit
            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::REFUND->value,
                'amount' => $fullAmount,
                'status' => TransactionStatus::SUCCESS->value,
                'provider_transaction_id' => $providerRefundId,
                'raw_response' => [
                    'sagaId' => $sagaId,
                    'bookingId' => (string) $payment->booking_id,
                    'refundId' => (string) $refund->id,
                    'reason' => $reason,
                    'providerRefundId' => $providerRefundId,
                ],
            ]);

            // 9. Record PaymentRefunded domain event in Transactional Outbox
            $this->outboxService->recordPaymentRefunded($payment, $refund, $sagaId);

            return [
                'isSuccess' => true,
                'payment' => $payment,
                'refund' => $refund,
            ];
        });

        $this->outboxService->flushPendingAfterCommit();

        if (!($result['isSuccess'] ?? true)) {
            throw new BusinessRuleViolationException(
                $result['message'] ?? 'Payment gateway refund failed'
            );
        }

        return $result;
    }

    /**
     * Process Webhook / IPN from payment gateway with deduplication, expiration, domain event publishing
     */
    public function processWebhook(string $provider, array $payload): array
    {
        $normalizedProvider = strtolower($provider);
        $allowedProviders = app()->environment('local', 'testing')
            ? ['momo', 'stripe', 'mock']
            : ['momo', 'stripe'];

        if (!in_array($normalizedProvider, $allowedProviders, true)) {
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

        $result = DB::transaction(function () use ($normalizedProvider, $payload, $parsed, $paymentId) {
            /** @var Payment|null $payment */
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->first();
            if (!$payment) {
                throw new ResourceNotFoundException("Payment {$paymentId} not found");
            }

            // 1. Verify provider matches payment method (mock allows any method in local/testing)
            $expectedMethod = strtoupper($normalizedProvider);
            if ($normalizedProvider !== 'mock' && $payment->method->value !== $expectedMethod) {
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
            if ($parsed['isSuccess']) {
                if (empty($providerTxnId) || $providerTxnId === '0') {
                    throw new BusinessRuleViolationException('Callback missing required provider transaction ID');
                }
            } else {
                if (empty($providerTxnId) || $providerTxnId === '0') {
                    $providerTxnId = 'FAILED_' . $payment->id . '_' . time();
                }
            }

            // 3. Deduplication & Late Webhook Handling: check if already finalized
            if (in_array($payment->status, [
                PaymentStatus::COMPLETED,
                PaymentStatus::REFUNDED,
                PaymentStatus::FAILED,
                PaymentStatus::CANCELLED,
            ], true)) {
                $isLateSuccessOnClosed = $parsed['isSuccess']
                    && in_array($payment->status, [PaymentStatus::CANCELLED, PaymentStatus::FAILED], true)
                    && !empty($providerTxnId);

                if ($isLateSuccessOnClosed) {
                    $alreadyLoggedLateTx = PaymentTransaction::where('payment_id', $payment->id)
                        ->where('provider_transaction_id', $providerTxnId)
                        ->exists();

                    if (!$alreadyLoggedLateTx) {
                        $sagaId = $this->resolveSagaId($payment);
                        $this->paymentRepository->logTransaction([
                            'payment_id' => $payment->id,
                            'type' => TransactionType::PAYMENT->value,
                            'amount' => $parsed['amount'] ?? $payment->amount,
                            'status' => TransactionStatus::FAILED->value,
                            'provider_transaction_id' => $providerTxnId,
                            'raw_response' => array_merge(array_diff_key($payload, ['_rawBody' => true, '_stripeSignature' => true]), [
                                'sagaId' => $sagaId,
                                'bookingId' => (string) $payment->booking_id,
                                'lateWebhook' => true,
                                'requiresReconciliation' => true,
                                'status' => 'SUCCESS',
                                'discrepancy' => 'LATE_SUCCESS_WEBHOOK_ON_' . $payment->status->value,
                                'recordedAt' => now()->toIso8601ZuluString(),
                            ]),
                        ]);
                    }
                }

                return [
                    'isSuccess' => $payment->status === PaymentStatus::COMPLETED,
                    'duplicate' => true,
                    'lateWebhook' => $isLateSuccessOnClosed,
                    'payment' => $payment,
                    'message' => 'Payment callback already processed (deduplicated)',
                    'provider' => $payment->method->value,
                    'transactionReference' => $providerTxnId ?? $payment->provider_transaction_id,
                ];
            }

            if ($parsed['isSuccess'] && $providerTxnId) {
                $existingTx = PaymentTransaction::where('provider_transaction_id', $providerTxnId)->first();

                if ($existingTx) {
                    if ($existingTx->payment_id !== $payment->id) {
                        throw new BusinessRuleViolationException(
                            "Provider transaction reference {$providerTxnId} is already associated with another payment"
                        );
                    }

                    return [
                        'isSuccess' => true,
                        'duplicate' => true,
                        'payment' => $payment,
                        'message' => 'Payment callback already processed (deduplicated)',
                        'provider' => $payment->method->value,
                        'transactionReference' => $providerTxnId,
                    ];
                }

                $existingPaymentWithTx = Payment::where('provider_transaction_id', $providerTxnId)
                    ->where('id', '!=', $payment->id)
                    ->first();

                if ($existingPaymentWithTx) {
                    throw new BusinessRuleViolationException(
                        "Provider transaction reference {$providerTxnId} is already associated with payment {$existingPaymentWithTx->id}"
                    );
                }
            }

            // 4. Expiration check (SRS requires transition to CANCELLED and emitting PaymentExpired)
            if ($payment->isExpired() && $payment->isProcessing()) {
                $sagaId = $this->resolveSagaId($payment);
                $payment = $this->paymentRepository->update($payment, [
                    'status' => PaymentStatus::CANCELLED,
                    'updated_at' => now(),
                ]);

                $this->paymentRepository->logTransaction([
                    'payment_id' => $payment->id,
                    'type' => TransactionType::PAYMENT->value,
                    'amount' => $payment->amount,
                    'status' => TransactionStatus::FAILED->value,
                    'provider_transaction_id' => $providerTxnId,
                    'raw_response' => [
                        'error' => 'Payment session expired prior to IPN callback',
                        'lateWebhook' => true,
                        'requiresReconciliation' => (bool) $parsed['isSuccess'],
                        'status' => $parsed['isSuccess'] ? 'SUCCESS' : 'FAILED',
                        'sagaId' => $sagaId,
                        'bookingId' => (string) $payment->booking_id,
                        'payload' => $payload,
                    ],
                ]);

                $this->outboxService->recordPaymentExpired($payment, $sagaId);

                return [
                    'expired' => true,
                    'lateWebhook' => true,
                    'payment' => $payment,
                ];
            }

            // 5. Update payment status & record domain event in transactional outbox
            $newStatus = $parsed['isSuccess'] ? PaymentStatus::COMPLETED : PaymentStatus::FAILED;
            $sagaId = $this->resolveSagaId($payment);

            $payment = $this->paymentRepository->update($payment, [
                'status' => $newStatus,
                'provider_transaction_id' => $providerTxnId,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $parsed['amount'] ?? $payment->amount,
                'status' => $parsed['isSuccess'] ? TransactionStatus::SUCCESS->value : TransactionStatus::FAILED->value,
                'provider_transaction_id' => $providerTxnId,
                'raw_response' => array_merge(array_diff_key($payload, ['_rawBody' => true, '_stripeSignature' => true]), [
                    'sagaId' => $sagaId,
                    'bookingId' => (string) $payment->booking_id,
                ]),
            ]);

            // Record domain events in transactional outbox (published strictly after DB commit)
            if ($parsed['isSuccess']) {
                $this->outboxService->recordPaymentCompleted($payment, (string) $providerTxnId, $sagaId);
            } else {
                $this->outboxService->recordPaymentFailed($payment, $parsed['message'] ?? 'Payment callback reported failure', 'PAYMENT_DECLINED', $sagaId);
            }

            return [
                'isSuccess' => $parsed['isSuccess'],
                'payment' => $payment,
                'message' => $parsed['message'],
                'provider' => $payment->method->value,
                'transactionReference' => $providerTxnId,
            ];
        });

        // Dispatch recorded outbox events only AFTER the DB transaction has committed
        $this->outboxService->flushPendingAfterCommit();

        if (!empty($result['expired'])) {
            throw new BusinessRuleViolationException("Payment session {$paymentId} has expired");
        }

        return $result;
    }

    /**
     * Resolve associated sagaId for payment from Redis or previous transaction audit
     */
    public function resolveSagaId(Payment $payment): string
    {
        try {
            $cachedSaga = $this->idempotencyRepository->get("payment:saga:{$payment->id}");
            if ($cachedSaga && !empty($cachedSaga['sagaId'])) {
                return (string) $cachedSaga['sagaId'];
            }
        } catch (\Throwable $e) {
            // Ignore Redis connectivity issues
        }

        $initTx = $payment->transactions()
            ->whereNotNull('raw_response')
            ->orderBy('created_at', 'asc')
            ->get()
            ->first(fn ($tx) => !empty($tx->raw_response['sagaId']));

        if ($initTx && !empty($initTx->raw_response['sagaId'])) {
            return (string) $initTx->raw_response['sagaId'];
        }

        $booking = $this->bookingServiceClient->getBooking((string) $payment->booking_id);
        if (!empty($booking['sagaId']) && Str::isUuid((string) $booking['sagaId'])) {
            $resolved = (string) $booking['sagaId'];
            try {
                $ttl = (int) config('payment.idempotency_ttl_seconds', 86400);
                $this->idempotencyRepository->set("payment:saga:{$payment->id}", ['sagaId' => $resolved], $ttl);
            } catch (\Throwable $e) {
                // Ignore Redis connectivity issues
            }
            return $resolved;
        }

        return (string) $payment->booking_id;
    }

    /**
     * Fail-closed check if payment belongs to authenticated user
     */
    protected function verifyPaymentOwnership(Payment $payment, ?string $userId, array $roles): void
    {
        if ($userId && !in_array('ADMIN', $roles, true)) {
            $booking = $this->bookingServiceClient->getBooking((string) $payment->booking_id, $userId);
            if (!$booking || empty($booking['userId']) || $booking['userId'] !== $userId) {
                throw new ForbiddenException("Access denied: payment {$payment->id} does not belong to authenticated user");
            }
        }
    }

    /**
     * Format create-payment response separated from Payment model/database resource matching APIs.md Section 6.1
     */
    public function formatCreatePaymentResponse(Payment $payment, string $checkoutUrl = ''): array
    {
        return [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'method' => $payment->method->value,
            'status' => $payment->status->value,
            'checkoutUrl' => $checkoutUrl,
            'expiresAt' => $payment->expires_at ? $payment->expires_at->toIso8601ZuluString() : null,
        ];
    }
}
