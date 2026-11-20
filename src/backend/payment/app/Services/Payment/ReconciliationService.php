<?php

namespace App\Services\Payment;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Refund;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Event\OutboxService;
use App\Services\Payment\Gateways\GatewayFactory;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Payment Reconciliation & Financial Cashflow Reporting Service (Sprint 8).
 *
 * Reconciles records between the Payment Database (payments, payment_transactions, refunds)
 * and third-party payment gateways (VNPay, MoMo, Bank Transfer, Mock), resolving missed IPNs,
 * auto-refunding late payments on cancelled/expired bookings (RSK-05), and generating
 * administrative cashflow summaries.
 */
class ReconciliationService
{
    public function __construct(
        protected PaymentRepositoryInterface $paymentRepository,
        protected GatewayFactory $gatewayFactory,
        protected OutboxService $outboxService,
        protected PaymentService $paymentService
    ) {}

    /**
     * Execute payment reconciliation between Payment DB and Payment Gateways.
     *
     * Supports:
     * 1. Batch settlement reconciliation via $options['providerRecords']
     * 2. Active gateway polling via PaymentGatewayInterface::queryTransaction()
     *
     * @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    public function reconcile(array $options = []): array
    {
        $autoResolve = (bool) ($options['autoResolve'] ?? true);
        $completeExpired = (bool) ($options['completeExpired'] ?? false);
        $providerRecords = isset($options['providerRecords']) && is_array($options['providerRecords'])
            ? $options['providerRecords']
            : null;

        if ($providerRecords !== null) {
            return $this->reconcileWithProviderRecords($providerRecords, $autoResolve, $completeExpired);
        }

        $staleMinutes = max(0, (int) ($options['staleMinutes'] ?? 0));
        $limit = max(1, min(500, (int) ($options['limit'] ?? 100)));
        $paymentIds = isset($options['paymentIds']) && is_array($options['paymentIds'])
            ? array_values(array_filter($options['paymentIds'], fn ($id) => is_string($id) && Str::isUuid($id)))
            : [];

        $query = Payment::query()->orderBy('created_at', 'asc');

        if (!empty($paymentIds)) {
            $query->whereIn('id', $paymentIds);
        } else {
            $query->where(function ($q) use ($staleMinutes) {
                $q->where('status', PaymentStatus::PROCESSING->value);
                if ($staleMinutes > 0) {
                    $q->where('created_at', '<=', now()->subMinutes($staleMinutes));
                }
            })->orWhereIn('status', [
                PaymentStatus::CANCELLED->value,
                PaymentStatus::FAILED->value,
                PaymentStatus::COMPLETED->value,
            ]);
        }

        $payments = $query->limit($limit)->get();

        $summary = [
            'checkedCount' => 0,
            'matchedCount' => 0,
            'recoveredCompletedCount' => 0,
            'compensatedRefundedCount' => 0,
            'syncedFailedCount' => 0,
            'discrepancyCount' => 0,
            'items' => [],
            'discrepancies' => [],
            'reconciledAt' => now()->toIso8601ZuluString(),
        ];

        $reportedProviderFailures = [];

        foreach ($payments as $payment) {
            $summary['checkedCount']++;
            try {
                $gateway = $this->gatewayFactory->make($payment->method->value);
                $gatewayState = $gateway->queryTransaction($payment);
            } catch (\Throwable $failure) {
                $discrepancy = [
                    'paymentId' => (string) $payment->id,
                    'providerTransactionId' => $payment->provider_transaction_id,
                    'amount' => number_format((float) $payment->amount, 2, '.', ''),
                    'outcome' => 'PROVIDER_UNAVAILABLE',
                    'discrepancyType' => 'PROVIDER_UNAVAILABLE',
                    'message' => 'Payment provider could not be queried during reconciliation',
                ];

                $summary['discrepancyCount']++;
                $summary['items'][] = $discrepancy;
                $summary['discrepancies'][] = $discrepancy;

                $failureKey = $payment->method->value . '|' . $failure::class;
                if (!isset($reportedProviderFailures[$failureKey])) {
                    Log::warning('Payment reconciliation provider query failed; subsequent matching failures in this run are suppressed', [
                        'paymentId' => (string) $payment->id,
                        'provider' => $payment->method->value,
                        'failureType' => $failure::class,
                    ]);
                    $reportedProviderFailures[$failureKey] = true;
                }

                continue;
            }

            // Also check if a late webhook with status=SUCCESS was recorded in payment_transactions
            $lateSuccessTx = $this->findLateSuccessTransaction($payment);
            if ($lateSuccessTx && !$gatewayState['isSuccess']) {
                $gatewayState['found'] = true;
                $gatewayState['status'] = 'COMPLETED';
                $gatewayState['isSuccess'] = true;
                $gatewayState['providerTransactionId'] = $lateSuccessTx->provider_transaction_id;
                $gatewayState['amount'] = (float) $lateSuccessTx->amount;
            }

            $itemResult = $this->reconcileSinglePayment(
                $payment,
                $gatewayState,
                $autoResolve,
                $completeExpired
            );

            $summary['items'][] = $itemResult;
            $this->accumulateOutcome($summary, $itemResult);
        }

        return $summary;
    }

    /**
     * Reconcile a batch of provider settlement records against the Payment DB.
     *
     * @param array<int, array<string, mixed>> $providerRecords
     * @return array<string, mixed>
     */
    public function reconcileWithProviderRecords(
        array $providerRecords,
        bool $autoResolve = true,
        bool $completeExpired = false
    ): array {
        $summary = [
            'checkedCount' => 0,
            'matchedCount' => 0,
            'recoveredCompletedCount' => 0,
            'compensatedRefundedCount' => 0,
            'syncedFailedCount' => 0,
            'discrepancyCount' => 0,
            'missingInDbCount' => 0,
            'items' => [],
            'discrepancies' => [],
            'reconciledAt' => now()->toIso8601ZuluString(),
        ];

        foreach ($providerRecords as $record) {
            $summary['checkedCount']++;
            $paymentId = (string) ($record['paymentId'] ?? $record['orderId'] ?? $record['vnp_TxnRef'] ?? '');
            $providerTxnId = isset($record['providerTransactionId']) || isset($record['transactionReference'])
                ? (string) ($record['providerTransactionId'] ?? $record['transactionReference'])
                : null;
            $rawStatus = strtoupper((string) ($record['status'] ?? 'COMPLETED'));
            $isSuccess = in_array($rawStatus, ['SUCCESS', 'COMPLETED', '00', '0'], true);
            $amount = isset($record['amount']) ? (float) $record['amount'] : null;

            $payment = Str::isUuid($paymentId) ? Payment::find($paymentId) : null;
            if (!$payment && $providerTxnId) {
                $payment = Payment::where('provider_transaction_id', $providerTxnId)->first();
            }

            if (!$payment) {
                $discrepancy = [
                    'paymentId' => $paymentId ?: null,
                    'providerTransactionId' => $providerTxnId,
                    'amount' => $amount !== null ? number_format($amount, 2, '.', '') : null,
                    'outcome' => 'MISSING_IN_DB',
                    'discrepancyType' => 'MISSING_IN_DB',
                    'message' => 'Transaction exists at payment gateway but not found in Payment DB',
                ];
                $summary['missingInDbCount']++;
                $summary['discrepancyCount']++;
                $summary['items'][] = $discrepancy;
                $summary['discrepancies'][] = $discrepancy;
                continue;
            }

            $gatewayState = [
                'found' => true,
                'status' => $isSuccess ? 'COMPLETED' : ($rawStatus === 'PROCESSING' ? 'PROCESSING' : 'FAILED'),
                'isSuccess' => $isSuccess,
                'providerTransactionId' => $providerTxnId ?: $payment->provider_transaction_id,
                'amount' => $amount ?? (float) $payment->amount,
                'message' => 'Provider settlement batch record',
                'rawResponse' => $record,
            ];

            $itemResult = $this->reconcileSinglePayment(
                $payment,
                $gatewayState,
                $autoResolve,
                $completeExpired
            );

            $summary['items'][] = $itemResult;
            $this->accumulateOutcome($summary, $itemResult);
        }

        return $summary;
    }

