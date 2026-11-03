<?php

namespace App\Services\Payment;

use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\InvalidStatusTransitionException;
use App\Exceptions\ResourceNotFoundException;
use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Models\Refund;
use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Event\OutboxService;
use App\Services\Payment\Gateways\GatewayFactory;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class RefundHandler
{
    public function __construct(
        protected PaymentRepositoryInterface $paymentRepository,
        protected IdempotencyRepositoryInterface $idempotencyRepository,
        protected GatewayFactory $gatewayFactory,
        protected OutboxService $outboxService
    ) {}

    /**
     * Handle Saga compensation commands (RefundPaymentCommand or CancelPaymentCommand) from RabbitMQ.
     */
    public function handle(array $command): array
    {
        $eventType = (string) ($command['eventType'] ?? '');

        if ($eventType === 'RefundPaymentCommand') {
            return $this->handleRefundCommand($command);
        }

        if ($eventType === 'CancelPaymentCommand') {
            return $this->handleCancelCommand($command);
        }

        throw new BusinessRuleViolationException(
            "Unsupported compensation command eventType: '{$eventType}'. Expected 'RefundPaymentCommand' or 'CancelPaymentCommand'"
        );
    }

    /**
     * Handle RefundPaymentCommand from Saga Orchestrator.
     *
     * Schema: shared/contracts/events/saga-messages.json#/$defs/RefundPaymentCommand
     * Payload: { paymentId: UUID, bookingId: UUID, reason: string }
     */
    public function handleRefundCommand(array $command): array
    {
        $this->validateEnvelope($command, 'RefundPaymentCommand');

        $commandId = (string) $command['commandId'];
        $sagaId = (string) $command['sagaId'];
        $correlationId = (string) $command['correlationId'];
        $payload = (array) $command['payload'];

        $this->validateCompensationPayload($payload);

        $bookingId = (string) $payload['bookingId'];
        $paymentId = !empty($payload['paymentId']) ? (string) $payload['paymentId'] : null;
        $reason = substr(trim((string) $payload['reason']), 0, 255);
        $requestedAmount = isset($payload['amount']) && $payload['amount'] !== '' && $payload['amount'] !== null
            ? round((float) $payload['amount'], 2)
            : null;

        $payment = $this->resolvePayment($paymentId, $bookingId);
        $idempotencyKey = "saga-refund:{$sagaId}:{$payment->id}";

        // Check Redis idempotency cache first
        $cached = $this->idempotencyRepository->get($idempotencyKey);
        if ($cached && ($cached['status'] ?? '') === 'COMPLETED') {
            $freshPayment = $this->paymentRepository->findById((string) $payment->id);
            if ($freshPayment && $freshPayment->status === PaymentStatus::REFUNDED) {
                $existingRefund = $this->findCompletedRefund($freshPayment);
                if ($existingRefund) {
                    $this->ensurePaymentRefundedOutboxEvent($freshPayment, $existingRefund, $sagaId, $correlationId, $commandId);
                    return $this->buildRefundResult($freshPayment, $existingRefund, $sagaId, $bookingId, true);
                }
            }
        }

        // Check DB idempotency if already REFUNDED
        if ($payment->status === PaymentStatus::REFUNDED) {
            $existingRefund = $this->findCompletedRefund($payment);
            if ($existingRefund) {
                $this->ensurePaymentRefundedOutboxEvent($payment, $existingRefund, $sagaId, $correlationId, $commandId);
                return $this->buildRefundResult($payment, $existingRefund, $sagaId, $bookingId, true);
            }
        }

        $result = $this->executeRefund(
            (string) $payment->id,
            [
                'reason' => $reason,
                'amount' => $requestedAmount,
            ],
            $sagaId,
            $correlationId,
            $commandId,
            'REFUND_PAYMENT_COMMAND'
        );

        /** @var Payment $refundedPayment */
        $refundedPayment = $result['payment'];
        /** @var Refund $refundRecord */
        $refundRecord = $result['refund'];
        $isDuplicate = (bool) ($result['isDuplicate'] ?? false);

        return $this->buildRefundResult($refundedPayment, $refundRecord, $sagaId, $bookingId, $isDuplicate);
    }

    /**
     * Handle CancelPaymentCommand from Saga Orchestrator.
     *
     * Schema: shared/contracts/events/saga-messages.json#/$defs/CancelPaymentCommand
     * Payload: { paymentId: UUID, bookingId: UUID, reason: string }
     *
     * - If payment is PROCESSING: transitions to CANCELLED and emits PaymentFailed.
     * - If payment is already CANCELLED or FAILED: returns idempotent success.
     * - If payment is COMPLETED or REFUNDED: executes refund compensation and emits PaymentRefunded.
     */
    public function handleCancelCommand(array $command): array
    {
        $this->validateEnvelope($command, 'CancelPaymentCommand');

        $commandId = (string) $command['commandId'];
        $sagaId = (string) $command['sagaId'];
        $correlationId = (string) $command['correlationId'];
        $payload = (array) $command['payload'];

        $this->validateCompensationPayload($payload);

        $bookingId = (string) $payload['bookingId'];
        $paymentId = !empty($payload['paymentId']) ? (string) $payload['paymentId'] : null;
        $reason = substr(trim((string) $payload['reason']), 0, 255);

        $payment = $this->resolvePayment($paymentId, $bookingId);

        // If payment was already COMPLETED (or REFUNDED), compensate via gateway refund and emit PaymentRefunded
        if (in_array($payment->status, [PaymentStatus::COMPLETED, PaymentStatus::REFUNDED], true)) {
            if ($payment->status === PaymentStatus::REFUNDED) {
                $existingRefund = $this->findCompletedRefund($payment);
                if ($existingRefund) {
                    $this->ensurePaymentRefundedOutboxEvent($payment, $existingRefund, $sagaId, $correlationId, $commandId);
                    return $this->buildRefundResult($payment, $existingRefund, $sagaId, $bookingId, true);
                }
            }

            $refundResult = $this->executeRefund(
                (string) $payment->id,
                ['reason' => $reason],
                $sagaId,
                $correlationId,
                $commandId,
                'CANCEL_PAYMENT_COMMAND_REFUND'
            );

            return $this->buildRefundResult(
                $refundResult['payment'],
                $refundResult['refund'],
                $sagaId,
                $bookingId,
                (bool) ($refundResult['isDuplicate'] ?? false)
            );
        }

        $idempotencyKey = "saga-cancel:{$sagaId}:{$payment->id}";
        $idempotencyTtl = (int) config('payment.idempotency_ttl', 86400);

        $result = DB::transaction(function () use (
            $payment,
            $bookingId,
            $sagaId,
            $correlationId,
            $commandId,
            $reason,
            $idempotencyKey,
            $idempotencyTtl
        ) {
            /** @var Payment|null $lockedPayment */
            $lockedPayment = Payment::where('id', $payment->id)->lockForUpdate()->first();
            if (!$lockedPayment) {
                throw new ResourceNotFoundException("Payment {$payment->id} not found");
            }

            if (in_array($lockedPayment->status, [PaymentStatus::CANCELLED, PaymentStatus::FAILED], true)) {
                return [
                    'success' => true,
                    'isDuplicate' => true,
                    'idempotent' => true,
                    'sagaId' => $sagaId,
                    'bookingId' => $bookingId,
                    'paymentId' => (string) $lockedPayment->id,
                    'status' => $lockedPayment->status->value,
                    'reason' => $reason,
                    'payment' => $lockedPayment,
                ];
            }

            if ($lockedPayment->status !== PaymentStatus::PROCESSING) {
                throw new InvalidStatusTransitionException(
                    "Cannot cancel payment in {$lockedPayment->status->value} status"
                );
            }

            $lockedPayment = $this->paymentRepository->update($lockedPayment, [
                'status' => PaymentStatus::CANCELLED,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $lockedPayment->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $lockedPayment->amount,
                'status' => TransactionStatus::FAILED->value,
                'provider_transaction_id' => null,
                'raw_response' => [
                    'sagaId' => $sagaId,
                    'bookingId' => $bookingId,
                    'commandId' => $commandId,
                    'correlationId' => $correlationId,
                    'reason' => $reason,
                    'action' => 'CANCEL_PAYMENT_COMMAND',
                    'cancelledAt' => now()->toIso8601ZuluString(),
                ],
            ]);

            $this->outboxService->recordPaymentFailed(
                $lockedPayment,
                $reason,
                'PAYMENT_DECLINED',
                $sagaId,
                $correlationId,
                $commandId
            );

            $this->idempotencyRepository->set($idempotencyKey, [
                'status' => 'CANCELLED',
                'paymentId' => (string) $lockedPayment->id,
                'sagaId' => $sagaId,
                'bookingId' => $bookingId,
                'cancelledAt' => now()->toIso8601ZuluString(),
            ], $idempotencyTtl);

            return [
                'success' => true,
                'isDuplicate' => false,
                'idempotent' => false,
                'sagaId' => $sagaId,
                'bookingId' => $bookingId,
                'paymentId' => (string) $lockedPayment->id,
                'status' => $lockedPayment->status->value,
                'reason' => $reason,
                'payment' => $lockedPayment,
            ];
        });

        $this->outboxService->flushPendingAfterCommit();

        Log::info('Processed CancelPaymentCommand', [
            'commandId' => $commandId,
            'sagaId' => $sagaId,
            'bookingId' => $bookingId,
            'paymentId' => $result['paymentId'],
            'status' => $result['status'],
            'isDuplicate' => $result['isDuplicate'],
        ]);

        return $result;
    }

    /**
     * Execute full refund against the payment gateway, persist Refund & PaymentTransaction records,
     * transition Payment to REFUNDED, and emit PaymentRefunded via OutboxService.
     */
    public function executeRefund(
        string $paymentId,
        array $data,
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null,
        string $action = 'REFUND_PAYMENT',
        bool $allowIdempotentOnRefunded = false
    ): array {
        if (!Str::isUuid($paymentId)) {
            throw new ResourceNotFoundException("Payment {$paymentId} not found");
        }

        $reason = substr(trim((string) ($data['reason'] ?? 'SAGA_COMPENSATION')), 0, 255);
        if ($reason === '') {
            $reason = 'SAGA_COMPENSATION';
        }

        $clientAmount = isset($data['amount']) && $data['amount'] !== null && $data['amount'] !== ''
            ? round((float) $data['amount'], 2)
            : null;

        $result = DB::transaction(function () use (
            $paymentId,
            $reason,
            $clientAmount,
            $sagaId,
            $correlationId,
            $causationId,
            $action,
            $allowIdempotentOnRefunded
        ) {
            /** @var Payment|null $payment */
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->first();
            if (!$payment) {
                throw new ResourceNotFoundException("Payment {$paymentId} not found");
            }

            $resolvedSagaId = $sagaId ?? $this->resolveSagaId($payment);

            // Handle already-refunded payment
            if ($payment->status === PaymentStatus::REFUNDED) {
                if ($allowIdempotentOnRefunded || str_contains($action, 'COMMAND')) {
                    $existingRefund = $this->findCompletedRefund($payment);
                    if ($existingRefund) {
                        $this->ensurePaymentRefundedOutboxEvent($payment, $existingRefund, $resolvedSagaId, $correlationId, $causationId);
                        return [
                            'isSuccess' => true,
                            'isDuplicate' => true,
                            'payment' => $payment,
                            'refund' => $existingRefund,
                        ];
                    }
                }
                throw new InvalidStatusTransitionException("Payment {$paymentId} has already been refunded");
            }

            if ($payment->status !== PaymentStatus::COMPLETED) {
                throw new InvalidStatusTransitionException(
                    "Cannot refund payment with status {$payment->status->value}. Only COMPLETED payments can be refunded."
                );
            }

            // Always use authoritative full amount from Payment record (never trust client amount)
            $fullAmount = round((float) $payment->amount, 2);
            if ($clientAmount !== null && abs($clientAmount - $fullAmount) > 0.01) {
                throw new BusinessRuleViolationException(
                    "Partial refund is not allowed. Full refund of {$fullAmount} is required."
                );
            }

            // Call payment gateway Refund API (VNPay / MoMo / BankTransfer / Mock)
            $gateway = $this->gatewayFactory->make($payment->method->value);
            try {
                $gatewayResult = $gateway->refund($payment, $fullAmount, $reason);
            } catch (Throwable $e) {
                $gatewayResult = [
                    'isSuccess' => false,
                    'providerRefundId' => 'REF_' . Str::uuid(),
                    'message' => $e->getMessage(),
                ];
            }

            $isSuccess = (bool) ($gatewayResult['isSuccess'] ?? false);
            $providerRefundId = (string) ($gatewayResult['providerRefundId'] ?? ('REF_' . Str::uuid()));

            if (Refund::where('provider_refund_id', $providerRefundId)->exists()) {
                throw new BusinessRuleViolationException("Duplicate provider refund reference detected: {$providerRefundId}");
            }

            $existingFailedRefund = Refund::where('payment_id', $payment->id)
                ->where('status', RefundStatus::FAILED)
                ->first();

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
                        'sagaId' => $resolvedSagaId,
                        'bookingId' => (string) $payment->booking_id,
                        'commandId' => $causationId,
                        'correlationId' => $correlationId,
                        'refundId' => (string) $refund->id,
                        'reason' => $reason,
                        'providerRefundId' => $providerRefundId,
                        'action' => $action,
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

            if ($existingFailedRefund) {
                $existingFailedRefund->update([
                    'reason' => $reason,
                    'status' => RefundStatus::COMPLETED,
                    'provider_refund_id' => $providerRefundId,
                ]);
                $refund = $existingFailedRefund->fresh();
            } else {
                $refund = $this->paymentRepository->createRefund($payment, [
                    'amount' => $fullAmount,
                    'reason' => $reason,
                    'status' => RefundStatus::COMPLETED,
                    'provider_refund_id' => $providerRefundId,
                ]);
            }

            $payment = $this->paymentRepository->update($payment, [
                'status' => PaymentStatus::REFUNDED,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $payment->id,
                'type' => TransactionType::REFUND->value,
                'amount' => $fullAmount,
                'status' => TransactionStatus::SUCCESS->value,
                'provider_transaction_id' => $providerRefundId,
                'raw_response' => [
                    'sagaId' => $resolvedSagaId,
                    'bookingId' => (string) $payment->booking_id,
                    'commandId' => $causationId,
                    'correlationId' => $correlationId,
                    'refundId' => (string) $refund->id,
                    'reason' => $reason,
                    'providerRefundId' => $providerRefundId,
                    'action' => $action,
                ],
            ]);

            // Record PaymentRefunded domain event in Transactional Outbox
            $this->outboxService->recordPaymentRefunded(
                $payment,
                $refund,
                $resolvedSagaId,
                $correlationId,
                $causationId
            );

            $idempotencyTtl = (int) config('payment.idempotency_ttl', 86400);
            $this->idempotencyRepository->set("saga-refund:{$resolvedSagaId}:{$payment->id}", [
                'status' => 'COMPLETED',
                'paymentId' => (string) $payment->id,
                'refundId' => (string) $refund->id,
                'providerRefundId' => $providerRefundId,
                'sagaId' => $resolvedSagaId,
                'bookingId' => (string) $payment->booking_id,
                'refundedAt' => now()->toIso8601ZuluString(),
            ], $idempotencyTtl);

            return [
                'isSuccess' => true,
                'isDuplicate' => false,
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
     * Resolve Payment by paymentId (primary) or bookingId (fallback), enforcing bookingId ownership match.
     */
    protected function resolvePayment(?string $paymentId, string $bookingId): Payment
    {
        $payment = null;
        if ($paymentId !== null && $paymentId !== '') {
            $payment = $this->paymentRepository->findById($paymentId);
        }

        if (!$payment) {
            $payment = $this->paymentRepository->findByBookingId($bookingId);
        }

        if (!$payment) {
            throw new ResourceNotFoundException(
                "Payment session not found for bookingId={$bookingId}" . ($paymentId ? ", paymentId={$paymentId}" : '')
            );
        }

        if ((string) $payment->booking_id !== $bookingId) {
            throw new BusinessRuleViolationException(
                "Security violation: payment {$payment->id} does not belong to booking {$bookingId}"
            );
        }

        return $payment;
    }

    protected function findCompletedRefund(Payment $payment): ?Refund
    {
        return Refund::where('payment_id', $payment->id)
            ->whereIn('status', [RefundStatus::COMPLETED->value, RefundStatus::REFUNDED->value])
            ->latest()
            ->first();
    }

    protected function ensurePaymentRefundedOutboxEvent(
        Payment $payment,
        Refund $refund,
        string $sagaId,
        ?string $correlationId = null,
        ?string $causationId = null
    ): void {
        $exists = OutboxEvent::where('aggregate_id', $payment->id)
            ->where('event_type', 'PaymentRefunded')
            ->exists();

        if (!$exists) {
            $this->outboxService->recordPaymentRefunded($payment, $refund, $sagaId, $correlationId, $causationId);
            $this->outboxService->flushPendingAfterCommit();
        }
    }

    protected function resolveSagaId(Payment $payment): string
    {
        try {
            $cachedSaga = $this->idempotencyRepository->get("payment:saga:{$payment->id}");
            if ($cachedSaga && !empty($cachedSaga['sagaId'])) {
                return (string) $cachedSaga['sagaId'];
            }
        } catch (Throwable) {
            // Ignore Redis errors
        }

        $initTx = $payment->transactions()
            ->whereNotNull('raw_response')
            ->orderBy('created_at', 'asc')
            ->first();

        if ($initTx && !empty($initTx->raw_response['sagaId'])) {
            return (string) $initTx->raw_response['sagaId'];
        }

        return (string) $payment->booking_id;
    }

    protected function validateEnvelope(array $command, string $expectedEventType): void
    {
        $requiredFields = ['commandId', 'eventType', 'sagaId', 'correlationId', 'payload'];
        foreach ($requiredFields as $field) {
            if (!isset($command[$field]) || $command[$field] === '') {
                throw new BusinessRuleViolationException("Missing required envelope field: {$field}");
            }
        }

        if ($command['eventType'] !== $expectedEventType) {
            throw new BusinessRuleViolationException(
                "Invalid command eventType: '{$command['eventType']}'. Expected '{$expectedEventType}'"
            );
        }

        foreach (['commandId', 'sagaId', 'correlationId'] as $uuidField) {
            if (!Str::isUuid((string) $command[$uuidField])) {
                throw new BusinessRuleViolationException("Envelope field '{$uuidField}' must be a valid UUID");
            }
        }

        if (!is_array($command['payload'])) {
            throw new BusinessRuleViolationException("Envelope 'payload' must be a JSON object");
        }
    }

    protected function validateCompensationPayload(array $payload): void
    {
        if (empty($payload['bookingId']) || !Str::isUuid((string) $payload['bookingId'])) {
            throw new BusinessRuleViolationException("Payload field 'bookingId' is required and must be a valid UUID");
        }

        if (isset($payload['paymentId']) && $payload['paymentId'] !== '' && $payload['paymentId'] !== null) {
            if (!Str::isUuid((string) $payload['paymentId'])) {
                throw new BusinessRuleViolationException("Payload field 'paymentId' must be a valid UUID");
            }
        }

        $reason = isset($payload['reason']) ? trim((string) $payload['reason']) : '';
        if ($reason === '') {
            throw new BusinessRuleViolationException("Payload field 'reason' is required and cannot be empty");
        }
    }

    protected function buildRefundResult(
        Payment $payment,
        Refund $refund,
        string $sagaId,
        string $bookingId,
        bool $isDuplicate
    ): array {
        return [
            'success' => true,
            'isDuplicate' => $isDuplicate,
            'idempotent' => $isDuplicate,
            'sagaId' => $sagaId,
            'bookingId' => $bookingId,
            'paymentId' => (string) $payment->id,
            'payment_id' => (string) $payment->id,
            'refundId' => (string) $refund->id,
            'refund_id' => (string) $refund->id,
            'amount' => number_format((float) $refund->amount, 2, '.', ''),
            'reason' => (string) $refund->reason,
            'status' => $payment->status->value,
            'refundStatus' => $refund->status->value,
            'providerRefundId' => (string) $refund->provider_refund_id,
            'refundReference' => (string) $refund->provider_refund_id,
            'payment' => $payment,
            'refund' => $refund,
        ];
    }
}

