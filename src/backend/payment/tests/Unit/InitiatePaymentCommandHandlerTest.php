<?php

namespace Tests\Unit;

use App\Enums\PaymentStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\IdempotencyConflictException;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Services\Saga\InitiatePaymentCommandHandler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class InitiatePaymentCommandHandlerTest extends TestCase
{
    use RefreshDatabase;

    protected InitiatePaymentCommandHandler $handler;

    protected function setUp(): void
    {
        parent::setUp();
        $this->handler = app(InitiatePaymentCommandHandler::class);
    }

    public function test_handle_valid_initiate_payment_command_creates_payment_and_transaction(): void
    {
        $commandId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem_' . Str::random(24);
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
                'amountSnapshot' => '1500000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => $idempotencyKey,
                'expiresAt' => $expiresAt,
            ],
        ];

        $result = $this->handler->handle($command);

        $this->assertTrue($result['success']);
        $this->assertFalse($result['isDuplicate']);
        $this->assertEquals($sagaId, $result['sagaId']);
        $this->assertEquals($bookingId, $result['bookingId']);
        $this->assertNotEmpty($result['checkoutUrl']);

        /** @var Payment $payment */
        $payment = $result['payment'];
        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'booking_id' => $bookingId,
            'status' => PaymentStatus::PROCESSING->value,
            'amount' => '1500000.00',
            'method' => 'STRIPE',
        ]);

        // Verify payment_transactions links saga_id and booking_id
        $transaction = PaymentTransaction::where('payment_id', $payment->id)->first();
        $this->assertNotNull($transaction);
        $this->assertEquals(TransactionType::PAYMENT, $transaction->type);
        $this->assertEquals(TransactionStatus::PENDING, $transaction->status);
        $this->assertEquals($sagaId, $transaction->saga_id);
        $this->assertEquals($bookingId, $transaction->booking_id);
        $this->assertEquals('INITIATE_PAYMENT_COMMAND', $transaction->raw_response['action']);
    }

    public function test_idempotent_duplicate_command_does_not_create_duplicate_payment_or_transaction(): void
    {
        $commandId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem_' . Str::random(24);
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
                'amountSnapshot' => '1200000.00',
                'method' => 'MOMO',
                'idempotencyKey' => $idempotencyKey,
                'expiresAt' => $expiresAt,
            ],
        ];

        // First execution
        $result1 = $this->handler->handle($command);
        $this->assertFalse($result1['isDuplicate']);
        $this->assertEquals(1, Payment::count());
        $this->assertEquals(1, PaymentTransaction::count());

        // Second execution with identical sagaId & idempotencyKey
        $result2 = $this->handler->handle($command);
        $this->assertTrue($result2['isDuplicate']);
        $this->assertEquals($result1['payment']->id, $result2['payment']->id);

        // Verify count remains 1 (no duplicate payment or transaction)
        $this->assertEquals(1, Payment::count());
        $this->assertEquals(1, PaymentTransaction::count());
    }

    public function test_fingerprint_mismatch_throws_idempotency_conflict(): void
    {
        $commandId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem_' . Str::random(24);
        $expiresAt = now()->addMinutes(10)->toIso8601ZuluString();

        $command1 = [
            'commandId' => $commandId,
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'bookingId' => $bookingId,
                'amountSnapshot' => '1200000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => $idempotencyKey,
                'expiresAt' => $expiresAt,
            ],
        ];

        $this->handler->handle($command1);

        // Different amount with same idempotency key
        $command2 = $command1;
        $command2['payload']['amountSnapshot'] = '2500000.00';

        $this->expectException(IdempotencyConflictException::class);
        $this->handler->handle($command2);
    }

    public function test_invalid_envelope_missing_command_id_throws_exception(): void
    {
        $command = [
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => (string) Str::uuid(),
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'bookingId' => (string) Str::uuid(),
                'amountSnapshot' => '100000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => 'idem_' . Str::random(20),
                'expiresAt' => now()->addMinutes(10)->toIso8601ZuluString(),
            ],
        ];

        $this->expectException(BusinessRuleViolationException::class);
        $this->handler->handle($command);
    }

    public function test_invalid_payload_unsupported_method_throws_exception(): void
    {
        $command = [
            'commandId' => (string) Str::uuid(),
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => (string) Str::uuid(),
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'bookingId' => (string) Str::uuid(),
                'amountSnapshot' => '100000.00',
                'method' => 'BITCOIN', // Invalid method
                'idempotencyKey' => 'idem_' . Str::random(20),
                'expiresAt' => now()->addMinutes(10)->toIso8601ZuluString(),
            ],
        ];

        $this->expectException(BusinessRuleViolationException::class);
        $this->handler->handle($command);
    }

    public function test_expired_timestamp_throws_exception(): void
    {
        $command = [
            'commandId' => (string) Str::uuid(),
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-seat-service',
            'sagaId' => (string) Str::uuid(),
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'bookingId' => (string) Str::uuid(),
                'amountSnapshot' => '100000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => 'idem_' . Str::random(20),
                'expiresAt' => now()->subMinutes(5)->toIso8601ZuluString(), // Already expired
            ],
        ];

        $this->expectException(BusinessRuleViolationException::class);
        $this->handler->handle($command);
    }
}