    /**
     * Reconcile a single Payment model against normalized gateway transaction state.
     *
     * @param array<string, mixed> $gatewayState
     * @return array<string, mixed>
     */
    protected function reconcileSinglePayment(
        Payment $payment,
        array $gatewayState,
        bool $autoResolve,
        bool $completeExpired
    ): array {
        $dbStatus = $payment->status;
        $gatewayStatus = strtoupper((string) ($gatewayState['status'] ?? 'UNKNOWN'));
        $gatewaySuccess = (bool) ($gatewayState['isSuccess'] ?? false);
        $gatewayAmount = isset($gatewayState['amount']) && $gatewayState['amount'] !== null
            ? (float) $gatewayState['amount']
            : (float) $payment->amount;
        $providerTxnId = !empty($gatewayState['providerTransactionId'])
            ? (string) $gatewayState['providerTransactionId']
            : ($payment->provider_transaction_id ?? ('RECON_TX_' . $payment->id));

        // 1. Check amount mismatch first if gateway reported an amount
        if (($gatewayState['found'] ?? false) && abs($gatewayAmount - (float) $payment->amount) > 0.01) {
            return [
                'paymentId' => (string) $payment->id,
                'bookingId' => (string) $payment->booking_id,
                'dbStatus' => $dbStatus->value,
                'gatewayStatus' => $gatewayStatus,
                'dbAmount' => number_format((float) $payment->amount, 2, '.', ''),
                'gatewayAmount' => number_format($gatewayAmount, 2, '.', ''),
                'providerTransactionId' => $providerTxnId,
                'outcome' => 'AMOUNT_MISMATCH',
                'discrepancyType' => 'AMOUNT_MISMATCH',
                'resolved' => false,
                'message' => "Amount mismatch between Payment DB ({$payment->amount}) and gateway ({$gatewayAmount})",
            ];
        }

        // 2. DB is PROCESSING, Gateway is COMPLETED
        if ($dbStatus === PaymentStatus::PROCESSING && $gatewaySuccess) {
            if (!$autoResolve) {
                return [
                    'paymentId' => (string) $payment->id,
                    'bookingId' => (string) $payment->booking_id,
                    'dbStatus' => $dbStatus->value,
                    'gatewayStatus' => 'COMPLETED',
                    'providerTransactionId' => $providerTxnId,
                    'outcome' => 'STATUS_MISMATCH',
                    'discrepancyType' => 'MISSED_IPN_COMPLETED_AT_GATEWAY',
                    'resolved' => false,
                    'message' => 'Payment is PROCESSING in DB but COMPLETED at gateway',
                ];
            }

            // If payment has NOT expired (or completeExpired=true), recover to COMPLETED and emit PaymentCompleted
            if (!$payment->isExpired() || $completeExpired) {
                return $this->recoverProcessingPaymentToCompleted($payment, $providerTxnId, $gatewayState);
            }

            // Otherwise payment session already expired -> compensate via automatic refund (RSK-05)
            return $this->compensateLateGatewayPaymentWithRefund(
                $payment,
                $providerTxnId,
                'RECONCILIATION_EXPIRED_SESSION_AUTO_REFUND'
            );
        }

        // 3. DB is CANCELLED or FAILED, but Gateway is COMPLETED (Late payment / double charge discrepancy)
        if (in_array($dbStatus, [PaymentStatus::CANCELLED, PaymentStatus::FAILED], true) && $gatewaySuccess) {
            if (!$autoResolve) {
                return [
                    'paymentId' => (string) $payment->id,
                    'bookingId' => (string) $payment->booking_id,
                    'dbStatus' => $dbStatus->value,
                    'gatewayStatus' => 'COMPLETED',
                    'providerTransactionId' => $providerTxnId,
                    'outcome' => 'STATUS_MISMATCH',
                    'discrepancyType' => 'CHARGED_ON_' . $dbStatus->value . '_PAYMENT',
                    'resolved' => false,
                    'message' => "Gateway charged payment that is {$dbStatus->value} in DB",
                ];
            }

            return $this->compensateLateGatewayPaymentWithRefund(
                $payment,
                $providerTxnId,
                'RECONCILIATION_AUTO_REFUND_ON_' . $dbStatus->value
            );
        }

        // 4. DB is PROCESSING, Gateway is FAILED (or NOT_FOUND and expired)
        if ($dbStatus === PaymentStatus::PROCESSING && in_array($gatewayStatus, ['FAILED', 'NOT_FOUND'], true)) {
            if ($gatewayStatus === 'NOT_FOUND' && !$payment->isExpired()) {
                return [
                    'paymentId' => (string) $payment->id,
                    'bookingId' => (string) $payment->booking_id,
                    'dbStatus' => $dbStatus->value,
                    'gatewayStatus' => $gatewayStatus,
                    'providerTransactionId' => $payment->provider_transaction_id,
                    'outcome' => 'MATCHED',
                    'discrepancyType' => null,
                    'resolved' => true,
                    'message' => 'Payment is still within active processing window',
                ];
            }

            if (!$autoResolve) {
                return [
                    'paymentId' => (string) $payment->id,
                    'bookingId' => (string) $payment->booking_id,
                    'dbStatus' => $dbStatus->value,
                    'gatewayStatus' => $gatewayStatus,
                    'providerTransactionId' => $payment->provider_transaction_id,
                    'outcome' => 'STATUS_MISMATCH',
                    'discrepancyType' => 'STALE_PROCESSING_FAILED_AT_GATEWAY',
                    'resolved' => false,
                    'message' => "Payment is PROCESSING in DB but {$gatewayStatus} at gateway",
                ];
            }

            return $this->syncProcessingPaymentToFailedOrCancelled($payment, $gatewayStatus);
        }

        // 5. DB is COMPLETED, but Gateway reports FAILED or NOT_FOUND
        if ($dbStatus === PaymentStatus::COMPLETED && !$gatewaySuccess && in_array($gatewayStatus, ['FAILED', 'NOT_FOUND'], true)) {
            return [
                'paymentId' => (string) $payment->id,
                'bookingId' => (string) $payment->booking_id,
                'dbStatus' => $dbStatus->value,
                'gatewayStatus' => $gatewayStatus,
                'providerTransactionId' => $payment->provider_transaction_id,
                'outcome' => 'STATUS_MISMATCH',
                'discrepancyType' => 'DB_COMPLETED_BUT_GATEWAY_' . $gatewayStatus,
                'resolved' => false,
                'message' => "Critical discrepancy: Payment is COMPLETED in DB but {$gatewayStatus} at gateway",
            ];
        }

        // 6. Otherwise matched
        return [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'dbStatus' => $dbStatus->value,
            'gatewayStatus' => $gatewayStatus,
            'providerTransactionId' => $payment->provider_transaction_id ?? $providerTxnId,
            'outcome' => 'MATCHED',
            'discrepancyType' => null,
            'resolved' => true,
            'message' => 'Payment DB and gateway status are synchronized',
        ];
    }

