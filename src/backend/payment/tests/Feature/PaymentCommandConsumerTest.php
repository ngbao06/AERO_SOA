<?php

namespace Tests\Feature;

use App\Enums\PaymentStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Services\RabbitMQ\FakeRabbitMQService;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;
use Tests\TestCase;

class PaymentCommandConsumerTest extends TestCase
{
    use RefreshDatabase;

    protected FakeRabbitMQService $rabbitFake;

    protected function setUp(): void
    {
        parent::setUp();
        $this->rabbitFake = app(RabbitMQServiceInterface::class);
        $this->rabbitFake->reset();
    }

    public function test_artisan_consumer_consumes_initiate_payment_command_and_creates_payment(): void
    {
        $queue = config('payment.rabbitmq.commands_queue', 'payment.commands.queue');
        $commandId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem_consumer_test_' . Str::random(16);
        $expiresAt = now()->addMinutes(10)->toIso8601ZuluString();

        $command = [
            'commandId' => $commandId,
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'bookingId' => $bookingId,
                'amountSnapshot' => '2100000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => $idempotencyKey,
                'expiresAt' => $expiresAt,
            ],
        ];

        // Push message to fake queue
        $this->rabbitFake->pushMessage($queue, $command);

        // Run consumer in single-message mode
        $exitCode = Artisan::call('payments:consume-commands', [
            '--once' => true,
            '--queue' => $queue,
        ]);

        $this->assertEquals(0, $exitCode);

        // Assert payment created
        $payment = Payment::where('booking_id', $bookingId)->first();
        $this->assertNotNull($payment);
        $this->assertEquals(PaymentStatus::PROCESSING, $payment->status);
        $this->assertEquals('2100000.00', $payment->amount);
        $this->assertEquals('STRIPE', $payment->method->value);

