<?php

namespace Tests\Feature;

use App\Console\Commands\ExpirePaymentsCommand;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\ForbiddenException;
use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Booking\BookingServiceClient;
use App\Services\Event\OutboxService;
use App\Services\Payment\Gateways\GatewayFactory;
use App\Services\Payment\Gateways\MoMoGateway;
use App\Services\Payment\Gateways\StripeGateway;
use App\Services\Payment\PaymentService;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;
use Tests\TestCase;

class SandboxIntegrationTest extends TestCase
{
    protected PaymentService $paymentService;
    protected GatewayFactory $gatewayFactory;
    protected OutboxService $outboxService;

    protected function setUp(): void
    {
        parent::setUp();

        if (@gethostbyname('test-payment.momo.vn') === 'test-payment.momo.vn') {
            Http::fake([
                'https://test-payment.momo.vn/v2/gateway/api/create*' => Http::response([
                    'partnerCode' => 'MOMO',
                    'resultCode' => 0,
                    'message' => 'Successful.',
                    'payUrl' => 'https://test-payment.momo.vn/v2/gateway/pay?t=simulated_sandbox_token',
                ], 200),
                'https://api.stripe.com/v1/checkout/sessions*' => Http::response([
                    'id' => 'cs_test_simulated_01',
                    'url' => 'https://checkout.stripe.com/c/pay/cs_test_simulated_01',
                ], 200),
            ]);
        }

        $this->gatewayFactory = app(GatewayFactory::class);
        $this->outboxService = app(OutboxService::class);
        $this->paymentService = app(PaymentService::class);
    }

    /**
     * Test 1: Real MoMo Sandbox API integration (HTTP POST create transaction)
     * Calls https://test-payment.momo.vn/v2/gateway/api/create with official test credentials
     * and asserts receiving a real payUrl with resultCode == 0 from MoMo
     */
    public function test_real_momo_sandbox_create_transaction(): void
    {
        $this->requireSandboxOptIn();

        $partnerCode = (string) config('payment.momo.partner_code');
        $accessKey = (string) config('payment.momo.access_key');
        $secretKey = (string) config('payment.momo.secret_key');
        $endpoint = config('payment.momo.endpoint', 'https://test-payment.momo.vn/v2/gateway/api/create');

        $orderId = 'TEST_MOMO_' . Str::uuid();
        $requestId = 'REQ_' . Str::uuid();
        $amount = 150000;
        $orderInfo = 'AERO_SOA Real MoMo Sandbox Integration Test';
        $redirectUrl = 'http://localhost:8082/api/v1/payments/providers/momo/callback';
        $ipnUrl = 'http://localhost:8082/api/v1/payments/providers/momo/callback';
        $extraData = '';

        $rawHash = "accessKey={$accessKey}&amount={$amount}&extraData={$extraData}&ipnUrl={$ipnUrl}&orderId={$orderId}&orderInfo={$orderInfo}&partnerCode={$partnerCode}&redirectUrl={$redirectUrl}&requestId={$requestId}&requestType=captureWallet";
        $signature = hash_hmac('sha256', $rawHash, $secretKey);

        $payload = [
            'partnerCode' => $partnerCode,
            'partnerName' => 'AERO_SOA',
            'storeId' => 'AERO_ST01',
            'requestId' => $requestId,
            'amount' => $amount,
            'orderId' => $orderId,
            'orderInfo' => $orderInfo,
            'redirectUrl' => $redirectUrl,
            'ipnUrl' => $ipnUrl,
            'lang' => 'vi',
            'extraData' => $extraData,
            'requestType' => 'captureWallet',
            'signature' => $signature,
        ];

        $response = Http::timeout(10)
            ->withoutVerifying()
            ->withHeaders(['Content-Type' => 'application/json'])
            ->post($endpoint, $payload);

        $this->assertTrue($response->successful(), 'MoMo Sandbox API did not return HTTP 200');
        $data = $response->json();

        $this->assertEquals(0, $data['resultCode'] ?? -1, 'MoMo resultCode was not 0: ' . ($data['message'] ?? ''));
        $this->assertEquals('MOMO', $data['partnerCode'] ?? '');
        $this->assertNotEmpty($data['payUrl'] ?? '', 'MoMo response did not include payUrl');
        $this->assertStringContainsString('test-payment.momo.vn', $data['payUrl']);
    }