    /**
     * Recover a PROCESSING payment that succeeded at the gateway (missed IPN) -> COMPLETED + PaymentCompleted event.
     *
     * @param array<string, mixed> $gatewayState
     * @return array<string, mixed>
     */
    protected function recoverProcessingPaymentToCompleted(
        Payment $payment,
        string $providerTxnId,
        array $gatewayState
    ): array {
        $updatedPayment = DB::transaction(function () use ($payment, $providerTxnId, $gatewayState) {
            /** @var Payment $locked */
            $locked = Payment::where('id', $payment->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== PaymentStatus::PROCESSING) {
                return $locked;
            }

            $sagaId = $this->paymentService->resolveSagaId($locked);

            $locked = $this->paymentRepository->update($locked, [
                'status' => PaymentStatus::COMPLETED,
                'provider_transaction_id' => $providerTxnId,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $locked->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $locked->amount,
                'status' => TransactionStatus::SUCCESS->value,
                'provider_transaction_id' => $providerTxnId,
                'raw_response' => [
                    'action' => 'RECONCILIATION_RECOVERED_COMPLETED',
                    'sagaId' => $sagaId,
                    'bookingId' => (string) $locked->booking_id,
                    'gatewayStatus' => $gatewayState['status'] ?? 'COMPLETED',
                    'reconciledAt' => now()->toIso8601ZuluString(),
                ],
            ]);

            $this->outboxService->recordPaymentCompleted($locked, $providerTxnId, $sagaId);

            return $locked;
        });

        $this->outboxService->flushPendingAfterCommit();

        Log::info('Reconciliation recovered missed IPN payment to COMPLETED', [
            'paymentId' => $updatedPayment->id,
            'bookingId' => $updatedPayment->booking_id,
            'providerTransactionId' => $providerTxnId,
        ]);

        return [
            'paymentId' => (string) $updatedPayment->id,
            'bookingId' => (string) $updatedPayment->booking_id,
            'dbStatus' => $updatedPayment->status->value,
            'gatewayStatus' => 'COMPLETED',
            'providerTransactionId' => $providerTxnId,
            'outcome' => 'RECOVERED_COMPLETED',
            'discrepancyType' => 'MISSED_IPN_RECOVERED',
            'resolved' => true,
            'message' => 'Payment recovered to COMPLETED and PaymentCompleted event emitted',
        ];
    }

