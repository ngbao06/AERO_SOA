<?php

namespace App\Services\Event;

use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class OutboxService
{
    public function __construct(
        protected RabbitMQServiceInterface $rabbitMQService
    ) {}

    /**
     * Record a domain event in outbox_events within current database transaction
     * and attempt immediate real-time publication to RabbitMQ
     */
    public function record(
        string $eventType,
        Payment $payment,
        array $payload,
        ?string $sagaId = null,
        ?string $correlationId = null
    ): OutboxEvent {
        $resolvedSagaId = (string) ($sagaId ?? $payment->saga_id ?? $payment->booking_id);
        $resolvedCorrelationId = (string) ($correlationId
            ?? (request()?->header('X-Correlation-Id') ?: request()?->header('X-Request-Id'))
            ?? Str::uuid()->toString());

        $envelope = [
            'eventId' => (string) Str::uuid(),
            'eventType' => $eventType,
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'payment-service',
            'sagaId' => $resolvedSagaId,
            'correlationId' => $resolvedCorrelationId,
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

        // Attempt immediate real-time publish
        $exchange = config('payment.rabbitmq.events_exchange', config('payment.rabbitmq.exchange', 'aero.events'));
        $routingKey = Str::snake($eventType, '.');

        try {
            $published = $this->rabbitMQService->publish($exchange, $routingKey, $envelope);
            if ($published) {
                $outboxEvent->update([
                    'status' => 'PUBLISHED',
                    'published_at' => now(),
                ]);
            }
        } catch (Throwable $e) {
            Log::warning("Immediate publication of event [{$eventType}] deferred to Outbox publisher: " . $e->getMessage());
        }

        return $outboxEvent;
    }

    /**
     * Record PaymentCompleted event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentCompleted
     */
    public function recordPaymentCompleted(
        Payment $payment,
        string $transactionReference,
        ?string $sagaId = null,
        ?string $correlationId = null
    ): OutboxEvent {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'transactionReference' => (string) $transactionReference,
        ];

        return $this->record('PaymentCompleted', $payment, $payload, $sagaId, $correlationId);
    }

    /**
     * Record PaymentFailed event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentFailed
     */
    public function recordPaymentFailed(
        Payment $payment,
        string $reason,
        string $code = 'PAYMENT_DECLINED',
        ?string $sagaId = null,
        ?string $correlationId = null
    ): OutboxEvent {
        $validCodes = ['PAYMENT_DECLINED', 'AMOUNT_MISMATCH', 'PAYMENT_GATEWAY_ERROR'];
        if (!in_array($code, $validCodes, true)) {
            $code = 'PAYMENT_GATEWAY_ERROR';
        }

        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'code' => $code,
            'reason' => (string) $reason,
        ];

        return $this->record('PaymentFailed', $payment, $payload, $sagaId, $correlationId);
    }

    /**
     * Record PaymentExpired event conforming to shared/contracts/events/saga-messages.json#/$defs/PaymentExpired
     */
    public function recordPaymentExpired(
        Payment $payment,
        ?string $sagaId = null,
        ?string $correlationId = null
    ): OutboxEvent {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'expiresAt' => $payment->expires_at ? $payment->expires_at->toIso8601ZuluString() : now()->toIso8601ZuluString(),
        ];

        return $this->record('PaymentExpired', $payment, $payload, $sagaId, $correlationId);
    }
}
