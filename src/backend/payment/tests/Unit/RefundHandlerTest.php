<?php

namespace Tests\Unit;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\InvalidStatusTransitionException;
use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Refund;
use App\Services\Payment\Gateways\VNPayGateway;
use App\Services\Payment\RefundHandler;
use App\Services\RabbitMQ\FakeRabbitMQService;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class RefundHandlerTest extends TestCase
{
    use RefreshDatabase;

    protected RefundHandler $refundHandler;
    protected FakeRabbitMQService $rabbitFake;

    protected function setUp(): void
    {
        parent::setUp();
        $this->rabbitFake = app(RabbitMQServiceInterface::class);
        $this->rabbitFake->reset();
        $this->refundHandler = app(RefundHandler::class);
    }

    public function test_handle_refund_payment_command_with_vnpay_gateway_records_refund_and_emits_payment_refunded(): void
    {
        Http::fake([
            '*/merchant_webapi/api/transaction' => Http::response([
                'vnp_ResponseId' => 'VNP_REF_SANDBOX_001',
                'vnp_ResponseCode' => '00',
                'vnp_Message' => 'Refund success',
            ], 200),
        ]);

        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $commandId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_vnp_refund_' . Str::random(16),
            'amount' => '1500000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_TX_14009988',
            'expires_at' => now()->addMinutes(10),
        ]);

        $command = [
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
        ];

        $result = $this->refundHandler->handle($command);

        $this->assertTrue($result['success']);
        $this->assertFalse($result['isDuplicate']);
        $this->assertEquals(PaymentStatus::REFUNDED->value, $result['status']);
        $this->assertEquals('1500000.00', $result['amount']);
        $this->assertEquals('TICKET_ISSUANCE_FAILED', $result['reason']);
        $this->assertEquals('VNP_REF_SANDBOX_001', $result['providerRefundId']);
        $this->assertNotEmpty($result['refundId']);
        $this->assertEquals($result['refundId'], $result['refund_id']);

        // Verify payments table updated to REFUNDED
        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'booking_id' => $bookingId,
            'status' => PaymentStatus::REFUNDED->value,
        ]);

        // Verify refunds table records refund_id, payment_id, amount, reason, provider_refund_id
        $this->assertDatabaseHas('refunds', [
            'id' => $result['refundId'],
            'refund_id' => $result['refund_id'],
            'payment_id' => $payment->id,
            'amount' => 1500000.00,
            'reason' => 'TICKET_ISSUANCE_FAILED',
            'status' => RefundStatus::COMPLETED->value,
            'provider_refund_id' => 'VNP_REF_SANDBOX_001',
        ]);

        /** @var Refund $refund */
        $refund = Refund::find($result['refundId']);
        $this->assertNotNull($refund);
        $this->assertEquals((string) $refund->id, $refund->refund_id);
        $this->assertTrue($refund->isRefunded());

        // Verify payment_transactions audit log
        $tx = PaymentTransaction::where('payment_id', $payment->id)
            ->where('type', TransactionType::REFUND->value)
            ->first();
        $this->assertNotNull($tx);
        $this->assertEquals(TransactionStatus::SUCCESS, $tx->status);
        $this->assertEquals($sagaId, $tx->saga_id);
        $this->assertEquals($bookingId, $tx->booking_id);
        $this->assertEquals('VNP_REF_SANDBOX_001', $tx->provider_transaction_id);

        // Verify PaymentRefunded event published via OutboxService to RabbitMQ
        $this->rabbitFake->assertPublished('payment.refunded', function (array $message) use (
            $payment,
            $bookingId,
            $sagaId,
            $correlationId,
            $commandId,
            $refund
        ) {
            $this->assertEquals('PaymentRefunded', $message['eventType']);
            $this->assertEquals(1, $message['eventVersion']);
            $this->assertEquals('payment-service', $message['producer']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals($correlationId, $message['correlationId']);
            $this->assertEquals($commandId, $message['causationId']);

            $payload = $message['payload'];
            $this->assertEquals((string) $payment->id, $payload['paymentId']);
            $this->assertEquals($bookingId, $payload['bookingId']);
            $this->assertEquals((string) $refund->id, $payload['refundId']);
            $this->assertEquals('1500000.00', $payload['amount']);
            $this->assertEquals('TICKET_ISSUANCE_FAILED', $payload['reason']);
            $this->assertEquals('VNP_REF_SANDBOX_001', $payload['providerRefundId']);
            $this->assertEquals('REFUNDED', $payload['status']);

            return true;
        });
    }

    public function test_handle_refund_payment_command_with_momo_gateway_succeeds(): void
    {
        Http::fake([
            'https://test-payment.momo.vn/v2/gateway/api/refund' => Http::response([
                'partnerCode' => 'MOMO',
                'resultCode' => 0,
                'message' => 'Successful.',
                'transId' => 2400887766,
            ], 200),
        ]);

        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_momo_refund_' . Str::random(16),
            'amount' => '2200000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => '2300112233',
            'expires_at' => now()->addMinutes(10),
        ]);

        $command = [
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
                'reason' => 'SAGA_COMPENSATION_MOMO',
            ],
        ];

        $result = $this->refundHandler->handleRefundCommand($command);

        $this->assertTrue($result['success']);
        $this->assertEquals('REFUNDED', $result['status']);
        $this->assertEquals('2400887766', $result['providerRefundId']);

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 2200000.00,
            'reason' => 'SAGA_COMPENSATION_MOMO',
            'provider_refund_id' => '2400887766',
        ]);

        $this->rabbitFake->assertPublished('payment.refunded');
    }

    public function test_handle_refund_payment_command_with_bank_transfer_and_mock_gateways(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_bt_' . Str::random(16),
            'amount' => '950000.00',
            'method' => PaymentMethod::BANK_TRANSFER,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'BT_TX_' . Str::random(8),
            'expires_at' => now()->addMinutes(10),
        ]);

        $result = $this->refundHandler->handleRefundCommand([
            'commandId' => (string) Str::uuid(),
            'eventType' => 'RefundPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'reason' => 'COMPENSATION_BANK_TRANSFER',
            ],
        ]);

        $this->assertTrue($result['success']);
        $this->assertEquals('REFUNDED', $result['status']);
        $this->assertStringStartsWith('BT_REF_', $result['providerRefundId']);
        $this->rabbitFake->assertPublished('payment.refunded');

        // Also verify MockGateway refund execution
        $mockGateway = new \App\Services\Payment\Gateways\MockGateway();
        $mockRefund = $mockGateway->refund($payment, 950000.00, 'COMPENSATION_MOCK');
        $this->assertTrue($mockRefund['isSuccess']);
        $this->assertStringStartsWith('MOCK_REF_', $mockRefund['providerRefundId']);
    }

    public function test_duplicate_refund_payment_command_is_idempotent_and_does_not_double_refund(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_dup_refund_' . Str::random(16),
            'amount' => '1800000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_TX_DUP_01',
            'expires_at' => now()->addMinutes(10),
        ]);

        $command = [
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
                'reason' => 'TICKET_SERVICE_TIMEOUT',
            ],
        ];

        $result1 = $this->refundHandler->handle($command);
        $this->assertFalse($result1['isDuplicate']);
        $this->assertEquals(1, Refund::where('payment_id', $payment->id)->count());

        // Replay the command with a new commandId for the same saga
        $command['commandId'] = (string) Str::uuid();
        $result2 = $this->refundHandler->handle($command);

        $this->assertTrue($result2['isDuplicate']);
        $this->assertTrue($result2['idempotent']);
        $this->assertEquals($result1['refundId'], $result2['refundId']);
        $this->assertEquals(1, Refund::where('payment_id', $payment->id)->count());
        $this->assertEquals(1, OutboxEvent::where('aggregate_id', $payment->id)->where('event_type', 'PaymentRefunded')->count());
    }

    public function test_handle_cancel_payment_command_cancels_processing_payment_and_emits_payment_failed(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $commandId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_cancel_cmd_' . Str::random(16),
            'amount' => '1100000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $command = [
            'commandId' => $commandId,
            'eventType' => 'CancelPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'reason' => 'BOOKING_CANCELLED_BY_ORCHESTRATOR',
            ],
        ];

        $result1 = $this->refundHandler->handle($command);

        $this->assertTrue($result1['success']);
        $this->assertFalse($result1['isDuplicate']);
        $this->assertEquals(PaymentStatus::CANCELLED->value, $result1['status']);
        $this->assertEquals(PaymentStatus::CANCELLED, $payment->fresh()->status);

        $this->rabbitFake->assertPublished('payment.failed', function (array $message) use ($payment, $bookingId, $sagaId) {
            $this->assertEquals('PaymentFailed', $message['eventType']);
            $this->assertEquals($sagaId, $message['sagaId']);
            $this->assertEquals((string) $payment->id, $message['payload']['paymentId']);
            $this->assertEquals($bookingId, $message['payload']['bookingId']);
            return true;
        });

        // Replay CancelPaymentCommand -> idempotent
        $result2 = $this->refundHandler->handle($command);
        $this->assertTrue($result2['isDuplicate']);
        $this->assertEquals(PaymentStatus::CANCELLED->value, $result2['status']);
    }

    public function test_handle_cancel_payment_command_on_completed_payment_compensates_via_refund(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_cancel_comp_' . Str::random(16),
            'amount' => '1350000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_TX_COMP_77',
            'expires_at' => now()->addMinutes(10),
        ]);

        $command = [
            'commandId' => (string) Str::uuid(),
            'eventType' => 'CancelPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'reason' => 'SAGA_COMPENSATION_ROLLBACK',
            ],
        ];

        $result = $this->refundHandler->handle($command);

        $this->assertTrue($result['success']);
        $this->assertEquals(PaymentStatus::REFUNDED->value, $result['status']);
        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 1350000.00,
            'reason' => 'SAGA_COMPENSATION_ROLLBACK',
        ]);
        $this->rabbitFake->assertPublished('payment.refunded');
    }

    public function test_security_rejects_booking_id_mismatch_and_partial_amount_tampering(): void
    {
        $bookingId = (string) Str::uuid();
        $otherBookingId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_sec_refund_' . Str::random(16),
            'amount' => '1600000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_TX_SEC_01',
            'expires_at' => now()->addMinutes(10),
        ]);

        // 1. Booking ID mismatch must fail closed
        try {
            $this->refundHandler->handleRefundCommand([
                'commandId' => (string) Str::uuid(),
                'eventType' => 'RefundPaymentCommand',
                'eventVersion' => 1,
                'occurredAt' => now()->toIso8601ZuluString(),
                'producer' => 'booking-service',
                'sagaId' => (string) Str::uuid(),
                'correlationId' => (string) Str::uuid(),
                'payload' => [
                    'paymentId' => (string) $payment->id,
                    'bookingId' => $otherBookingId,
                    'reason' => 'TAMPERED_BOOKING_ID',
                ],
            ]);
            $this->fail('Expected BusinessRuleViolationException on bookingId mismatch');
        } catch (BusinessRuleViolationException $e) {
            $this->assertStringContainsString('Security violation', $e->getMessage());
        }

        // 2. Partial/mismatched amount must fail closed
        $this->expectException(BusinessRuleViolationException::class);
        $this->refundHandler->handleRefundCommand([
            'commandId' => (string) Str::uuid(),
            'eventType' => 'RefundPaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => (string) Str::uuid(),
            'correlationId' => (string) Str::uuid(),
            'payload' => [
                'paymentId' => (string) $payment->id,
                'bookingId' => $bookingId,
                'amount' => '500000.00',
                'reason' => 'PARTIAL_AMOUNT_ATTEMPT',
            ],
        ]);
    }

    public function test_gateway_refund_failure_records_failed_refund_and_keeps_payment_completed(): void
    {
        $mockGateway = \Mockery::mock(VNPayGateway::class);
        $mockGateway->shouldReceive('refund')->once()->andReturn([
            'isSuccess' => false,
            'providerRefundId' => 'VNP_REF_FAIL_99',
            'message' => 'Sandbox gateway rejected refund request',
        ]);
        $this->app->instance(VNPayGateway::class, $mockGateway);

        $bookingId = (string) Str::uuid();
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_gw_fail_' . Str::random(16),
            'amount' => '1400000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_TX_GW_FAIL',
            'expires_at' => now()->addMinutes(10),
        ]);

        try {
            $this->refundHandler->handleRefundCommand([
                'commandId' => (string) Str::uuid(),
                'eventType' => 'RefundPaymentCommand',
                'eventVersion' => 1,
                'occurredAt' => now()->toIso8601ZuluString(),
                'producer' => 'booking-service',
                'sagaId' => (string) Str::uuid(),
                'correlationId' => (string) Str::uuid(),
                'payload' => [
                    'paymentId' => (string) $payment->id,
                    'bookingId' => $bookingId,
                    'reason' => 'TICKET_ISSUANCE_FAILED',
                ],
            ]);
            $this->fail('Expected BusinessRuleViolationException when gateway refund fails');
        } catch (BusinessRuleViolationException $e) {
            $this->assertStringContainsString('Sandbox gateway rejected refund request', $e->getMessage());
        }

        $this->assertEquals(PaymentStatus::COMPLETED, $payment->fresh()->status);
        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'status' => RefundStatus::FAILED->value,
            'provider_refund_id' => 'VNP_REF_FAIL_99',
        ]);
        $this->rabbitFake->assertNothingPublished();
    }
}