    /**
     * Automatically refund a payment that was charged at the gateway after local session expired/cancelled (RSK-05).
     *
     * @return array<string, mixed>
     */
    protected function compensateLateGatewayPaymentWithRefund(
        Payment $payment,
        string $providerTxnId,
        string $reason
    ): array {
        $gateway = $this->gatewayFactory->make($payment->method->value);
        $payment->provider_transaction_id = $payment->provider_transaction_id ?: $providerTxnId;
        $gatewayRefund = $gateway->refund($payment, (float) $payment->amount, $reason);

        if (!($gatewayRefund['isSuccess'] ?? false)) {
            return [
                'paymentId' => (string) $payment->id,
                'bookingId' => (string) $payment->booking_id,
                'dbStatus' => $payment->status->value,
                'gatewayStatus' => 'COMPLETED',
                'providerTransactionId' => $providerTxnId,
                'outcome' => 'STATUS_MISMATCH',
                'discrepancyType' => 'AUTO_REFUND_FAILED',
                'resolved' => false,
                'message' => (string) ($gatewayRefund['message'] ?? 'Gateway rejected automatic reconciliation refund'),
            ];
        }

        $providerRefundId = (string) ($gatewayRefund['providerRefundId'] ?? ('RECON_REF_' . Str::uuid()));

        $result = DB::transaction(function () use ($payment, $providerTxnId, $providerRefundId, $reason) {
            /** @var Payment $locked */
            $locked = Payment::where('id', $payment->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === PaymentStatus::REFUNDED) {
                $existingRefund = Refund::where('payment_id', $locked->id)->first();
                return ['payment' => $locked, 'refund' => $existingRefund];
            }

            $sagaId = $this->paymentService->resolveSagaId($locked);

            $refund = $this->paymentRepository->createRefund($locked, [
                'amount' => $locked->amount,
                'reason' => $reason,
                'status' => RefundStatus::COMPLETED,
                'provider_refund_id' => $providerRefundId,
            ]);

            $locked = $this->paymentRepository->update($locked, [
                'status' => PaymentStatus::REFUNDED,
                'provider_transaction_id' => $locked->provider_transaction_id ?: $providerTxnId,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $locked->id,
                'type' => TransactionType::REFUND->value,
                'amount' => $locked->amount,
                'status' => TransactionStatus::SUCCESS->value,
                'provider_transaction_id' => $providerRefundId,
                'raw_response' => [
                    'action' => 'RECONCILIATION_AUTO_REFUND',
                    'sagaId' => $sagaId,
                    'bookingId' => (string) $locked->booking_id,
                    'refundId' => (string) $refund->id,
                    'originalProviderTransactionId' => $providerTxnId,
                    'providerRefundId' => $providerRefundId,
                    'reason' => $reason,
                    'reconciledAt' => now()->toIso8601ZuluString(),
                ],
            ]);

            $this->outboxService->recordPaymentRefunded($locked, $refund, $sagaId);

            return ['payment' => $locked, 'refund' => $refund];
        });

        $this->outboxService->flushPendingAfterCommit();

        /** @var Payment $updatedPayment */
        $updatedPayment = $result['payment'];
        /** @var Refund|null $refund */
        $refund = $result['refund'];

        Log::info('Reconciliation executed automatic compensation refund for late gateway charge', [
            'paymentId' => $updatedPayment->id,
            'refundId' => $refund?->id,
            'providerRefundId' => $providerRefundId,
        ]);

        return [
            'paymentId' => (string) $updatedPayment->id,
            'bookingId' => (string) $updatedPayment->booking_id,
            'refundId' => $refund ? (string) $refund->id : null,
            'dbStatus' => $updatedPayment->status->value,
            'gatewayStatus' => 'REFUNDED',
            'providerTransactionId' => $providerTxnId,
            'providerRefundId' => $providerRefundId,
            'outcome' => 'COMPENSATED_REFUNDED',
            'discrepancyType' => 'LATE_PAYMENT_COMPENSATED',
            'resolved' => true,
            'message' => 'Late gateway charge automatically refunded and PaymentRefunded event emitted',
        ];
    }

