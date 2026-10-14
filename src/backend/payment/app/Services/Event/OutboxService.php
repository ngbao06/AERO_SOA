<?php

namespace App\Services\Event;

use App\Models\OutboxEvent;
use App\Models\Payment;
use Illuminate\Support\Str;

class OutboxService
{
    /**
     * Record a domain event in outbox_events within current database transaction
     */
    public function record(string $eventType, Payment $payment, array $payload, ?string $sagaId = null, ?string $correlationId = null): OutboxEvent
    {
        $envelope = [
            'eventId' => (string) Str::uuid(),
            'eventType' => $eventType,
            'eventVersion' => 1,
            'occurredAt' => now()->toISOString(),
            'producer' => 'payment-service',
            'sagaId' => (string) ($sagaId ?? $payment->booking_id),
            'correlationId' => (string) ($correlationId ?? request()->header('X-Correlation-Id', request()->header('X-Request-Id', Str::uuid()->toString()))),
            'payload' => $payload,
        ];

        return OutboxEvent::create([
            'aggregate_type' => 'Payment',
            'aggregate_id' => $payment->id,
            'event_type' => $eventType,
            'event_version' => 1,
            'payload' => $envelope,
            'status' => 'PENDING',
            'retry_count' => 0,
            'created_at' => now(),
        ]);
    }

    /**
     * Record PaymentCompleted event
     */
    public function recordPaymentCompleted(Payment $payment, string $transactionReference): OutboxEvent
    {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'transactionReference' => (string) $transactionReference,
        ];

        return $this->record('PaymentCompleted', $payment, $payload);
    }

    /**
     * Record PaymentFailed event
     */
    public function recordPaymentFailed(Payment $payment, string $reason, string $code = 'PAYMENT_DECLINED'): OutboxEvent
    {
        $validCodes = ['PAYMENT_DECLINED', 'AMOUNT_MISMATCH', 'PAYMENT_GATEWAY_ERROR'];
        if (!in_array($code, $validCodes, true)) {
            $code = 'PAYMENT_GATEWAY_ERROR';
        }

        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'code' => $code,
            'reason' => $reason,
        ];

        return $this->record('PaymentFailed', $payment, $payload);
    }

    /**
     * Record PaymentExpired event
     */
    public function recordPaymentExpired(Payment $payment): OutboxEvent
    {
        $payload = [
            'paymentId' => (string) $payment->id,
            'bookingId' => (string) $payment->booking_id,
            'expiresAt' => $payment->expires_at ? $payment->expires_at->toIso8601ZuluString() : now()->toIso8601ZuluString(),
        ];

        return $this->record('PaymentExpired', $payment, $payload);
    }
}
