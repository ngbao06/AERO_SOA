<?php

namespace App\Services\Event;

use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Models\Refund;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class OutboxService
{
    /**
     * Queue of outbox events recorded during the current unit of work,
     * flushed only after the enclosing DB transaction has committed.
     *
     * @var array<string, OutboxEvent>
     */
    protected array $pendingAfterCommitEvents = [];

    public function __construct(
        protected RabbitMQServiceInterface $rabbitMQService
    ) {}

    /**
     * Record a domain event in outbox_events within current database transaction.
     * Per Transactional Outbox Pattern, network publication to RabbitMQ is strictly
     * deferred until AFTER the database transaction commits (via DB::afterCommit
     * or background worker payments:publish-outbox) to prevent Ghost/Phantom events.
     */
    public function record(
        string $eventType,
        Payment $payment,
        array $payload,
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null
    ): OutboxEvent {
        $eventId = (string) Str::uuid();
        $resolvedSagaId = (string) ($sagaId ?? $payment->saga_id ?? $payment->booking_id);
        $resolvedCorrelationId = (string) ($correlationId
            ?? (request()?->header('X-Correlation-Id') ?: request()?->header('X-Request-Id'))
            ?? Str::uuid()->toString());
        if (!Str::isUuid($resolvedCorrelationId)) {
            $resolvedCorrelationId = (string) Str::uuid();
        }

        $resolvedCausationId = (string) ($causationId ?? $resolvedCorrelationId ?: $eventId);
        if (!Str::isUuid($resolvedCausationId)) {
            $resolvedCausationId = $eventId;
        }

        $envelope = [
            'eventId' => $eventId,
            'eventType' => $eventType,
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'payment-service',
            'sagaId' => $resolvedSagaId,
            'correlationId' => $resolvedCorrelationId,
            'causationId' => $resolvedCausationId,
            'payload' => $payload,
        ];

        /** @var OutboxEvent $outboxEvent */
        $outboxEvent = OutboxEvent::create([
            'aggregate_type' => 'Payment',
            'aggregate_id' => $payment->id,
            'event_type' => $eventType,
            'event_version' => 1,
            'payload' => $envelope,
            'status' => 'PENDING',
            'retry_count' => 0,
            'created_at' => now(),
        ]);

        $this->pendingAfterCommitEvents[(string) $outboxEvent->id] = $outboxEvent;

        // When called outside an application DB::transaction() block (note: in testing,
        // RefreshDatabase holds transactionLevel = 1 for the test wrapper), dispatch immediately.
        $isOutsideAppTransaction = DB::transactionLevel() === 0
            || (app()->environment('testing') && DB::transactionLevel() <= 1);

        if ($isOutsideAppTransaction) {
            $this->dispatchOutboxEvent($outboxEvent);
        } else {
            DB::afterCommit(function () use ($outboxEvent) {
                $this->dispatchOutboxEvent($outboxEvent);
            });
        }

        return $outboxEvent;
    }

    /**
     * Dispatch a single persisted OutboxEvent to RabbitMQ after DB commit.
     */
    public function dispatchOutboxEvent(OutboxEvent $outboxEvent): bool
    {
        unset($this->pendingAfterCommitEvents[(string) $outboxEvent->id]);

        $freshEvent = OutboxEvent::find($outboxEvent->id);
        if (!$freshEvent) {
            return false;
        }
        if ($freshEvent->status === 'PUBLISHED') {
            $outboxEvent->status = 'PUBLISHED';
            $outboxEvent->published_at = $freshEvent->published_at;
            return true;
        }

        $eventType = (string) $freshEvent->event_type;
        $envelope = is_array($freshEvent->payload)
            ? $freshEvent->payload
            : (array) json_decode((string) $freshEvent->payload, true);

        $exchange = config('payment.rabbitmq.events_exchange', config('payment.rabbitmq.exchange', 'aero.events'));
        $routingKey = Str::snake($eventType, '.');

        try {
            $published = $this->rabbitMQService->publish($exchange, $routingKey, $envelope);
            if ($published) {
                $publishedAt = now();
                $freshEvent->update([
                    'status' => 'PUBLISHED',
                    'published_at' => $publishedAt,
                ]);
                $outboxEvent->status = 'PUBLISHED';
                $outboxEvent->published_at = $publishedAt;
                return true;
            }
        } catch (Throwable $e) {
            Log::warning("After-commit publication of event [{$eventType}] deferred to Outbox publisher: " . $e->getMessage());
        }

        return false;
    }

    /**
     * Flush any pending outbox events after an application-level DB::transaction() block completes.
     */
    public function flushPendingAfterCommit(): void
    {
        foreach ($this->pendingAfterCommitEvents as $event) {
            $this->dispatchOutboxEvent($event);
        }
    }

    /**
     * Record PaymentInitiated event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentInitiated
     */
    public function recordPaymentInitiated(
        Payment $payment,
        string $checkoutUrl = '',
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null
    ): OutboxEvent {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'method' => $payment->method->value,
            'status' => 'PROCESSING',
            'checkoutUrl' => $checkoutUrl,
            'expiresAt' => $payment->expires_at ? $payment->expires_at->toIso8601ZuluString() : now()->addMinutes(5)->toIso8601ZuluString(),
        ];

        return $this->record('PaymentInitiated', $payment, $payload, $sagaId, $correlationId, $causationId);
    }

    /**
     * Record PaymentCompleted event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentCompleted
     */
    public function recordPaymentCompleted(
        Payment $payment,
        string $transactionReference,
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null
    ): OutboxEvent {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'transactionReference' => (string) $transactionReference,
        ];

        return $this->record('PaymentCompleted', $payment, $payload, $sagaId, $correlationId, $causationId);
    }

    /**
     * Record PaymentFailed event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentFailed
     */
    public function recordPaymentFailed(
        Payment $payment,
        string $reason,
        string $code = 'PAYMENT_DECLINED',
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null,
        ?string $userId = null
    ): OutboxEvent {
        $validCodes = ['PAYMENT_DECLINED', 'AMOUNT_MISMATCH', 'PAYMENT_GATEWAY_ERROR'];
        if (!in_array($code, $validCodes, true)) {
            $code = 'PAYMENT_GATEWAY_ERROR';
        }

        $resolvedUserId = $userId;
        if (empty($resolvedUserId)) {
            try {
                $bookingClient = app(\App\Services\Booking\BookingServiceClient::class);
                $bookingData = $bookingClient->getBooking((string) $payment->booking_id);
                if (!empty($bookingData['userId']) && Str::isUuid((string) $bookingData['userId'])) {
                    $resolvedUserId = (string) $bookingData['userId'];
                }
            } catch (Throwable) {
                // Non-fatal: keep PaymentFailed emission resilient if Booking is temporarily unavailable
            }
        }

        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'code' => $code,
            'reason' => (string) $reason,
        ];
        if (!empty($resolvedUserId) && Str::isUuid($resolvedUserId)) {
            $payload['userId'] = $resolvedUserId;
        }

        return $this->record('PaymentFailed', $payment, $payload, $sagaId, $correlationId, $causationId);
    }

    /**
     * Record PaymentExpired event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentExpired
     */
    public function recordPaymentExpired(
        Payment $payment,
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null
    ): OutboxEvent {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'expiresAt' => $payment->expires_at ? $payment->expires_at->toIso8601ZuluString() : now()->toIso8601ZuluString(),
        ];

        return $this->record('PaymentExpired', $payment, $payload, $sagaId, $correlationId, $causationId);
    }

    /**
     * Record PaymentRefunded event to notify Saga Orchestrator that payment refund succeeded.
     */
    public function recordPaymentRefunded(
        Payment $payment,
        Refund|array|string|null $refund = null,
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null
    ): OutboxEvent {
        if ($refund instanceof Refund) {
            $refundId = (string) $refund->id;
            $amount = number_format((float) $refund->amount, 2, '.', '');
            $reason = (string) ($refund->reason ?? 'SAGA_COMPENSATION');
            $providerRefundId = (string) ($refund->provider_refund_id ?? $refundId);
        } elseif (is_array($refund)) {
            $refundId = (string) ($refund['refundId'] ?? $refund['refund_id'] ?? $refund['id'] ?? Str::uuid());
            $amount = number_format((float) ($refund['amount'] ?? $payment->amount), 2, '.', '');
            $reason = (string) ($refund['reason'] ?? 'SAGA_COMPENSATION');
            $providerRefundId = (string) ($refund['providerRefundId'] ?? $refund['provider_refund_id'] ?? $refund['refundReference'] ?? $refundId);
        } elseif (is_string($refund) && $refund !== '') {
            $latestRefund = $payment->refunds()->latest()->first();
            $refundId = Str::isUuid($refund) ? $refund : (string) ($latestRefund?->id ?? Str::uuid());
            $amount = number_format((float) ($latestRefund?->amount ?? $payment->amount), 2, '.', '');
            $reason = (string) ($latestRefund?->reason ?? 'SAGA_COMPENSATION');
            $providerRefundId = $refund;
        } else {
            $latestRefund = $payment->refunds()->latest()->first();
            $refundId = (string) ($latestRefund?->id ?? Str::uuid());
            $amount = number_format((float) ($latestRefund?->amount ?? $payment->amount), 2, '.', '');
            $reason = (string) ($latestRefund?->reason ?? 'SAGA_COMPENSATION');
            $providerRefundId = (string) ($latestRefund?->provider_refund_id ?? $refundId);
        }

        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'refundId' => $refundId,
            'amount' => $amount,
            'reason' => $reason,
            'providerRefundId' => $providerRefundId,
            'refundReference' => $providerRefundId,
            'status' => 'REFUNDED',
        ];

        return $this->record('PaymentRefunded', $payment, $payload, $sagaId, $correlationId, $causationId);
    }

    /**
     * Record PaymentRefundFailed event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentRefundFailed
     */
    public function recordPaymentRefundFailed(
        Payment $payment,
        string $reason,
        string $code = 'PAYMENT_GATEWAY_ERROR',
        ?string $refundId = null,
        ?string $sagaId = null,
        ?string $correlationId = null,
        ?string $causationId = null
    ): OutboxEvent {
        $validCodes = ['REFUND_REJECTED', 'PAYMENT_GATEWAY_ERROR'];
        if (!in_array($code, $validCodes, true)) {
            $code = 'PAYMENT_GATEWAY_ERROR';
        }

        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'refundId' => $refundId,
            'code' => $code,
            'reason' => $reason,
        ];

        return $this->record('PaymentRefundFailed', $payment, $payload, $sagaId, $correlationId, $causationId);
    }
}