    /**
     * Transition stale PROCESSING payment to CANCELLED (if expired) or FAILED (if declined at gateway).
     *
     * @return array<string, mixed>
     */
    protected function syncProcessingPaymentToFailedOrCancelled(Payment $payment, string $gatewayStatus): array
    {
        $isExpired = $payment->isExpired();
        $targetStatus = $isExpired ? PaymentStatus::CANCELLED : PaymentStatus::FAILED;

        $updatedPayment = DB::transaction(function () use ($payment, $targetStatus, $isExpired, $gatewayStatus) {
            /** @var Payment $locked */
            $locked = Payment::where('id', $payment->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== PaymentStatus::PROCESSING) {
                return $locked;
            }

            $sagaId = $this->paymentService->resolveSagaId($locked);

            $locked = $this->paymentRepository->update($locked, [
                'status' => $targetStatus,
                'updated_at' => now(),
            ]);

            $this->paymentRepository->logTransaction([
                'payment_id' => $locked->id,
                'type' => TransactionType::PAYMENT->value,
                'amount' => $locked->amount,
                'status' => TransactionStatus::FAILED->value,
                'provider_transaction_id' => null,
                'raw_response' => [
                    'action' => 'RECONCILIATION_SYNC_' . $targetStatus->value,
                    'sagaId' => $sagaId,
                    'bookingId' => (string) $locked->booking_id,
                    'gatewayStatus' => $gatewayStatus,
                    'reconciledAt' => now()->toIso8601ZuluString(),
                ],
            ]);

            if ($isExpired) {
                $this->outboxService->recordPaymentExpired($locked, $sagaId);
            } else {
                $this->outboxService->recordPaymentFailed(
                    $locked,
                    "Reconciliation synced failed gateway status ({$gatewayStatus})",
                    'PAYMENT_DECLINED',
                    $sagaId
                );
            }

            return $locked;
        });

        $this->outboxService->flushPendingAfterCommit();

        return [
            'paymentId' => (string) $updatedPayment->id,
            'bookingId' => (string) $updatedPayment->booking_id,
            'dbStatus' => $updatedPayment->status->value,
            'gatewayStatus' => $gatewayStatus,
            'providerTransactionId' => $updatedPayment->provider_transaction_id,
            'outcome' => 'SYNCED_FAILED',
            'discrepancyType' => 'STALE_PROCESSING_RESOLVED',
            'resolved' => true,
            'message' => "Stale PROCESSING payment transitioned to {$updatedPayment->status->value}",
        ];
    }