        // Assert transaction linked to saga_id and booking_id
        $tx = PaymentTransaction::where('payment_id', $payment->id)->first();
        $this->assertNotNull($tx);
        $this->assertEquals($sagaId, $tx->saga_id);
        $this->assertEquals($bookingId, $tx->booking_id);
        $this->assertEquals(TransactionType::PAYMENT, $tx->type);
        $this->assertEquals(TransactionStatus::PENDING, $tx->status);
    }

    public function test_e2e_saga_flow_command_consumed_then_ipn_received_then_payment_completed_published(): void
    {
        $queue = config('payment.rabbitmq.commands_queue', 'payment.commands.queue');
        $commandId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem_e2e_saga_' . Str::random(16);
        $expiresAt = now()->addMinutes(10)->toIso8601ZuluString();

        $stripeSecret = 'whsec_test_consumer_e2e';
        config([
            'payment.stripe.webhook_secret' => $stripeSecret,
            'payment.stripe.currency' => 'vnd',
        ]);

        // 1. Booking Service sends InitiatePaymentCommand
        $command = [
            'commandId' => $commandId,
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'bookingId' => $bookingId,
                'amountSnapshot' => '1750000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => $idempotencyKey,
                'expiresAt' => $expiresAt,
            ],
        ];

        $this->rabbitFake->pushMessage($queue, $command);

        // 2. Payment Consumer processes command
        $exitCode = Artisan::call('payments:consume-commands', ['--once' => true]);
        $this->assertEquals(0, $exitCode);

        $payment = Payment::where('booking_id', $bookingId)->first();
        $this->assertNotNull($payment);
        $this->assertEquals(PaymentStatus::PROCESSING, $payment->status);

        // 3. Stripe Gateway sends Webhook callback
        $txRef = 'pi_real_' . Str::random(12);
        $rawBody = json_encode([
            'id' => 'evt_consumer_1',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_consumer_1',
                    'payment_intent' => $txRef,
                    'payment_status' => 'paid',
                    'currency' => 'vnd',
                    'amount_total' => 1750000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ], JSON_UNESCAPED_SLASHES);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $stripeSecret);

        $response = $this->call(
            'POST',
            '/api/v1/payments/stripe-webhook',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => "t={$ts},v1={$sig}",
            ],
            $rawBody
        );
        $response->assertStatus(200);
        $response->assertJson(['received' => true]);

        // 4. Assert Payment status is COMPLETED
        $payment->refresh();
        $this->assertEquals(PaymentStatus::COMPLETED, $payment->status);
        $this->assertEquals($txRef, $payment->provider_transaction_id);

        // 5. Assert PaymentCompleted event was published to RabbitMQ with exact sagaId
        $this->rabbitFake->assertPublished('payment.completed', function ($eventMessage) use ($payment, $bookingId, $sagaId, $txRef) {
            return $eventMessage['eventType'] === 'PaymentCompleted'
                && $eventMessage['sagaId'] === $sagaId
                && $eventMessage['producer'] === 'payment-service'
                && $eventMessage['payload']['paymentId'] === (string) $payment->id
                && $eventMessage['payload']['bookingId'] === $bookingId
                && $eventMessage['payload']['amount'] === '1750000.00'
                && $eventMessage['payload']['transactionReference'] === $txRef;
        });

        // 6. Assert payment_transactions has audit record linking saga_id and booking_id
        $completedTx = PaymentTransaction::where('payment_id', $payment->id)
            ->where('status', TransactionStatus::SUCCESS)
            ->first();

        $this->assertNotNull($completedTx);
        $this->assertEquals($sagaId, $completedTx->saga_id);
        $this->assertEquals($bookingId, $completedTx->booking_id);
    }

    public function test_artisan_commands_are_explicitly_registered_in_application(): void
    {
        $commands = Artisan::all();

        $this->assertArrayHasKey('payments:consume-commands', $commands);
        $this->assertArrayHasKey('payments:expire', $commands);
        $this->assertArrayHasKey('payments:publish-outbox', $commands);
    }

    public function test_rabbitmq_service_uses_only_canonical_saga_exchanges(): void
    {
        $service = new \App\Services\RabbitMQ\RabbitMQService();

        $publishExchanges = $service->resolvePublishExchanges('aero.events');
        $this->assertSame(['aero.saga.events'], $publishExchanges);

        $commandExchanges = $service->resolveCommandExchanges();
        $this->assertSame(['aero.saga.commands'], $commandExchanges);
    }

    public function test_transactional_outbox_does_not_publish_phantom_event_on_db_rollback(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idem_outbox_rollback_' . Str::random(16),
            'amount' => '1500000.00',
            'method' => \App\Enums\PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $outboxService = app(\App\Services\Event\OutboxService::class);

        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($outboxService, $payment) {
                $outboxEvent = $outboxService->recordPaymentCompleted($payment, 'VNP_TXN_ROLLBACK_TEST');

                // Inside uncommitted transaction: event is PENDING in DB and NOT published to RabbitMQ yet
                $this->assertEquals('PENDING', $outboxEvent->status);
                $this->assertEmpty($this->rabbitFake->getPublished('payment.completed'));

                throw new \RuntimeException('Simulated database failure before commit');
            });
        } catch (\RuntimeException $e) {
            // Expected rollback
        }

        // After rollback: zero phantom messages published to RabbitMQ
        $this->assertEmpty($this->rabbitFake->getPublished('payment.completed'));
    }

    public function test_publish_outbox_command_locks_and_publishes_pending_events_without_duplicating_in_flight(): void
    {
        $paymentId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();

        $pendingEvent = \App\Models\OutboxEvent::create([
            'aggregate_type' => 'Payment',
            'aggregate_id' => $paymentId,
            'event_type' => 'PaymentCompleted',
            'event_version' => 1,
            'payload' => [
                'eventId' => (string) Str::uuid(),
                'eventType' => 'PaymentCompleted',
                'eventVersion' => 1,
                'occurredAt' => now()->toIso8601ZuluString(),
                'producer' => 'payment-service',
                'sagaId' => $bookingId,
                'correlationId' => (string) Str::uuid(),
                'payload' => [
                    'paymentId' => $paymentId,
                    'bookingId' => $bookingId,
                    'amount' => '1200000.00',
                    'transactionReference' => 'TXN_OUTBOX_LOCK_1',
                ],
            ],
            'status' => 'PENDING',
            'retry_count' => 0,
            'created_at' => now(),
        ]);

        $inFlightEvent = \App\Models\OutboxEvent::create([
            'aggregate_type' => 'Payment',
            'aggregate_id' => $paymentId,
            'event_type' => 'PaymentCompleted',
            'event_version' => 1,
            'payload' => [
                'eventId' => (string) Str::uuid(),
                'eventType' => 'PaymentCompleted',
                'eventVersion' => 1,
                'occurredAt' => now()->toIso8601ZuluString(),
                'producer' => 'payment-service',
                'sagaId' => $bookingId,
                'correlationId' => (string) Str::uuid(),
                'payload' => [
                    'paymentId' => $paymentId,
                    'bookingId' => $bookingId,
                    'amount' => '1200000.00',
                    'transactionReference' => 'TXN_OUTBOX_IN_FLIGHT_2',
                ],
            ],
            'status' => 'IN_FLIGHT',
            'retry_count' => 0,
            'created_at' => now(),
        ]);

        $exitCode = Artisan::call('payments:publish-outbox', ['--limit' => 50]);
        $this->assertEquals(0, $exitCode);

        $this->assertEquals('PUBLISHED', $pendingEvent->fresh()->status);
        $this->assertEquals('IN_FLIGHT', $inFlightEvent->fresh()->status);
        $this->assertCount(1, $this->rabbitFake->getPublished('payment.completed'));
    }

    public function test_initiate_payment_command_handler_recovers_from_unique_constraint_violation_on_race(): void
    {
        $sagaId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem_race_cmd_' . Str::random(16);

        // Pre-existing payment created by a winning concurrent thread right before DB insert
        $winningPayment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => $idempotencyKey,
            'amount' => '1500000.00',
            'method' => \App\Enums\PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $mockPaymentRepo = \Mockery::mock(\App\Repositories\Contracts\PaymentRepositoryInterface::class);
        // Simulate race: 1st findByIdempotencyKey returns null, then create() throws QueryException (23505 unique violation),
        // then recovery findByIdempotencyKey returns $winningPayment
        $mockPaymentRepo->shouldReceive('findByIdempotencyKey')
            ->andReturn(null, $winningPayment);
        $mockPaymentRepo->shouldReceive('create')
            ->once()
            ->andThrow(new \Illuminate\Database\QueryException(
                'pgsql',
                'INSERT INTO payments ...',
                [],
                new \PDOException('SQLSTATE[23505]: Unique violation: duplicate key value violates unique constraint "uq_payments_idempotency_active"', 23505)
            ));

        $handler = new \App\Services\Saga\InitiatePaymentCommandHandler(
            $mockPaymentRepo,
            app(\App\Repositories\Contracts\IdempotencyRepositoryInterface::class),
            app(\App\Services\Payment\Gateways\GatewayFactory::class)
        );

        $result = $handler->handle([
            'commandId' => (string) Str::uuid(),
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => $sagaId,
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'bookingId' => $bookingId,
                'amountSnapshot' => '1500000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => $idempotencyKey,
                'expiresAt' => now()->addMinutes(10)->toIso8601ZuluString(),
            ],
        ]);

        $this->assertTrue($result['success']);
        $this->assertTrue($result['isDuplicate']);
        $this->assertEquals($winningPayment->id, $result['payment']->id);
    }

    public function test_consumer_processes_refund_payment_command_and_publishes_payment_refunded_event(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $commandId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_consumer_refund_' . Str::random(16),
            'amount' => '1750000.00',
            'method' => \App\Enums\PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_TX_CONSUMER_01',
            'expires_at' => now()->addMinutes(10),
        ]);

        $this->rabbitFake->pushToQueue('payment.commands.queue', [
            'commandId' => $commandId,
            'eventType' => 'RefundPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'reason' => 'TICKET_ISSUANCE_FAILED',
            ],
        ]);

        $exitCode = Artisan::call('payments:consume-commands', [
            '--once' => true,
        ]);

        $this->assertEquals(0, $exitCode);
        $this->assertEquals(PaymentStatus::REFUNDED, $payment->fresh()->status);

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 1750000.00,
            'reason' => 'TICKET_ISSUANCE_FAILED',
            'status' => \App\Enums\RefundStatus::COMPLETED->value,
        ]);

        $this->rabbitFake->assertPublished('payment.refunded', function (array $message) use ($payment, $bookingId, $sagaId, $correlationId) {
            $this->assertEquals('PaymentRefunded', $message['eventType']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals($correlationId, $message['correlationId']);
            $this->assertEquals((string) $payment->id, $message['payload']['paymentId']);
            $this->assertEquals($bookingId, $message['payload']['bookingId']);
            $this->assertEquals('1750000.00', $message['payload']['amount']);
            $this->assertEquals('TICKET_ISSUANCE_FAILED', $message['payload']['reason']);
            $this->assertEquals('REFUNDED', $message['payload']['status']);
            return true;
        });
    }

    public function test_consumer_processes_cancel_payment_command_and_transitions_processing_payment_to_cancelled(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_consumer_cancel_' . Str::random(16),
            'amount' => '1200000.00',
            'method' => \App\Enums\PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $this->rabbitFake->pushToQueue('payment.commands.queue', [
            'commandId' => (string) Str::uuid(),
            'eventType' => 'CancelPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'reason' => 'BOOKING_EXPIRED',
            ],
        ]);

        $exitCode = Artisan::call('payments:consume-commands', [
            '--once' => true,
        ]);

        $this->assertEquals(0, $exitCode);
        $this->assertEquals(PaymentStatus::CANCELLED, $payment->fresh()->status);

        $this->rabbitFake->assertPublished('payment.failed', function (array $message) use ($payment, $bookingId, $sagaId) {
            $this->assertEquals('PaymentFailed', $message['eventType']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals((string) $payment->id, $message['payload']['paymentId']);
            $this->assertEquals($bookingId, $message['payload']['bookingId']);
            return true;
        });
    }

    public function test_end_to_end_saga_compensation_flow_initiate_ipn_complete_then_refund_command(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();

        // Step 1: Consume InitiatePaymentCommand
        $this->rabbitFake->pushToQueue('payment.commands.queue', [
            'commandId' => (string) Str::uuid(),
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'bookingId' => $bookingId,
                'amountSnapshot' => '2100000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => 'idem_e2e_saga_comp_' . Str::random(16),
                'expiresAt' => now()->addMinutes(15)->toIso8601ZuluString(),
            ],
        ]);

        Artisan::call('payments:consume-commands', ['--once' => true]);

        $payment = Payment::where('booking_id', $bookingId)->first();
        $this->assertNotNull($payment);
        $this->assertEquals(PaymentStatus::PROCESSING, $payment->status);

        // Step 2: Process Stripe Webhook Callback -> PaymentCompleted
        $secret = 'whsec_test_saga_consumer';
        config(['payment.stripe.webhook_secret' => $secret, 'payment.stripe.currency' => 'vnd']);
        $txnRef = 'pi_saga_e2e_99';
        $event = [
            'id' => 'evt_saga_e2e_99',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_saga_e2e_99',
                    'payment_status' => 'paid',
                    'payment_intent' => $txnRef,
                    'currency' => 'vnd',
                    'amount_total' => 2100000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ];
        $rawBody = json_encode($event, JSON_UNESCAPED_SLASHES);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);

        $this->call(
            'POST',
            '/api/v1/payments/stripe-webhook',
            [],
            [],
            [],
            ['HTTP_STRIPE_SIGNATURE' => "t={$ts},v1={$sig}", 'CONTENT_TYPE' => 'application/json'],
            $rawBody
        )->assertStatus(200);

        $this->assertEquals(PaymentStatus::COMPLETED, $payment->fresh()->status);
        $this->rabbitFake->assertPublished('payment.completed');

        // Step 3: Ticket issuance fails downstream -> Orchestrator sends RefundPaymentCommand
        $this->rabbitFake->pushToQueue('payment.commands.queue', [
            'commandId' => (string) Str::uuid(),
            'eventType' => 'RefundPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'reason' => 'TICKET_SERVICE_UNAVAILABLE',
            ],
        ]);

        Artisan::call('payments:consume-commands', ['--once' => true]);

        $this->assertEquals(PaymentStatus::REFUNDED, $payment->fresh()->status);
        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 2100000.00,
            'reason' => 'TICKET_SERVICE_UNAVAILABLE',
        ]);
        $this->rabbitFake->assertPublished('payment.refunded');
    }
}
