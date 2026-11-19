<?php

namespace Tests\Unit;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Services\Event\OutboxService;
use App\Services\RabbitMQ\FakeRabbitMQService;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PaymentCompletedEventTest extends TestCase
{
    use RefreshDatabase;

    protected OutboxService $outboxService;
    protected FakeRabbitMQService $rabbitFake;

    protected function setUp(): void
    {
        parent::setUp();
        $this->rabbitFake = app(RabbitMQServiceInterface::class);
        $this->rabbitFake->reset();
        $this->outboxService = app(OutboxService::class);
    }

    public function test_record_and_publish_payment_completed_event_structure(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();

        /** @var Payment $payment */
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_' . Str::random(24),
            'amount' => '1250000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'expires_at' => now()->addMinutes(15),
        ]);

        $txRef = 'VNPAY_TX_' . Str::random(10);

        $outboxEvent = $this->outboxService->recordPaymentCompleted($payment, $txRef, $sagaId, $correlationId);

        $this->assertEquals('PaymentCompleted', $outboxEvent->event_type);
        $this->assertEquals('PUBLISHED', $outboxEvent->status);
        $this->assertNotNull($outboxEvent->published_at);

        // Verify message was published to RabbitMQ
        $this->rabbitFake->assertPublished('payment.completed', function ($message, $exchange) use ($payment, $bookingId, $sagaId, $correlationId, $txRef) {
            // Validate Envelope
            $this->assertEquals('PaymentCompleted', $message['eventType']);
            $this->assertEquals(1, $message['eventVersion']);
            $this->assertEquals('payment-service', $message['producer']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals($correlationId, $message['correlationId']);
            $this->assertTrue(Str::isUuid($message['eventId']));
            $this->assertNotEmpty($message['occurredAt']);

            // Validate Payload matches shared/contracts/events/saga-messages.json#/$defs/PaymentCompleted
            $payload = $message['payload'];
            $this->assertEquals((string) $payment->id, $payload['paymentId']);
            $this->assertEquals($bookingId, $payload['bookingId']);
            $this->assertEquals('1250000.00', $payload['amount']);
            $this->assertEquals($txRef, $payload['transactionReference']);

            return true;
        });
    }

    public function test_record_and_publish_payment_failed_event_structure(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();

        /** @var Payment $payment */
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_' . Str::random(24),
            'amount' => '850000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::FAILED,
            'expires_at' => now()->addMinutes(15),
        ]);

        $outboxEvent = $this->outboxService->recordPaymentFailed(
            $payment,
            'Insufficient passenger card balance',
            'PAYMENT_DECLINED',
            $sagaId,
            $correlationId
        );

        $this->assertEquals('PaymentFailed', $outboxEvent->event_type);
        $this->assertEquals('PUBLISHED', $outboxEvent->status);

        // Verify message was published to RabbitMQ
        $this->rabbitFake->assertPublished('payment.failed', function ($message) use ($payment, $bookingId, $sagaId, $correlationId) {
            $this->assertEquals('PaymentFailed', $message['eventType']);
            $this->assertEquals(1, $message['eventVersion']);
            $this->assertEquals('payment-service', $message['producer']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals($correlationId, $message['correlationId']);

            // Validate Payload matches shared/contracts/events/saga-messages.json#/$defs/PaymentFailed
            $payload = $message['payload'];
            $this->assertEquals((string) $payment->id, $payload['paymentId']);
            $this->assertEquals($bookingId, $payload['bookingId']);
            $this->assertEquals('PAYMENT_DECLINED', $payload['code']);
            $this->assertEquals('Insufficient passenger card balance', $payload['reason']);

            return true;
        });
    }

    public function test_record_and_publish_payment_expired_event_structure(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();

        /** @var Payment $payment */
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_' . Str::random(24),
            'amount' => '500000.00',
            'method' => PaymentMethod::BANK_TRANSFER,
            'status' => PaymentStatus::CANCELLED,
            'expires_at' => now()->subMinutes(1),
        ]);

        $outboxEvent = $this->outboxService->recordPaymentExpired($payment, $sagaId);

        $this->assertEquals('PaymentExpired', $outboxEvent->event_type);
        $this->assertEquals('PUBLISHED', $outboxEvent->status);

        $this->rabbitFake->assertPublished('payment.expired', function ($message) use ($payment, $bookingId, $sagaId) {
            $this->assertEquals('PaymentExpired', $message['eventType']);
            $this->assertEquals($sagaId, $message['sagaId']);

            $payload = $message['payload'];
            $this->assertEquals((string) $payment->id, $payload['paymentId']);
            $this->assertEquals($bookingId, $payload['bookingId']);
            $this->assertNotEmpty($payload['expiresAt']);

            return true;
        });
    }

    public function test_record_and_publish_payment_refunded_event_structure(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $causationId = (string) Str::uuid();

        /** @var Payment $payment */
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_' . Str::random(24),
            'amount' => '1850000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::REFUNDED,
            'expires_at' => now()->addMinutes(15),
        ]);

        $refund = $payment->refunds()->create([
            'amount' => '1850000.00',
            'reason' => 'TICKET_ISSUANCE_FAILED',
            'status' => \App\Enums\RefundStatus::COMPLETED,
            'provider_refund_id' => 'VNP_REF_998877',
        ]);

        $outboxEvent = $this->outboxService->recordPaymentRefunded(
            $payment,
            $refund,
            $sagaId,
            $correlationId,
            $causationId
        );

        $this->assertEquals('PaymentRefunded', $outboxEvent->event_type);
        $this->assertEquals('PUBLISHED', $outboxEvent->status);

        $this->rabbitFake->assertPublished('payment.refunded', function ($message) use (
            $payment,
            $refund,
            $bookingId,
            $sagaId,
            $correlationId,
            $causationId
        ) {
            $this->assertEquals('PaymentRefunded', $message['eventType']);
            $this->assertEquals(1, $message['eventVersion']);
            $this->assertEquals('payment-service', $message['producer']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals($correlationId, $message['correlationId']);
            $this->assertEquals($causationId, $message['causationId']);

            $payload = $message['payload'];
            $this->assertEquals((string) $payment->id, $payload['paymentId']);
            $this->assertEquals($bookingId, $payload['bookingId']);
            $this->assertEquals((string) $refund->id, $payload['refundId']);
            $this->assertEquals('1850000.00', $payload['amount']);
            $this->assertEquals('TICKET_ISSUANCE_FAILED', $payload['reason']);
            $this->assertEquals('VNP_REF_998877', $payload['providerRefundId']);
            $this->assertEquals('REFUNDED', $payload['status']);

            return true;
        });
    }

    public function test_record_and_publish_payment_initiated_event_structure(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();

        /** @var Payment $payment */
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_' . Str::random(24),
            'amount' => '1500000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $outboxEvent = $this->outboxService->recordPaymentInitiated(
            $payment,
            'https://sandbox.vnpayment.vn/pay',
            $sagaId
        );

        $this->assertEquals('PaymentInitiated', $outboxEvent->event_type);
        $this->assertEquals('PUBLISHED', $outboxEvent->status);

        $this->rabbitFake->assertPublished('payment.initiated', function ($message) use ($payment, $bookingId, $sagaId) {
            $this->assertEquals('PaymentInitiated', $message['eventType']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals((string) $payment->id, $message['payload']['paymentId']);
            $this->assertEquals($bookingId, $message['payload']['bookingId']);
            $this->assertEquals('1500000.00', $message['payload']['amount']);
            $this->assertEquals('PROCESSING', $message['payload']['status']);
            return true;
        });
    }

    public function test_record_and_publish_payment_refund_failed_event_structure(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();

        /** @var Payment $payment */
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_' . Str::random(24),
            'amount' => '1500000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::COMPLETED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $outboxEvent = $this->outboxService->recordPaymentRefundFailed(
            $payment,
            'Gateway timeout',
            'PAYMENT_GATEWAY_ERROR',
            null,
            $sagaId
        );

        $this->assertEquals('PaymentRefundFailed', $outboxEvent->event_type);
        $this->assertEquals('PUBLISHED', $outboxEvent->status);

        $this->rabbitFake->assertPublished('payment.refund.failed', function ($message) use ($payment, $bookingId, $sagaId) {
            $this->assertEquals('PaymentRefundFailed', $message['eventType']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals((string) $payment->id, $message['payload']['paymentId']);
            $this->assertEquals($bookingId, $message['payload']['bookingId']);
            $this->assertEquals('PAYMENT_GATEWAY_ERROR', $message['payload']['code']);
            $this->assertEquals('Gateway timeout', $message['payload']['reason']);
            return true;
        });
    }
}