    /**
     * Find any transaction audit record flagging a late successful webhook on a closed payment.
     */
    protected function findLateSuccessTransaction(Payment $payment): ?PaymentTransaction
    {
        return $payment->transactions()
            ->whereNotNull('provider_transaction_id')
            ->orderBy('created_at', 'desc')
            ->get()
            ->first(function (PaymentTransaction $tx) {
                $raw = $tx->raw_response ?? [];
                return !empty($raw['lateWebhook']) && !empty($raw['requiresReconciliation']);
            });
    }

    /**
     * Accumulate reconciliation item outcome into summary counters.
     *
     * @param array<string, mixed> $summary
     * @param array<string, mixed> $itemResult
     */
    protected function accumulateOutcome(array &$summary, array $itemResult): void
    {
        $outcome = $itemResult['outcome'] ?? '';
        switch ($outcome) {
            case 'MATCHED':
                $summary['matchedCount']++;
                break;
            case 'RECOVERED_COMPLETED':
                $summary['recoveredCompletedCount']++;
                break;
            case 'COMPENSATED_REFUNDED':
                $summary['compensatedRefundedCount']++;
                break;
            case 'SYNCED_FAILED':
                $summary['syncedFailedCount']++;
                break;
            default:
                $summary['discrepancyCount']++;
                $summary['discrepancies'][] = $itemResult;
                break;
        }
    }

