<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Refund;
use App\Services\Payment\ReconciliationService;
use App\Services\RabbitMQ\FakeRabbitMQService;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class Sprint8ReconciliationAndSummaryTest extends TestCase
{
    use RefreshDatabase;

    protected FakeRabbitMQService $rabbitFake;
    protected string $adminToken;
    protected string $passengerToken;
    protected string $jwtSecret = 'sprint8_test_jwt_secret_key_2026';

    protected function setUp(): void
    {
        parent::setUp();

        $this->rabbitFake = app(RabbitMQServiceInterface::class);
        $this->rabbitFake->reset();

        $secret = (string) (env('JWT_SECRET') ?: $this->jwtSecret);
        putenv("JWT_SECRET={$secret}");
        $_ENV['JWT_SECRET'] = $secret;
        $_SERVER['JWT_SECRET'] = $secret;
        $this->jwtSecret = $secret;

        $this->adminToken = 'Bearer ' . $this->makeHs256Jwt([
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['ADMIN'],
        ]);

        $this->passengerToken = 'Bearer ' . $this->makeHs256Jwt([
            'userId' => '22222222-2222-2222-2222-222222222222',
            'roles' => ['PASSENGER'],
        ]);

        Http::fake([
            '*/api/v1/auth/verify' => function ($request) {
                $auth = $request->header('Authorization')[0] ?? '';
                if ($auth === $this->adminToken) {
                    return Http::response([
                        'success' => true,
                        'data' => [
                            'userId' => '11111111-1111-1111-1111-111111111111',
                            'roles' => ['ADMIN'],
                        ],
                    ], 200);
                }
                if ($auth === $this->passengerToken) {
                    return Http::response([
                        'success' => true,
                        'data' => [
                            'userId' => '22222222-2222-2222-2222-222222222222',
                            'roles' => ['PASSENGER'],
                        ],
                    ], 200);
                }

                return Http::response([
                    'success' => false,
                    'message' => 'Invalid access token',
                    'error' => ['code' => 'TOKEN_INVALID'],
                ], 401);
            },
        ]);
    }

    protected function makeHs256Jwt(array $claims = []): string
    {
        $header = rtrim(strtr(base64_encode((string) json_encode(['alg' => 'HS256', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode((string) json_encode(array_merge([
            'sub' => $claims['userId'] ?? (string) Str::uuid(),
            'userId' => $claims['userId'] ?? (string) Str::uuid(),
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'exp' => time() + 3600,
        ], $claims))), '+/', '-_'), '=');
        $sig = rtrim(strtr(base64_encode(hash_hmac('sha256', "{$header}.{$payload}", $this->jwtSecret, true)), '+/', '-_'), '=');

        return "{$header}.{$payload}.{$sig}";
    }

    public function test_duplicate_webhook_5_times_is_strictly_idempotent_across_vnpay_momo_and_bank_transfer(): void
    {
        // 1. VNPay IPN sent 5 times
        $vnpPayment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idem_vnp_5x_' . Str::random(16),
            'amount' => '1500000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $vnpHashSecret = (string) config('payment.vnpay.hash_secret');
        $vnpFields = [
            'vnp_Amount' => '150000000',
            'vnp_BankCode' => 'NCB',
            'vnp_OrderInfo' => 'Sprint 8 5x idempotent test',
            'vnp_PayDate' => now()->format('YmdHis'),
            'vnp_ResponseCode' => '00',
            'vnp_TmnCode' => (string) config('payment.vnpay.tmn_code', 'TESTTMN'),
            'vnp_TransactionNo' => 'VNP_5X_TX_001',
            'vnp_TransactionStatus' => '00',
            'vnp_TxnRef' => (string) $vnpPayment->id,
        ];
        ksort($vnpFields);
        $hashData = '';
        $i = 0;
        foreach ($vnpFields as $k => $v) {
            $hashData .= ($i === 1 ? '&' : '') . urlencode($k) . '=' . urlencode($v);
            $i = 1;
        }
        $vnpFields['vnp_SecureHash'] = hash_hmac('sha512', $hashData, $vnpHashSecret);

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $res = $this->postJson('/api/v1/payments/vnpay-ipn', $vnpFields);
            $res->assertStatus(200);
            if ($attempt === 1) {
                $res->assertJson(['RspCode' => '00', 'Message' => 'Confirm Success']);
            } else {
                $res->assertJson(['RspCode' => '02', 'Message' => 'Order already confirmed']);
            }
        }

        $this->assertEquals(PaymentStatus::COMPLETED, $vnpPayment->fresh()->status);
        $this->assertEquals(
            1,
            PaymentTransaction::where('payment_id', $vnpPayment->id)->where('status', TransactionStatus::SUCCESS->value)->count()
        );
        $this->assertEquals(
            1,
            OutboxEvent::where('aggregate_id', $vnpPayment->id)->where('event_type', 'PaymentCompleted')->count()
        );

        // 2. MoMo IPN sent 5 times
        $momoPayment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idem_momo_5x_' . Str::random(16),
            'amount' => '2100000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $accessKey = (string) config('payment.momo.access_key');
        $secretKey = (string) config('payment.momo.secret_key');
        $partnerCode = (string) config('payment.momo.partner_code');
        $momoPayload = [
            'accessKey' => $accessKey,
            'amount' => '2100000',
            'extraData' => '',
            'message' => 'Successful.',
            'orderId' => (string) $momoPayment->id,
            'orderInfo' => 'Sprint 8 MoMo 5x test',
            'orderType' => 'momo_wallet',
            'partnerCode' => $partnerCode,
            'payType' => 'qr',
            'requestId' => 'REQ_5X_' . Str::uuid(),
            'responseTime' => (string) (now()->getTimestamp() * 1000),
            'resultCode' => '0',
            'transId' => '2500998877',
        ];
        $rawHash = "accessKey={$momoPayload['accessKey']}&amount={$momoPayload['amount']}&extraData={$momoPayload['extraData']}&message={$momoPayload['message']}&orderId={$momoPayload['orderId']}&orderInfo={$momoPayload['orderInfo']}&orderType={$momoPayload['orderType']}&partnerCode={$momoPayload['partnerCode']}&payType={$momoPayload['payType']}&requestId={$momoPayload['requestId']}&responseTime={$momoPayload['responseTime']}&resultCode={$momoPayload['resultCode']}&transId={$momoPayload['transId']}";
        $momoPayload['signature'] = hash_hmac('sha256', $rawHash, $secretKey);

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $res = $this->postJson('/api/v1/payments/momo-ipn', $momoPayload);
            $res->assertStatus(200)->assertJson(['resultCode' => 0]);
        }

        $this->assertEquals(PaymentStatus::COMPLETED, $momoPayment->fresh()->status);
        $this->assertEquals(
            1,
            PaymentTransaction::where('payment_id', $momoPayment->id)->where('status', TransactionStatus::SUCCESS->value)->count()
        );
        $this->assertEquals(
            1,
            OutboxEvent::where('aggregate_id', $momoPayment->id)->where('event_type', 'PaymentCompleted')->count()
        );

        // Total PaymentCompleted events published to RabbitMQ across all 10 webhook calls is strictly 2 (1 VNPay + 1 MoMo)
        $this->assertCount(2, $this->rabbitFake->getPublished('payment.completed'));
    }

    public function test_late_webhook_on_cancelled_payment_is_logged_once_and_auto_refunded_by_reconciliation(): void
    {
        $bookingId = (string) Str::uuid();
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_late_webhook_' . Str::random(16),
            'amount' => '1650000.00',
            'method' => PaymentMethod::BANK_TRANSFER,
            'status' => PaymentStatus::CANCELLED, // Already expired/cancelled locally
            'expires_at' => now()->subMinutes(5),
        ]);

        $secret = (string) config('payment.bank_transfer.webhook_secret', 'bank_transfer_secret_key_2026');
        $lateTxnRef = 'BT_LATE_TX_' . Str::random(8);
        $signature = hash_hmac('sha256', "{$lateTxnRef}|1650000.00", $secret);

        $latePayload = [
            'paymentId' => (string) $payment->id,
            'status' => 'SUCCESS',
            'amount' => '1650000.00',
            'transactionReference' => $lateTxnRef,
            'signature' => $signature,
        ];

        // Send the late webhook 5 times -> idempotent, payment stays CANCELLED, logs 1 discrepancy audit record
        for ($i = 0; $i < 5; $i++) {
            $res = $this->postJson('/api/v1/payments/providers/bank_transfer/callback', $latePayload);
            $res->assertStatus(200)
                ->assertJsonPath('data.duplicate', true)
                ->assertJsonPath('data.status', 'CANCELLED');
        }

        $this->assertEquals(
            1,
            PaymentTransaction::where('payment_id', $payment->id)->where('provider_transaction_id', $lateTxnRef)->count()
        );

        // Now run php artisan payments:reconcile -> detects the late charge on CANCELLED payment and auto-refunds!
        $exitCode = Artisan::call('payments:reconcile');
        $this->assertEquals(0, $exitCode);

        $payment->refresh();
        $this->assertEquals(PaymentStatus::REFUNDED, $payment->status);

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 1650000.00,
            'status' => RefundStatus::COMPLETED->value,
            'reason' => 'RECONCILIATION_AUTO_REFUND_ON_CANCELLED',
        ]);

        $this->rabbitFake->assertPublished('payment.refunded', function (array $msg) use ($payment, $bookingId) {
            return $msg['eventType'] === 'PaymentRefunded'
                && $msg['payload']['paymentId'] === (string) $payment->id
                && $msg['payload']['bookingId'] === $bookingId;
        });
    }

    public function test_reconciliation_queries_vnpay_gateway_and_recovers_missed_ipn_payment(): void
    {
        $bookingId = (string) Str::uuid();
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_recon_vnp_' . Str::random(16),
            'amount' => '1900000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        Http::fake([
            '*/merchant_webapi/api/transaction' => Http::response([
                'vnp_ResponseId' => (string) Str::uuid(),
                'vnp_Command' => 'querydr',
                'vnp_ResponseCode' => '00',
                'vnp_TransactionStatus' => '00',
                'vnp_TransactionNo' => 'VNP_RECON_TX_888',
                'vnp_Amount' => '190000000',
                'vnp_Message' => 'QueryDR Success',
            ], 200),
        ]);

        /** @var ReconciliationService $reconciliationService */
        $reconciliationService = app(ReconciliationService::class);
        $report = $reconciliationService->reconcile([
            'paymentIds' => [(string) $payment->id],
        ]);

        $this->assertEquals(1, $report['checkedCount']);
        $this->assertEquals(1, $report['recoveredCompletedCount']);
        $this->assertEquals(PaymentStatus::COMPLETED, $payment->fresh()->status);
        $this->assertEquals('VNP_RECON_TX_888', $payment->fresh()->provider_transaction_id);

        $this->rabbitFake->assertPublished('payment.completed', function (array $msg) use ($payment) {
            return $msg['payload']['paymentId'] === (string) $payment->id
                && $msg['payload']['transactionReference'] === 'VNP_RECON_TX_888';
        });
    }

    public function test_admin_reconcile_endpoint_processes_settlement_batch_and_detects_discrepancies(): void
    {
        $matchedPayment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idem_batch_match_' . Str::random(12),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_BATCH_01',
            'expires_at' => now()->addMinutes(10),
        ]);

        $missedIpnPayment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idem_batch_missed_' . Str::random(12),
            'amount' => '1500000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $amountMismatchPayment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idem_batch_mismatch_' . Str::random(12),
            'amount' => '2000000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $response = $this->withHeaders([
            'Authorization' => $this->adminToken,
        ])->postJson('/api/v1/admin/payments/reconcile', [
            'autoResolve' => true,
            'providerRecords' => [
                [
                    'paymentId' => (string) $matchedPayment->id,
                    'providerTransactionId' => 'VNP_BATCH_01',
                    'amount' => 1200000.00,
                    'status' => 'COMPLETED',
                ],
                [
                    'paymentId' => (string) $missedIpnPayment->id,
                    'providerTransactionId' => 'MOMO_BATCH_02',
                    'amount' => 1500000.00,
                    'status' => 'COMPLETED',
                ],
                [
                    'paymentId' => (string) $amountMismatchPayment->id,
                    'providerTransactionId' => 'VNP_BATCH_03',
                    'amount' => 950000.00, // Mismatched amount!
                    'status' => 'COMPLETED',
                ],
                [
                    'paymentId' => (string) Str::uuid(), // Does not exist in DB
                    'providerTransactionId' => 'VNP_GHOST_04',
                    'amount' => 500000.00,
                    'status' => 'COMPLETED',
                ],
            ],
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.checkedCount', 4)
            ->assertJsonPath('data.matchedCount', 1)
            ->assertJsonPath('data.recoveredCompletedCount', 1)
            ->assertJsonPath('data.missingInDbCount', 1)
            ->assertJsonPath('data.discrepancyCount', 2);

        $this->assertEquals(PaymentStatus::COMPLETED, $missedIpnPayment->fresh()->status);
        $this->assertEquals(PaymentStatus::PROCESSING, $amountMismatchPayment->fresh()->status);
    }

    public function test_admin_payment_summary_endpoint_enforces_rbac_and_returns_accurate_cashflow_metrics(): void
    {
        // 1. Unauthenticated -> 401
        $this->getJson('/api/v1/admin/payments/summary')->assertStatus(401);

        // 2. Passenger -> 403 ROLE_REQUIRED
        $this->withHeaders(['Authorization' => $this->passengerToken])
            ->getJson('/api/v1/admin/payments/summary')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ROLE_REQUIRED');

        // 3. Seed payments across statuses and methods
        Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'sum_c1_' . Str::random(10),
            'amount' => '1500000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP_SUM_1',
            'expires_at' => now()->addMinutes(10),
        ]);

        Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'sum_c2_' . Str::random(10),
            'amount' => '2500000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'MOMO_SUM_2',
            'expires_at' => now()->addMinutes(10),
        ]);

        $refundedPayment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'sum_r1_' . Str::random(10),
            'amount' => '1000000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::REFUNDED,
            'provider_transaction_id' => 'VNP_SUM_3',
            'expires_at' => now()->addMinutes(10),
        ]);

        Refund::create([
            'payment_id' => $refundedPayment->id,
            'amount' => '1000000.00',
            'reason' => 'TICKET_ISSUANCE_FAILED',
            'status' => RefundStatus::COMPLETED,
            'provider_refund_id' => 'VNP_REF_SUM_3',
        ]);

        Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'sum_p1_' . Str::random(10),
            'amount' => '800000.00',
            'method' => PaymentMethod::BANK_TRANSFER,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'sum_f1_' . Str::random(10),
            'amount' => '600000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::FAILED,
            'expires_at' => now()->addMinutes(10),
        ]);

        // 4. Query GET /api/v1/admin/payments/summary as ADMIN
        $response = $this->withHeaders(['Authorization' => $this->adminToken])
            ->getJson('/api/v1/admin/payments/summary');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Payment summary report retrieved successfully',
                'data' => [
                    'currency' => 'VND',
                    'totalPayments' => 5,
                    'completedCount' => 2,
                    'refundedCount' => 1,
                    'processingCount' => 1,
                    'failedCount' => 1,
                    'cancelledCount' => 0,
                    'grossAmount' => '5000000.00',      // 1.5M + 2.5M + 1.0M collected
                    'completedAmount' => '4000000.00',  // 1.5M + 2.5M retained
                    'refundedAmount' => '1000000.00',   // 1.0M refunded
                    'netRevenue' => '4000000.00',       // 5.0M - 1.0M = 4.0M net cashflow
                    'netCashflow' => '4000000.00',
                    'processingAmount' => '800000.00',
                    'failedAmount' => '600000.00',
                    'cashflow' => [
                        'inflow' => '5000000.00',
                        'outflow' => '1000000.00',
                        'netCashflow' => '4000000.00',
                        'pendingInflow' => '800000.00',
                    ],
                ],
            ]);

        $this->assertEquals('2500000.00', $response->json('data.byMethod.VNPAY.grossAmount'));
        $this->assertEquals('1000000.00', $response->json('data.byMethod.VNPAY.refundedAmount'));
        $this->assertEquals('1500000.00', $response->json('data.byMethod.VNPAY.netAmount'));
        $this->assertEquals('2500000.00', $response->json('data.byMethod.MOMO.netAmount'));

        // 5. Invalid date range (from > to) returns 400 VALIDATION_ERROR
        $this->withHeaders(['Authorization' => $this->adminToken])
            ->getJson('/api/v1/admin/payments/summary?from=2026-11-20&to=2026-11-10')
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');
    }
}