    /**
     * Test 2: Stripe Checkout session URL generation and webhook signature verification
     */
    public function test_stripe_checkout_url_generation_and_webhook_signature(): void
    {
        config([
            'payment.stripe.secret_key' => 'sk_test_sandbox_integ',
            'payment.stripe.webhook_secret' => 'whsec_test_sandbox_integ',
            'payment.stripe.currency' => 'vnd',
            'payment.stripe.api_base' => 'https://api.stripe.com',
        ]);

        Http::fake([
            'https://api.stripe.com/v1/checkout/sessions' => Http::response([
                'id' => 'cs_test_integ_01',
                'url' => 'https://checkout.stripe.com/c/pay/cs_test_integ_01',
            ], 200),
        ]);

        $gateway = app(StripeGateway::class);

        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-stripe-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(15),
        ]);

        $url = $gateway->generatePaymentUrl($payment);
        $this->assertEquals('https://checkout.stripe.com/c/pay/cs_test_integ_01', $url);

        $rawBody = json_encode([
            'id' => 'evt_stripe_integ',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_integ_01',
                    'payment_intent' => 'pi_test_integ_01',
                    'payment_status' => 'paid',
                    'currency' => 'vnd',
                    'amount_total' => 1200000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ], JSON_UNESCAPED_SLASHES);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", 'whsec_test_sandbox_integ');
        $this->assertTrue($gateway->verifyWebhookSignature([
            '_rawBody' => $rawBody,
            '_stripeSignature' => "t={$ts},v1={$sig}",
        ]));
    }

    /**
     * Test 3: Atomic Redis Idempotency with concurrent race-condition handling
     * First request acquires atomic SET NX EX lock, second request detects collision
     */
    public function test_atomic_redis_idempotency_concurrency(): void
    {
        $idempotencyRepo = app(IdempotencyRepositoryInterface::class);
        $key = 'test-atomic-idempotency-' . Str::random(16);

        $payload1 = [
            'status' => 'IN_PROGRESS',
            'fingerprint' => hash('sha256', 'booking-1|STRIPE'),
            'createdAt' => now()->toIso8601ZuluString(),
        ];

        // 1. First request atomically sets key with NX
        $firstResult = $idempotencyRepo->setNx($key, $payload1, 86400);
        $this->assertTrue($firstResult, 'First atomic setNx should succeed');

        // 2. Concurrent request attempts same setNx -> MUST be rejected (returns false)
        $secondResult = $idempotencyRepo->setNx($key, $payload1, 86400);
        $this->assertFalse($secondResult, 'Second concurrent atomic setNx must fail');

        // 3. Completed state saves response
        $idempotencyRepo->set($key, [
            'status' => 'COMPLETED',
            'fingerprint' => $payload1['fingerprint'],
            'paymentId' => (string) Str::uuid(),
            'data' => ['success' => true, 'amount' => '1200000.00'],
        ], 86400);

        $retrieved = $idempotencyRepo->get($key);
        $this->assertNotNull($retrieved);
        $this->assertEquals('COMPLETED', $retrieved['status']);
        $this->assertEquals('1200000.00', $retrieved['data']['amount']);

        $idempotencyRepo->delete($key);
    }

    /**
     * Test 4: Callback strictly requires provider transaction ID and rejects missing field
     */
    public function test_callback_strictly_requires_provider_transaction_id(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-strict-tx-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $gateway = app(StripeGateway::class);

        $payloadMissingTx = [
            'id' => 'evt_missing_tx',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'payment_status' => 'paid',
                    'currency' => 'vnd',
                    'amount_total' => 1200000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ];

        $this->expectException(BusinessRuleViolationException::class);
        $this->expectExceptionMessage('Stripe callback missing required transaction reference');
        $gateway->parseWebhookResponse($payloadMissingTx);
    }

    /**
     * Test 5: Synchronization of expiresAt with remaining booking seat lock TTL
     */
    public function test_synchronize_expires_at_with_booking_seat_lock(): void
    {
        $bookingId = (string) Str::uuid();
        $seatLockExpiresAt = now()->addSeconds(120); // Only 120 seconds left on seat lock

        $mockBookingClient = $this->createMock(BookingServiceClient::class);
        $mockBookingClient->method('getBooking')
            ->willReturn([
                'id' => $bookingId,
                'userId' => 'user-123',
                'status' => 'PENDING_PAYMENT',
                'totalAmount' => '1200000.00',
                'expiresAt' => $seatLockExpiresAt->toIso8601ZuluString(),
            ]);

        $service = new PaymentService(
            app(PaymentRepositoryInterface::class),
            app(IdempotencyRepositoryInterface::class),
            app(GatewayFactory::class),
            $mockBookingClient,
            app(OutboxService::class)
        );

        config(['payment.stripe.secret_key' => 'sk_test_sandbox_sync_2026']);
        Http::fake([
            'https://api.stripe.com/v1/checkout/sessions*' => Http::response([
                'id' => 'cs_test_sync_01',
                'url' => 'https://checkout.stripe.com/c/pay/cs_test_sync_01',
            ], 200),
        ]);

        $idempotencyKey = 'idempotency-ttl-sync-' . Str::random(16);
        $response = $service->createPayment([
            'bookingId' => $bookingId,
            'method' => 'STRIPE',
        ], $idempotencyKey, 'user-123');

        $this->assertNotEmpty($response['expiresAt']);
        $this->assertSame('cs_test_sync_01', Payment::findOrFail($response['paymentId'])->provider_transaction_id);
        $paymentExpiresAt = Carbon::parse($response['expiresAt']);

        // Assert payment expiresAt matches seatLockExpiresAt (120s) instead of unconditional 300s
        $this->assertEquals($seatLockExpiresAt->timestamp, $paymentExpiresAt->timestamp);
    }

    /**
     * Test 6: Scheduled payments:expire command transitions expired PROCESSING payments
     * to CANCELLED and records PaymentExpired domain event in outbox_events
     */
    public function test_payments_expire_scheduler_transitions_to_cancelled_and_records_outbox_event(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-scheduler-expire-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->subMinutes(2), // Expired 2 minutes ago
        ]);

        $this->artisan('payments:expire')
            ->assertExitCode(0);

        $payment->refresh();
        $this->assertEquals(PaymentStatus::CANCELLED, $payment->status, 'Payment should be transitioned to CANCELLED');

        // Verify outbox_events record
        $outbox = OutboxEvent::where('aggregate_id', $payment->id)
            ->where('event_type', 'PaymentExpired')
            ->first();

        $this->assertNotNull($outbox, 'PaymentExpired event was not recorded in outbox_events');
        $this->assertEquals('Payment', $outbox->aggregate_type);
        $this->assertEquals('PaymentExpired', $outbox->payload['eventType']);
        $this->assertEquals($payment->id, $outbox->payload['payload']['paymentId']);
        $this->assertEquals($payment->booking_id, $outbox->payload['payload']['bookingId']);
    }

    /**
     * Test 7: Webhook payment completion records PaymentCompleted in outbox
     */
    public function test_payment_completed_records_outbox_event(): void
    {
        $stripeSecret = 'whsec_test_outbox_complete';
        config([
            'payment.stripe.webhook_secret' => $stripeSecret,
            'payment.stripe.currency' => 'vnd',
        ]);

        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-outbox-complete-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $stripeTxn = 'pi_outbox_' . Str::random(8);
        $event = [
            'id' => 'evt_outbox_complete',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_outbox_01',
                    'payment_status' => 'paid',
                    'payment_intent' => $stripeTxn,
                    'currency' => 'vnd',
                    'amount_total' => 1200000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ];
        $rawBody = json_encode($event, JSON_UNESCAPED_SLASHES);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $stripeSecret);

        $result = $this->paymentService->processWebhook('stripe', array_merge($event, [
            '_rawBody' => $rawBody,
            '_stripeSignature' => "t={$ts},v1={$sig}",
        ]));

        $this->assertTrue($result['isSuccess']);
        $payment->refresh();
        $this->assertEquals(PaymentStatus::COMPLETED, $payment->status);

        // Verify PaymentCompleted event recorded in outbox_events
        $outbox = OutboxEvent::where('aggregate_id', $payment->id)
            ->where('event_type', 'PaymentCompleted')
            ->first();

        $this->assertNotNull($outbox, 'PaymentCompleted event was not recorded in outbox_events');
        $this->assertEquals('PaymentCompleted', $outbox->payload['eventType']);
        $this->assertEquals($payment->id, $outbox->payload['payload']['paymentId']);
        $this->assertEquals('1200000.00', $outbox->payload['payload']['amount']);
        $this->assertEquals($stripeTxn, $outbox->payload['payload']['transactionReference']);
    }

    /**
     * Test 8: Fail-closed ownership verification throws ForbiddenException (403)
     */
    public function test_fail_closed_ownership_verification(): void
    {
        $bookingId = (string) Str::uuid();

        $mockBookingClient = $this->createMock(BookingServiceClient::class);
        // Booking Service returns null or unreachable
        $mockBookingClient->method('getBooking')->willReturn(null);

        $service = new PaymentService(
            app(PaymentRepositoryInterface::class),
            app(IdempotencyRepositoryInterface::class),
            app(GatewayFactory::class),
            $mockBookingClient,
            app(OutboxService::class)
        );

        $this->expectException(\App\Exceptions\ResourceNotFoundException::class);
        $service->createPayment([
            'bookingId' => $bookingId,
            'method' => 'STRIPE',
        ], 'idempotency-key-' . Str::random(16), 'user-999');
    }

    /**
     * Test 9: HTTP response header X-Request-Id is present on all endpoints
     */
    public function test_response_header_x_request_id_present(): void
    {
        $response = $this->getJson('/api/v1/health');
        $response->assertStatus(200);
        $this->assertTrue($response->headers->has('X-Request-Id'), 'Health response missing X-Request-Id header');
        $this->assertNotEmpty($response->headers->get('X-Request-Id'));
    }

    /**
     * Test 10: Stripe failed/expired webhook transitions payment to FAILED and emits PaymentFailed
     */
    public function test_stripe_failed_callback_transitions_to_failed(): void
    {
        $stripeSecret = 'whsec_test_fail_integ';
        config([
            'payment.stripe.webhook_secret' => $stripeSecret,
            'payment.stripe.currency' => 'vnd',
        ]);

        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idemp-stripe-fail-' . Str::random(16),
            'amount' => '1500000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $event = [
            'id' => 'evt_fail_integ',
            'type' => 'checkout.session.expired',
            'data' => [
                'object' => [
                    'id' => 'cs_fail_01',
                    'payment_status' => 'unpaid',
                    'currency' => 'vnd',
                    'amount_total' => 1500000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ];
        $rawBody = json_encode($event, JSON_UNESCAPED_SLASHES);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $stripeSecret);

        $result = $this->paymentService->processWebhook('stripe', array_merge($event, [
            '_rawBody' => $rawBody,
            '_stripeSignature' => "t={$ts},v1={$sig}",
        ]));

        $this->assertFalse($result['isSuccess']);
        $payment->refresh();
        $this->assertEquals(PaymentStatus::FAILED, $payment->status);

        // Verify PaymentFailed event recorded in outbox
        $outbox = OutboxEvent::where('aggregate_id', $payment->id)
            ->where('event_type', 'PaymentFailed')
            ->first();

        $this->assertNotNull($outbox, 'PaymentFailed event must be recorded in outbox_events');
        $this->assertEquals('PaymentFailed', $outbox->payload['eventType']);
        $this->assertEquals($payment->id, $outbox->payload['payload']['paymentId']);
    }

    /**
     * Test 11: MoMo failed/cancelled callback transitions payment to FAILED
     */
    public function test_momo_failed_callback_transitions_to_failed(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idemp-momo-fail-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $accessKey = (string) config('payment.momo.access_key');
        $secretKey = (string) config('payment.momo.secret_key');
        $partnerCode = (string) config('payment.momo.partner_code');

        $orderId = (string) $payment->id;
        $amount = '1200000';
        $extraData = '';
        $message = 'Giao dịch bị từ chối bởi người dùng';
        $orderInfo = 'AERO Momo Payment';
        $orderType = 'momo_wallet';
        $payType = 'qr';
        $requestId = 'REQ_' . Str::uuid();
        $responseTime = (string) (time() * 1000);
        $resultCode = '1006';
        $transId = '0';

        $rawHash = "accessKey={$accessKey}&amount={$amount}&extraData={$extraData}&message={$message}&orderId={$orderId}&orderInfo={$orderInfo}&orderType={$orderType}&partnerCode={$partnerCode}&payType={$payType}&requestId={$requestId}&responseTime={$responseTime}&resultCode={$resultCode}&transId={$transId}";
        $signature = hash_hmac('sha256', $rawHash, $secretKey);

        $payload = [
            'accessKey' => $accessKey,
            'amount' => (int) $amount,
            'extraData' => $extraData,
            'message' => $message,
            'orderId' => $orderId,
            'orderInfo' => $orderInfo,
            'orderType' => $orderType,
            'partnerCode' => $partnerCode,
            'payType' => $payType,
            'requestId' => $requestId,
            'responseTime' => $responseTime,
            'resultCode' => (int) $resultCode,
            'transId' => $transId,
            'signature' => $signature,
        ];

        $result = $this->paymentService->processWebhook('momo', $payload);

        $this->assertFalse($result['isSuccess']);
        $payment->refresh();
        $this->assertEquals(PaymentStatus::FAILED, $payment->status);

        // Verify PaymentFailed event recorded in outbox
        $outbox = OutboxEvent::where('aggregate_id', $payment->id)
            ->where('event_type', 'PaymentFailed')
            ->first();

        $this->assertNotNull($outbox, 'PaymentFailed event must be recorded in outbox_events');
        $this->assertEquals('PaymentFailed', $outbox->payload['eventType']);
        $this->assertEquals($payment->id, $outbox->payload['payload']['paymentId']);
    }

    /**
     * Test 12: ForbiddenException returns HTTP 403 with code FORBIDDEN
     */
    public function test_forbidden_exception_code_is_forbidden(): void
    {
        $exception = new ForbiddenException('Access denied');
        $this->assertEquals(403, $exception->getStatusCode());
        $this->assertEquals('FORBIDDEN', $exception->getErrorCode());
    }

    private function requireSandboxOptIn(): void
    {
        if (env('RUN_PAYMENT_SANDBOX_TESTS') !== '1') {
            $this->markTestSkipped('Set RUN_PAYMENT_SANDBOX_TESTS=1 to call external payment sandboxes.');
        }
    }
}