    /**
     * Generate financial cashflow and payment summary report for Admin (GET /api/v1/admin/payments/summary).
     *
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public function getPaymentSummary(array $filters = []): array
    {
        $from = !empty($filters['from']) ? Carbon::parse((string) $filters['from'])->startOfSecond()->utc() : null;
        $to = !empty($filters['to']) ? Carbon::parse((string) $filters['to'])->endOfSecond()->utc() : null;
        $methodFilter = !empty($filters['method']) ? strtoupper((string) $filters['method']) : null;

        $paymentQuery = Payment::query();
        if ($from) {
            $paymentQuery->where('created_at', '>=', $from);
        }
        if ($to) {
            $paymentQuery->where('created_at', '<=', $to);
        }
        if ($methodFilter) {
            $paymentQuery->where('method', $methodFilter);
        }

        $payments = $paymentQuery->get();
        $paymentIds = $payments->pluck('id')->all();

        $completedRefundsAmount = 0.0;
        $totalRefundRecords = 0;

        if (!empty($paymentIds)) {
            $refunds = Refund::whereIn('payment_id', $paymentIds)->get();
            $totalRefundRecords = $refunds->count();
            $completedRefundsAmount = (float) $refunds
                ->filter(fn (Refund $r) => in_array($r->status, [RefundStatus::COMPLETED, RefundStatus::REFUNDED], true))
                ->sum(fn (Refund $r) => (float) $r->amount);
        }

        $statusTotals = [];
        foreach (PaymentStatus::cases() as $statusCase) {
            $statusTotals[$statusCase->value] = [
                'count' => 0,
                'amount' => 0.0,
            ];
        }

        $methodTotals = [];
        foreach (PaymentMethod::cases() as $methodCase) {
            $methodTotals[$methodCase->value] = [
                'count' => 0,
                'completedCount' => 0,
                'refundedCount' => 0,
                'grossAmount' => 0.0,
                'refundedAmount' => 0.0,
                'netAmount' => 0.0,
            ];
        }

        foreach ($payments as $p) {
            $statusKey = $p->status->value;
            $methodKey = $p->method->value;
            $amt = (float) $p->amount;

            if (!isset($statusTotals[$statusKey])) {
                $statusTotals[$statusKey] = ['count' => 0, 'amount' => 0.0];
            }
            $statusTotals[$statusKey]['count']++;
            $statusTotals[$statusKey]['amount'] += $amt;

            if (!isset($methodTotals[$methodKey])) {
                $methodTotals[$methodKey] = [
                    'count' => 0,
                    'completedCount' => 0,
                    'refundedCount' => 0,
                    'grossAmount' => 0.0,
                    'refundedAmount' => 0.0,
                    'netAmount' => 0.0,
                ];
            }
            $methodTotals[$methodKey]['count']++;

            if ($statusKey === PaymentStatus::COMPLETED->value) {
                $methodTotals[$methodKey]['completedCount']++;
                $methodTotals[$methodKey]['grossAmount'] += $amt;
                $methodTotals[$methodKey]['netAmount'] += $amt;
            } elseif ($statusKey === PaymentStatus::REFUNDED->value) {
                $methodTotals[$methodKey]['refundedCount']++;
                $methodTotals[$methodKey]['grossAmount'] += $amt;
                $methodTotals[$methodKey]['refundedAmount'] += $amt;
            }
        }

        $totalPayments = $payments->count();
        $completedCount = $statusTotals[PaymentStatus::COMPLETED->value]['count'];
        $processingCount = $statusTotals[PaymentStatus::PROCESSING->value]['count'];
        $failedCount = $statusTotals[PaymentStatus::FAILED->value]['count'];
        $cancelledCount = $statusTotals[PaymentStatus::CANCELLED->value]['count'];
        $refundedCount = $statusTotals[PaymentStatus::REFUNDED->value]['count'];

        $completedAmount = $statusTotals[PaymentStatus::COMPLETED->value]['amount'];
        $refundedPaymentAmount = $statusTotals[PaymentStatus::REFUNDED->value]['amount'];
        $effectiveRefundedAmount = $completedRefundsAmount > 0 ? $completedRefundsAmount : $refundedPaymentAmount;

        // Gross inflow includes all payments that were successfully collected (currently COMPLETED + subsequently REFUNDED)
        $grossInflow = $completedAmount + $refundedPaymentAmount;
        $netCashflow = max(0.0, $grossInflow - $effectiveRefundedAmount);

        $successfulPaymentCount = $completedCount + $refundedCount;
        $successRate = $totalPayments > 0
            ? round(($successfulPaymentCount / $totalPayments) * 100, 2)
            : 0.0;

        $formattedByStatus = [];
        foreach ($statusTotals as $sKey => $sData) {
            $formattedByStatus[$sKey] = [
                'count' => $sData['count'],
                'amount' => number_format($sData['amount'], 2, '.', ''),
            ];
        }

        $formattedByMethod = [];
        foreach ($methodTotals as $mKey => $mData) {
            if ($mKey === 'MOCK' && $mData['count'] === 0) {
                continue;
            }
            $formattedByMethod[$mKey] = [
                'count' => $mData['count'],
                'completedCount' => $mData['completedCount'],
                'refundedCount' => $mData['refundedCount'],
                'grossAmount' => number_format($mData['grossAmount'], 2, '.', ''),
                'refundedAmount' => number_format($mData['refundedAmount'], 2, '.', ''),
                'netAmount' => number_format($mData['netAmount'], 2, '.', ''),
            ];
        }

        $totalTransactions = !empty($paymentIds)
            ? PaymentTransaction::whereIn('payment_id', $paymentIds)->count()
            : 0;

        $staleProcessingCount = $payments
            ->filter(fn (Payment $p) => $p->status === PaymentStatus::PROCESSING && $p->isExpired())
            ->count();

        return [
            'currency' => 'VND',
            'period' => [
                'from' => $from?->toIso8601ZuluString(),
                'to' => $to?->toIso8601ZuluString(),
            ],
            'totalPayments' => $totalPayments,
            'completedCount' => $completedCount,
            'processingCount' => $processingCount,
            'failedCount' => $failedCount,
            'cancelledCount' => $cancelledCount,
            'refundedCount' => $refundedCount,
            'successRate' => $successRate,
            'grossAmount' => number_format($grossInflow, 2, '.', ''),
            'totalVolume' => number_format($grossInflow, 2, '.', ''),
            'completedAmount' => number_format($completedAmount, 2, '.', ''),
            'totalCompletedAmount' => number_format($completedAmount, 2, '.', ''),
            'refundedAmount' => number_format($effectiveRefundedAmount, 2, '.', ''),
            'totalRefundedAmount' => number_format($effectiveRefundedAmount, 2, '.', ''),
            'netRevenue' => number_format($netCashflow, 2, '.', ''),
            'netCashflow' => number_format($netCashflow, 2, '.', ''),
            'processingAmount' => number_format($statusTotals[PaymentStatus::PROCESSING->value]['amount'], 2, '.', ''),
            'failedAmount' => number_format($statusTotals[PaymentStatus::FAILED->value]['amount'], 2, '.', ''),
            'cancelledAmount' => number_format($statusTotals[PaymentStatus::CANCELLED->value]['amount'], 2, '.', ''),
            'cashflow' => [
                'inflow' => number_format($grossInflow, 2, '.', ''),
                'outflow' => number_format($effectiveRefundedAmount, 2, '.', ''),
                'netCashflow' => number_format($netCashflow, 2, '.', ''),
                'pendingInflow' => number_format($statusTotals[PaymentStatus::PROCESSING->value]['amount'], 2, '.', ''),
            ],
            'byStatus' => $formattedByStatus,
            'byMethod' => $formattedByMethod,
            'reconciliation' => [
                'totalTransactions' => $totalTransactions,
                'totalRefundRecords' => $totalRefundRecords,
                'staleProcessingCount' => $staleProcessingCount,
            ],
        ];
    }
}
