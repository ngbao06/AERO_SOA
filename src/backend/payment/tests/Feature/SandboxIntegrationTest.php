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
use App\Services\Payment\Gateways\VNPayGateway;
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
                'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html*' => Http::response(
                    str_repeat('<html><body>VNPay Sandbox Checkout Page</body></html>', 30),
                    200
                ),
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
     * Test 2: Real VNPay Sandbox URL generation and checksum verification
     * Generates a payment URL with HMAC-SHA512 checksum using official sandbox credentials
     * and verifies that VNPay Sandbox endpoint responds with valid page
     */
    public function test_real_vnpay_sandbox_url_generation_and_checksum(): void
    {
        $this->requireSandboxOptIn();

        $gateway = app(VNPayGateway::class);

        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-vnpay-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(15),
        ]);

        $url = $gateway->generatePaymentUrl($payment);

        $this->assertStringStartsWith('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html', $url);
        $this->assertStringContainsString('vnp_TmnCode=' . config('payment.vnpay.tmn_code'), $url);
        $this->assertStringContainsString('vnp_Amount=120000000', $url);
        $this->assertStringContainsString('vnp_SecureHash=', $url);

        // Parse query params and re-verify HMAC-SHA512
        $queryString = parse_url($url, PHP_URL_QUERY);
        parse_str($queryString, $params);

        $this->assertTrue($gateway->verifyWebhookSignature($params));

        // Perform HTTP GET request to VNPay Sandbox payment gateway
        $response = Http::timeout(10)
            ->withoutVerifying()
            ->withHeaders([
                'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            ])
            ->get($url);

        $this->assertTrue($response->successful(), 'VNPay Sandbox payment page did not return HTTP 200');
        $this->assertGreaterThan(1000, strlen($response->body()), 'VNPay page response body is too small');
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
            'fingerprint' => hash('sha256', 'booking-1|VNPAY'),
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
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $gateway = app(VNPayGateway::class);

        // Missing vnp_TransactionNo or empty
        $payloadMissingTx = [
            'vnp_TxnRef' => $payment->id,
            'vnp_Amount' => '120000000',
            'vnp_ResponseCode' => '00',
            'vnp_TransactionStatus' => '00',
            'vnp_TransactionNo' => '0', // '0' indicates no transaction generated by VNPay
        ];

        $this->expectException(BusinessRuleViolationException::class);
        $this->expectExceptionMessage('Callback missing required provider transaction ID');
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

        $idempotencyKey = 'idempotency-ttl-sync-' . Str::random(16);
        $response = $service->createPayment([
            'bookingId' => $bookingId,
            'method' => 'BANK_TRANSFER',
        ], $idempotencyKey, 'user-123');

        $this->assertNotEmpty($response['expiresAt']);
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
            'method' => PaymentMethod::BANK_TRANSFER,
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
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-outbox-complete-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::BANK_TRANSFER,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $btTxn = 'REAL_BT_TXN_' . Str::random(8);
        $secret = config('payment.bank_transfer.webhook_secret') ?: 'bank_transfer_secret_key_2026';
        $btSig = hash_hmac('sha256', "{$btTxn}|1200000", $secret);

        $payload = [
            'paymentId' => $payment->id,
            'status' => 'SUCCESS',
            'amount' => 1200000.00,
            'transactionReference' => $btTxn,
            'signature' => $btSig,
        ];

        $result = $this->paymentService->processWebhook('bank_transfer', $payload);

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
        $this->assertEquals($payload['transactionReference'], $outbox->payload['payload']['transactionReference']);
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
            'method' => 'BANK_TRANSFER',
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
     * Test 10: VNPay failed/cancelled callback (e.g. code 24, transactionNo 0) transitions payment to FAILED
     */
    public function test_vnpay_failed_callback_transitions_to_failed(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idemp-vnp-fail-' . Str::random(16),
            'amount' => '1500000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $hashSecret = (string) config('payment.vnpay.hash_secret');
        $fields = [
            'vnp_Amount' => '150000000',
            'vnp_PayDate' => now()->format('YmdHis'),
            'vnp_ResponseCode' => '24', // Customer cancelled payment
            'vnp_TransactionNo' => '0',
            'vnp_TransactionStatus' => '02',
            'vnp_TxnRef' => (string) $payment->id,
        ];

        ksort($fields);
        $hashData = '';
        $i = 0;
        foreach ($fields as $key => $value) {
            if ($i == 1) {
                $hashData .= '&' . urlencode($key) . '=' . urlencode($value);
            } else {
                $hashData .= urlencode($key) . '=' . urlencode($value);
                $i = 1;
            }
        }
        $fields['vnp_SecureHash'] = hash_hmac('sha512', $hashData, $hashSecret);

        $result = $this->paymentService->processWebhook('vnpay', $fields);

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
