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
                'method' => 'VNPAY',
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
        $this->assertEquals('VNPAY', $payment->method->value);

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
                'method' => 'VNPAY',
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

        // 3. Third-party Gateway sends Webhook / IPN callback
        $txRef = 'VNPAY_REAL_' . Str::random(12);
        $vnpHashSecret = config('payment.vnpay.hash_secret', 'test_secret');

        $ipnData = [
            'vnp_TmnCode' => config('payment.vnpay.tmn_code', 'TMNCODE'),
            'vnp_Amount' => 175000000, // in VNPay format (x100)
            'vnp_TxnRef' => (string) $payment->id,
            'vnp_OrderInfo' => 'Thanh toan ve may bay',
            'vnp_ResponseCode' => '00',
            'vnp_TransactionNo' => $txRef,
            'vnp_BankCode' => 'NCB',
            'vnp_PayDate' => now()->format('YmdHis'),
        ];

        ksort($ipnData);
        $hashData = '';
        $i = 0;
        foreach ($ipnData as $key => $value) {
            if ($i == 1) {
                $hashData .= '&' . urlencode($key) . '=' . urlencode($value);
            } else {
                $hashData .= urlencode($key) . '=' . urlencode($value);
                $i = 1;
            }
        }
        $secureHash = hash_hmac('sha512', $hashData, $vnpHashSecret);
        $ipnData['vnp_SecureHash'] = $secureHash;

        // Post IPN callback
        $response = $this->postJson('/api/v1/payments/vnpay-ipn', $ipnData);
        $response->assertStatus(200);
        $response->assertJson(['RspCode' => '00', 'Message' => 'Confirm Success']);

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

    public function test_rabbitmq_service_supports_both_infrastructure_and_project_plan_saga_exchanges(): void
    {
        $service = new \App\Services\RabbitMQ\RabbitMQService();

        $publishExchanges = $service->resolvePublishExchanges('aero.events');
        $this->assertContains('aero.events', $publishExchanges);
        $this->assertContains('aero.saga.events', $publishExchanges);

        $commandExchanges = $service->resolveCommandExchanges();
        $this->assertContains('aero.commands', $commandExchanges);
        $this->assertContains('aero.saga.commands', $commandExchanges);
    }
}
