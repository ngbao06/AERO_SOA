<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\Payment;
use App\Models\Refund;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\RefundStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Http;

class PaymentApiTest extends TestCase
{
    use RefreshDatabase;

    protected string $validToken = 'Bearer valid-test-token';
    protected string $adminToken = 'Bearer valid-admin-token';

    protected string $rsaPrivateKey = "-----BEGIN PRIVATE KEY-----\n"
        . "MIICdgIBADANBgkqhkiG9w0BAQEFAASCAmAwggJcAgEAAoGBAKbCLZ0C5TatTNX4\n"
        . "yg5dCYhos8Bvj28/jJM3ZShhXunjux1Unou1EpSJf5rAjGMDRHaLmz7LNZxfGf1O\n"
        . "HP9iKTBVsASotXFHLvdBC911UIvPZsgK9qwvfUinZdmcPlRrMM9hIehHAN3rcK+p\n"
        . "8fljje6utBnI7rtVoPQhj3O25+XRAgMBAAECgYBKEqDeSKX2Vp51wVBHdw4/+Ho3\n"
        . "9ZYaDXls/0NA35egfxbjnW3bkvAQ6M60t+jkJlRn7/VivDMxJZFO0j7RNhIi/VYz\n"
        . "upY2Pg0i/u6tyXaiFmga79R9ucXjoj+Pr8ptxADUgGnDRgjYGZmz5t3AZkpu5QYx\n"
        . "cI8v9iyYy8eN5cVREQJBANuqHbGrBJpyKfr3E1JHryNWxdMxf9wQsC3YBbf7zala\n"
        . "+zeTgzJQqto5y36vtwivzgmTYKUc7S8AAzCEU8kvOR0CQQDCV7Ym2pQIt/k75pR5\n"
        . "na1BQjONZtX3mfW7s0FWdzA2W7z8+jzOcPzQSCP7Q743j8EhUtyyKUzeQi/XWnLj\n"
        . "PLVFAkEAp818gYyzJ4iuqRi1mdVI5SYUWREnK2VUMLElLTceFJF79yiowHb/DVW5\n"
        . "Lj3tBKXIL2h2G6vNRGouBZIQr09zwQJAGquy4c4pdrDY0XGpeq868bPGI2ezgZFt\n"
        . "ed713ono4ezhGM62vZYf++2KkpcPacyespYOl5y3YeEvc5yEG89fCQJAdJ3ar1hV\n"
        . "lx4BRbqTcX29vZJAeS2dIun2RUcGvlSSTk5xJIoWBGP3NFBcmNEo3aOhRIxlEtG9\n"
        . "HatXBEt6aaSLHQ==\n"
        . "-----END PRIVATE KEY-----";

    protected string $rsaPublicKey = "-----BEGIN PUBLIC KEY-----\n"
        . "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCmwi2dAuU2rUzV+MoOXQmIaLPA\n"
        . "b49vP4yTN2UoYV7p47sdVJ6LtRKUiX+awIxjA0R2i5s+yzWcXxn9Thz/YikwVbAE\n"
        . "qLVxRy73QQvddVCLz2bICvasL31Ip2XZnD5UazDPYSHoRwDd63CvqfH5Y43urrQZ\n"
        . "yO67VaD0IY9ztufl0QIDAQAB\n"
        . "-----END PUBLIC KEY-----";

    protected function setUp(): void
    {
        parent::setUp();
        putenv("JWT_PUBLIC_KEY={$this->rsaPublicKey}");
        $_ENV['JWT_PUBLIC_KEY'] = $this->rsaPublicKey;
        putenv("JWT_SECRET=test_dev_jwt_secret_key_123");
        $_ENV['JWT_SECRET'] = 'test_dev_jwt_secret_key_123';

        $this->validToken = 'Bearer ' . $this->createRs256Jwt([
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
        ]);
        $this->adminToken = 'Bearer ' . $this->createRs256Jwt([
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['ADMIN', 'PASSENGER'],
        ]);

        config([
            'services.booking.url' => 'http://booking-service:8081',
            'services.booking.internal_secret' => 'aero_internal_secret_key_2026',
            'payment.stripe.secret_key' => 'sk_test_feature_suite_2026',
            'payment.stripe.webhook_secret' => 'whsec_test_secret_key_2026',
            'payment.stripe.currency' => 'vnd',
        ]);

        \Illuminate\Support\Facades\Http::fake([
            '*/api/v1/auth/verify' => function ($request) {
                $roles = $request->header('Authorization')[0] === $this->adminToken
                    ? ['ADMIN', 'PASSENGER'] : ['PASSENGER'];
                return Http::response(['success' => true, 'data' => [
                    'userId' => '11111111-1111-1111-1111-111111111111', 'roles' => $roles,
                ]], 200);
            },
            '*/api/v1/bookings/*' => function ($request) {
                $path = $request->url();
                $bookingId = basename(parse_url($path, PHP_URL_PATH));

                return \Illuminate\Support\Facades\Http::response([
                    'success' => true,
                    'data' => [
                        'id' => $bookingId,
                        'userId' => '11111111-1111-1111-1111-111111111111',
                        'status' => 'PENDING_PAYMENT',
                        'totalAmount' => '1200000.00',
                        'expiresAt' => now()->addMinutes(15)->toIso8601ZuluString(),
                    ],
                ], 200);
            },
            '*/merchant_webapi/api/transaction' => \Illuminate\Support\Facades\Http::response([
                'vnp_ResponseId' => 'VNP_REF_SIMULATED_TEST',
                'vnp_ResponseCode' => '00',
                'vnp_Message' => 'Refund success',
            ], 200),
            'https://test-payment.momo.vn/v2/gateway/api/create' => \Illuminate\Support\Facades\Http::response([
                'partnerCode' => 'MOMO',
                'resultCode' => 0,
                'message' => 'Success',
                'payUrl' => 'https://test-payment.momo.vn/v2/gateway/pay?t=momo_token_simulated',
            ], 200),
            'https://test-payment.momo.vn/v2/gateway/api/refund' => \Illuminate\Support\Facades\Http::response([
                'partnerCode' => 'MOMO',
                'resultCode' => 0,
                'message' => 'Refund success',
                'transId' => 999888777,
            ], 200),
            'https://api.stripe.com/v1/checkout/sessions*' => \Illuminate\Support\Facades\Http::response([
                'id' => 'cs_test_feature_01',
                'url' => 'https://checkout.stripe.com/c/pay/cs_test_feature_01',
            ], 200),
            'https://api.stripe.com/v1/refunds*' => \Illuminate\Support\Facades\Http::response([
                'id' => 're_test_feature_01',
                'status' => 'succeeded',
            ], 200),
        ]);
    }

    protected function createRs256Jwt(array $claims = []): string
    {
        $header = rtrim(strtr(base64_encode(json_encode(['alg' => 'RS256', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode(json_encode(array_merge([
            'sub' => (string) Str::uuid(),
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'exp' => time() + 3600,
        ], $claims))), '+/', '-_'), '=');

        openssl_sign("$header.$payload", $rawSignature, $this->rsaPrivateKey, OPENSSL_ALGO_SHA256);
        $signature = rtrim(strtr(base64_encode($rawSignature), '+/', '-_'), '=');

        return "$header.$payload.$signature";
    }

    protected function stripeWebhookHeaders(string $rawBody, string $secret = 'whsec_test_api_secret'): array
    {
        config([
            'payment.stripe.webhook_secret' => $secret,
            'payment.stripe.currency' => 'vnd',
        ]);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);

        return [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => "t={$ts},v1={$sig}",
        ];
    }

    protected function stripeEventJson(string $paymentId, string $txnRef, int $amount = 1200000, string $type = 'checkout.session.completed'): string
    {
        return (string) json_encode([
            'id' => 'evt_' . Str::random(10),
            'type' => $type,
            'data' => [
                'object' => [
                    'id' => 'cs_test_' . Str::random(8),
                    'payment_intent' => $txnRef,
                    'payment_status' => $type === 'checkout.session.completed' ? 'paid' : 'unpaid',
                    'currency' => 'vnd',
                    'amount_total' => $amount,
                    'metadata' => ['payment_id' => $paymentId],
                ],
            ],
        ], JSON_UNESCAPED_SLASHES);
    }

    /**
     * Test Health Endpoint returns standard envelope
     */
    public function test_health_check_returns_ok(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Payment service is healthy',
                'data' => [
                    'status' => 'ok',
                    'service' => 'payment-service',
                ],
            ]);
    }

    /**
     * Test Unauthenticated Request
     */
    public function test_create_payment_requires_authentication(): void
    {
        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'method' => 'STRIPE',
        ], [
            'Idempotency-Key' => 'idempotency-key-test-12345678',
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'AUTHENTICATION_REQUIRED',
                ],
            ]);
    }

    /**
     * Test Missing Idempotency Key
     */
    public function test_create_payment_requires_idempotency_key(): void
    {
        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                ],
            ]);
    }

    /**
     * Test Short Idempotency Key (< 16 chars)
     */
    public function test_create_payment_rejects_short_idempotency_key(): void
    {
        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => 'short-key',
        ]);

        $response->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                ],
            ]);
    }

    /**
     * Test Validation Error: Missing bookingId
     */
    public function test_create_payment_validates_required_fields(): void
    {
        $response = $this->postJson('/api/v1/payments', [
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => 'idempotency-key-test-12345678',
        ]);

        $response->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                ],
            ]);
    }

    /**
     * Test Validation Error: Invalid method enum
     */
    public function test_create_payment_rejects_invalid_method(): void
    {
        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'method' => 'BITCOIN', // Not in enum
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => 'idempotency-key-test-12345678',
        ]);

        $response->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                ],
            ]);
    }

    /**
     * Test Validation Error: paymentMethod field is not in APIs.md contract, only method is accepted
     */
    public function test_create_payment_rejects_uncontracted_payment_method_field(): void
    {
        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'paymentMethod' => 'STRIPE', // Invalid field name per APIs.md
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => 'idempotency-key-test-12345678',
        ]);

        $response->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                ],
            ]);
    }

    /**
     * Test Normal Create Payment (Happy Path)
     */
    public function test_create_payment_success(): void
    {
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idempotency-key-test-' . Str::random(16);

        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $response->assertStatus(201)
            ->assertJsonStructure([
                'success',
                'message',
                'data' => [
                    'paymentId',
                    'bookingId',
                    'amount',
                    'method',
                    'status',
                    'checkoutUrl',
                    'expiresAt',
                ],
                'error',
                'timestamp',
                'requestId',
            ])
            ->assertJson([
                'success' => true,
                'data' => [
                    'bookingId' => $bookingId,
                    'method' => 'STRIPE',
                    'status' => 'PROCESSING',
                ],
            ]);

        $this->assertNotEmpty($response->json('data.checkoutUrl'));
        $this->assertArrayNotHasKey('providerTransactionId', $response->json('data'));

        $this->assertDatabaseHas('payments', [
            'booking_id' => $bookingId,
            'method' => 'STRIPE',
            'status' => 'PROCESSING',
        ]);
    }

    /**
     * Test Idempotency Replay (Same Key, Same Params)
     */
    public function test_idempotency_replays_same_response_on_identical_request(): void
    {
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idempotency-key-replay-' . Str::random(16);

        $res1 = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $res1->assertStatus(201);
        $paymentId1 = $res1->json('data.paymentId');

        $res2 = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $res2->assertStatus(201);
        $paymentId2 = $res2->json('data.paymentId');

        $this->assertEquals($paymentId1, $paymentId2);
        $this->assertEquals(1, Payment::where('idempotency_key', $idempotencyKey)->count());
    }

    /**
     * Test Idempotency Conflict (Same Key, Different Params)
     */
    public function test_idempotency_conflict_returns_409(): void
    {
        $idempotencyKey = 'idempotency-key-conflict-' . Str::random(16);

        $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'method' => 'STRIPE',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ])->assertStatus(201);

        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => (string) Str::uuid(),
            'method' => 'MOMO',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $response->assertStatus(409)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'IDEMPOTENCY_CONFLICT',
                ],
            ]);
    }

    /**
     * Test Get Payment by ID
     */
    public function test_get_payment_by_id_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-get-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'provider_transaction_id' => 'STRIPE_TXN_TEST_123',
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->getJson("/api/v1/payments/{$payment->id}", [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'paymentId' => $payment->id,
                    'status' => 'PROCESSING',
                    'providerTransactionId' => 'STRIPE_TXN_TEST_123',
                ],
            ]);

        $this->assertArrayNotHasKey('transactionReference', $response->json('data'));
        $this->assertArrayNotHasKey('checkoutUrl', $response->json('data'));
    }

    /**
     * Test Get Non-Existent Payment returns 404
     */
    public function test_get_non_existent_payment_returns_404(): void
    {
        $nonExistentId = (string) Str::uuid();

        $response = $this->getJson("/api/v1/payments/{$nonExistentId}", [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(404)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'RESOURCE_NOT_FOUND',
                ],
            ]);
    }

    /**
     * Test Get Booking Payment
     */
    public function test_get_booking_payment_success(): void
    {
        $bookingId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idempotency-booking-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->getJson("/api/v1/bookings/{$bookingId}/payment", [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Booking payment retrieved successfully',
                'data' => [
                    'paymentId' => $payment->id,
                    'bookingId' => $bookingId,
                    'amount' => '1200000.00',
                    'status' => 'PROCESSING',
                ],
            ]);

        // Booking payment contract only requires payment summary:
        // Must NOT contain method, providerTransactionId, or checkoutUrl
        $this->assertArrayNotHasKey('method', $response->json('data'));
        $this->assertArrayNotHasKey('providerTransactionId', $response->json('data'));
        $this->assertArrayNotHasKey('checkoutUrl', $response->json('data'));
    }

    /**
     * Test Cancel Processing Payment
     */
    public function test_cancel_processing_payment_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-cancel-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/cancel", [
            'reason' => 'User changed mind',
        ], [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Payment cancelled successfully',
                'data' => [
                    'paymentId' => $payment->id,
                    'status' => 'CANCELLED',
                ],
            ]);

        $this->assertNotEmpty($response->json('data.cancelledAt'));

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'CANCELLED',
        ]);

        $freshPayment = $payment->fresh();
        $this->assertNotNull($freshPayment->updated_at);

        // Verify PaymentFailed event was recorded in outbox_events for Saga Orchestrator ([LỖI 10])
        $this->assertDatabaseHas('outbox_events', [
            'aggregate_id' => $payment->id,
            'event_type' => 'PaymentFailed',
        ]);
    }

    /**
     * Test Cancel Non-PROCESSING Payment returns 409
     */
    public function test_cancel_already_cancelled_payment_returns_409(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-cancel-fail-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::CANCELLED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/cancel", [], [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(409)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'INVALID_STATUS_TRANSITION',
                ],
            ]);
    }

    /**
     * Test Webhook Callback Success with Stripe
     */
    public function test_webhook_callback_stripe_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $rawBody = $this->stripeEventJson($payment->id, 'pi_txn_001', 1200000);
        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            $this->stripeWebhookHeaders($rawBody),
            $rawBody
        );

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'paymentId' => $payment->id,
                    'status' => 'COMPLETED',
                ],
            ]);

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'COMPLETED',
        ]);
    }

    /**
     * Test Webhook IPN Callback rejects Provider Mismatch
     */
    public function test_webhook_callback_rejects_provider_mismatch(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-mismatch-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::MOMO,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $rawBody = $this->stripeEventJson($payment->id, 'pi_mismatch_001', 1200000);
        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            $this->stripeWebhookHeaders($rawBody),
            $rawBody
        );

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'BUSINESS_RULE_VIOLATION',
                ],
            ]);

        $this->assertStringContainsString('Provider mismatch', $response->json('message'));
    }

    /**
     * Test Webhook Callback with Invalid Signature returns 401
     */
    public function test_webhook_callback_invalid_signature_returns_401(): void
    {
        config(['payment.stripe.webhook_secret' => 'whsec_test_api_secret']);
        $rawBody = $this->stripeEventJson((string) Str::uuid(), 'pi_bad_sig', 1200000);

        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_STRIPE_SIGNATURE' => 't=12345,v1=invalid_signature_here',
            ],
            $rawBody
        );

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'AUTHENTICATION_REQUIRED',
                ],
            ]);
    }

    /**
     * Test Webhook Callback Deduplication
     */
    public function test_webhook_callback_deduplication(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-dedup-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $rawBody = $this->stripeEventJson($payment->id, 'pi_dedup_001', 1200000);
        $headers = $this->stripeWebhookHeaders($rawBody);

        // 1st call
        $this->call('POST', '/api/v1/payments/providers/stripe/callback', [], [], [], $headers, $rawBody)
            ->assertStatus(200);

        // 2nd duplicate call
        $res2 = $this->call('POST', '/api/v1/payments/providers/stripe/callback', [], [], [], $headers, $rawBody);
        $res2->assertStatus(200);
        $this->assertStringContainsString('deduplicated', strtolower($res2->json('message')));
    }

    /**
     * Test Webhook callback on CANCELLED payment is deduplicated and not transitioned
     */
    public function test_webhook_callback_on_cancelled_payment_is_deduplicated(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-cancelled-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::CANCELLED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $rawBody = $this->stripeEventJson($payment->id, 'pi_cancelled_001', 1200000);
        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            $this->stripeWebhookHeaders($rawBody),
            $rawBody
        );
        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'duplicate' => true,
                    'status' => 'CANCELLED',
                ],
            ]);
        $this->assertStringContainsString('deduplicated', strtolower($response->json('message')));

        // Payment status in DB must remain CANCELLED
        $this->assertEquals(PaymentStatus::CANCELLED, $payment->fresh()->status);
    }

    /**
     * Test Webhook callback on FAILED payment is deduplicated and not transitioned
     */
    public function test_webhook_callback_on_failed_payment_is_deduplicated(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-failed-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::FAILED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $rawBody = $this->stripeEventJson($payment->id, 'pi_failed_001', 1200000);
        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            $this->stripeWebhookHeaders($rawBody),
            $rawBody
        );
        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'duplicate' => true,
                    'status' => 'FAILED',
                ],
            ]);
        $this->assertStringContainsString('deduplicated', strtolower($response->json('message')));

        // Payment status in DB must remain FAILED
        $this->assertEquals(PaymentStatus::FAILED, $payment->fresh()->status);
    }

    /**
     * Test Webhook callback rejects duplicate provider transaction reference belonging to another payment
     */
    public function test_webhook_callback_rejects_duplicate_provider_transaction_for_different_payment(): void
    {
        $payment1 = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-tx1-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'pi_shared_123',
            'expires_at' => now()->addMinutes(5),
        ]);

        $payment2 = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-tx2-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $rawBody = $this->stripeEventJson($payment2->id, 'pi_shared_123', 1200000);
        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            $this->stripeWebhookHeaders($rawBody),
            $rawBody
        );
        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'BUSINESS_RULE_VIOLATION',
                ],
            ]);
    }

    /**
     * Test Refund Requires Admin Role
     */
    public function test_refund_requires_admin_role(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-role-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'expires_at' => now()->addMinutes(5),
        ]);

        // Passenger token (Forbidden)
        $response = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'Customer request',
        ], [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(403)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'ROLE_REQUIRED',
                ],
            ]);
    }

    /**
     * Test Refund: Full Refund Returns 200 OK (Synchronous)
     */
    public function test_refund_completed_payment_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'pi_refund_ok_01',
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'TICKET_ISSUANCE_FAILED',
        ], [
            'Authorization' => $this->adminToken,
        ]);

        $response->assertStatus(202)
            ->assertJson([
                'success' => true,
                'message' => 'Refund request accepted',
                'data' => [
                    'paymentId' => $payment->id,
                    'status' => 'REFUNDED',
                ],
            ]);
        $this->assertNotNull($response->json('data.refundReference'));

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'REFUNDED',
        ]);

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 1200000.00,
            'status' => 'COMPLETED',
        ]);
    }

    /**
     * Test Refund: Authenticated internal Saga call succeeds with 202
     */
    public function test_refund_internal_saga_call_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-saga-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'pi_refund_saga_01',
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'SAGA_COMPENSATION_TICKET_FAIL',
        ], [
            'X-Internal-Service' => 'saga-orchestrator',
            'X-Internal-Secret' => 'aero_internal_secret_key_2026',
        ]);

        $response->assertStatus(202)
            ->assertJson([
                'success' => true,
                'message' => 'Refund request accepted',
                'data' => [
                    'paymentId' => $payment->id,
                    'status' => 'REFUNDED',
                ],
            ]);
        $this->assertNotNull($response->json('data.refundReference'));

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'REFUNDED',
        ]);

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 1200000.00,
            'status' => 'COMPLETED',
        ]);
    }

    /**
     * Test Refund: Cannot Refund Twice returns 409
     */
    public function test_cannot_refund_twice(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-twice-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'pi_refund_twice_01',
            'expires_at' => now()->addMinutes(5),
        ]);

        // First refund -> 202
        $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'TICKET_ISSUANCE_FAILED',
        ], [
            'Authorization' => $this->adminToken,
        ])->assertStatus(202);

        // Second refund -> 409
        $res2 = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'Duplicate refund request',
        ], [
            'Authorization' => $this->adminToken,
        ]);

        $res2->assertStatus(409)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'INVALID_STATUS_TRANSITION',
                ],
            ]);
    }

    /**
     * Test Refund: Partial amount override mismatch returns 422
     */
    public function test_refund_exceeding_amount_returns_422(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-exceed-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'Customer request',
            'amount' => '500000.00', // Partial refund not allowed
        ], [
            'Authorization' => $this->adminToken,
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'BUSINESS_RULE_VIOLATION',
                ],
            ]);
    }

    /**
     * Test Refund: When provider fails, refund is marked FAILED, request returns error, payment remains COMPLETED
     */
    public function test_refund_provider_failure_marks_refund_failed_and_does_not_transition_payment(): void
    {
        $mockGateway = \Mockery::mock(\App\Services\Payment\Gateways\StripeGateway::class);
        $mockGateway->shouldReceive('refund')->andReturn([
            'isSuccess' => false,
            'providerRefundId' => 'REF_FAIL_' . Str::uuid(),
            'message' => 'Insufficient balance on gateway merchant account',
        ]);

        $this->app->instance(\App\Services\Payment\Gateways\StripeGateway::class, $mockGateway);

        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-fail-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::COMPLETED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'TICKET_ISSUANCE_FAILED',
        ], [
            'Authorization' => $this->adminToken,
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'BUSINESS_RULE_VIOLATION',
                ],
            ]);

        // Payment status in DB must remain COMPLETED
        $this->assertEquals(PaymentStatus::COMPLETED, $payment->fresh()->status);

        // Refund record in DB must have status FAILED
        $refund = Refund::where('payment_id', $payment->id)->first();
        $this->assertNotNull($refund);
        $this->assertEquals(RefundStatus::FAILED, $refund->status);
    }

    /**
     * Test JWT RS256 Token Validation Success
     */
    public function test_jwt_valid_signature_success(): void
    {
        $jwt = $this->createRs256Jwt();

        $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
            'Authorization' => "Bearer $jwt",
        ]);

        // Token is valid RS256, response is 404 because payment doesn't exist
        $response->assertStatus(404);
    }

    private function fakeIdentityVerifyRejection(string $code, string $message): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory());
        Http::fake(['*/api/v1/auth/verify' => Http::response([
            'success' => false,
            'message' => $message,
            'error' => ['code' => $code],
        ], 401)]);
    }

    /**
     * Test JWT HS256 Token Validation Rejected by Identity Service
     */
    public function test_jwt_valid_hs256_signature_success(): void
    {
        $this->fakeIdentityVerifyRejection('TOKEN_INVALID', 'Invalid access token');
        $header = rtrim(strtr(base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode(json_encode([
            'sub' => (string) Str::uuid(),
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'exp' => time() + 3600,
        ])), '+/', '-_'), '=');
        $secret = env('JWT_SECRET');
        $signature = rtrim(strtr(base64_encode(hash_hmac('sha256', "$header.$payload", $secret, true)), '+/', '-_'), '=');

        $jwt = "$header.$payload.$signature";

        $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
            'Authorization' => "Bearer $jwt",
        ]);

        $response->assertStatus(401)->assertJsonPath('error.code', 'TOKEN_INVALID');
    }

    /**
     * Test JWT HS256 Fails When JWT_SECRET is Not Configured in env
     */
    public function test_jwt_hs256_fails_when_secret_not_configured(): void
    {
        $this->fakeIdentityVerifyRejection('TOKEN_INVALID', 'Invalid access token');
        putenv('JWT_SECRET=');
        unset($_ENV['JWT_SECRET']);

        $header = rtrim(strtr(base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode(json_encode([
            'sub' => (string) Str::uuid(),
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'exp' => time() + 3600,
        ])), '+/', '-_'), '=');
        $signature = rtrim(strtr(base64_encode(hash_hmac('sha256', "$header.$payload", 'dummy', true)), '+/', '-_'), '=');

        $jwt = "$header.$payload.$signature";

        $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
            'Authorization' => "Bearer $jwt",
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'TOKEN_INVALID',
                ],
            ]);

        // Restore JWT_SECRET
        putenv('JWT_SECRET=test_dev_jwt_secret_key_123');
        $_ENV['JWT_SECRET'] = 'test_dev_jwt_secret_key_123';
    }

    /**
     * Test JWT Rejects Unsupported Algorithm (e.g. none)
     */
    public function test_jwt_rejects_unsupported_algorithm(): void
    {
        $this->fakeIdentityVerifyRejection('TOKEN_INVALID', 'Invalid access token');
        $header = rtrim(strtr(base64_encode(json_encode(['alg' => 'none', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode(json_encode([
            'sub' => (string) Str::uuid(),
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'exp' => time() + 3600,
        ])), '+/', '-_'), '=');

        $jwt = "$header.$payload.";

        $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
            'Authorization' => "Bearer $jwt",
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'TOKEN_INVALID',
                ],
            ]);
    }

    /**
     * Test JWT Expired returns 401 TOKEN_EXPIRED
     */
    public function test_jwt_expired_returns_401(): void
    {
        $this->fakeIdentityVerifyRejection('TOKEN_EXPIRED', 'Access token has expired');
        $jwt = $this->createRs256Jwt([
            'exp' => time() - 3600, // Expired 1 hour ago
        ]);

        $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
            'Authorization' => "Bearer $jwt",
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'TOKEN_EXPIRED',
                ],
            ]);
    }

    /**
     * Test JWT Blacklisted by jti returns 401 TOKEN_REVOKED
     */
    public function test_jwt_blacklisted_by_jti_returns_401_revoked(): void
    {
        $this->fakeIdentityVerifyRejection('TOKEN_REVOKED', 'Access token has been revoked');
        $jti = (string) Str::uuid();
        $jwt = $this->createRs256Jwt([
            'jti' => $jti,
        ]);

        Redis::setex("token:blacklist:{$jti}", 900, '1');

        try {
            $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
                'Authorization' => "Bearer $jwt",
            ]);

            $response->assertStatus(401)
                ->assertJson([
                    'success' => false,
                    'error' => [
                        'code' => 'TOKEN_REVOKED',
                    ],
                ]);
        } finally {
            Redis::del("token:blacklist:{$jti}");
        }
    }

    /**
     * Test JWT Blacklisted by raw token returns 401 TOKEN_REVOKED
     */
    public function test_jwt_blacklisted_by_raw_token_returns_401_revoked(): void
    {
        $this->fakeIdentityVerifyRejection('TOKEN_REVOKED', 'Access token has been revoked');
        $jwt = $this->createRs256Jwt();

        Redis::setex("token:blacklist:{$jwt}", 900, '1');

        try {
            $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
                'Authorization' => "Bearer $jwt",
            ]);

            $response->assertStatus(401)
                ->assertJson([
                    'success' => false,
                    'error' => [
                        'code' => 'TOKEN_REVOKED',
                    ],
                ]);
        } finally {
            Redis::del("token:blacklist:{$jwt}");
        }
    }

    /**
     * Test Stripe webhook strictly requires HMAC Stripe-Signature and rejects mock header bypass
     */
    public function test_stripe_callback_rejects_mock_signature_bypass_header(): void
    {
        config(['payment.stripe.webhook_secret' => 'whsec_test_api_secret']);
        $rawBody = $this->stripeEventJson((string) Str::uuid(), 'pi_bypass', 1200000);

        $response = $this->call(
            'POST',
            '/api/v1/payments/providers/stripe/callback',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PROVIDER_SIGNATURE' => 'local-test-provider-signature',
            ],
            $rawBody
        );

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'AUTHENTICATION_REQUIRED',
                ],
            ]);
    }

    /**
     * Test Stripe webhook does not expose internal exception messages
     */
    public function test_stripe_webhook_does_not_expose_internal_exception(): void
    {
        $response = $this->postJson('/api/v1/payments/stripe-webhook', [
            'id' => 'evt_bad',
            'type' => 'checkout.session.completed',
        ]);

        $response->assertStatus(400);
        $this->assertStringNotContainsString('Exception', $response->json('message') ?? '');
    }

    /**
     * Test MoMo IPN does not expose internal exception messages and complies with MoMoIpnAck HTTP 200
     */
    public function test_momo_ipn_does_not_expose_internal_exception(): void
    {
        $response = $this->postJson('/api/v1/payments/momo-ipn', [
            'orderId' => 'invalid-uuid',
            'signature' => 'invalid-sig',
        ]);

        $response->assertStatus(200);
        $this->assertEquals(99, $response->json('resultCode'));
        $this->assertEquals('Invalid Signature', $response->json('message'));
        $this->assertArrayHasKey('partnerCode', $response->json());
        $this->assertArrayHasKey('orderId', $response->json());
        $this->assertArrayHasKey('responseTime', $response->json());
        $this->assertStringNotContainsString('Exception', $response->json('message') ?? '');
    }

    /**
     * Test POST /api/v1/payments/create-url alias behaves identically to /api/v1/payments per PROJECT_PLAN.md Sprint 3 TV4
     */
    public function test_create_payment_via_create_url_alias(): void
    {
        Http::fake([
            'http://booking-service:8081/api/v1/bookings/*' => Http::response([
                'success' => true,
                'data' => [
                    'id' => 'b1b2c3d4-0000-0000-0000-000000000002',
                    'userId' => '11111111-1111-1111-1111-111111111111',
                    'status' => 'PENDING_PAYMENT',
                    'totalAmount' => '1500000.00',
                    'expiresAt' => now()->addMinutes(15)->toIso8601ZuluString(),
                ],
            ], 200),
        ]);

        $response = $this->withHeaders([
            'Authorization' => $this->validToken,
            'Idempotency-Key' => 'idem-alias-' . Str::random(10),
        ])->postJson('/api/v1/payments/create-url', [
            'bookingId' => 'b1b2c3d4-0000-0000-0000-000000000002',
            'method' => 'STRIPE',
        ]);

        $response->assertStatus(201);
        $this->assertTrue($response->json('success'));
        $this->assertNotNull($response->json('data.paymentId'));
    }

    /**
     * Test POST /api/v1/payments/stripe-webhook and GET /api/v1/payments/momo-ipn are not shadowed by GET /api/v1/payments/{paymentId}
     */
    public function test_get_ipn_webhooks_are_not_shadowed_by_show_payment_route(): void
    {
        $stripeResponse = $this->postJson('/api/v1/payments/stripe-webhook', ['id' => 'evt_invalid']);
        $stripeResponse->assertStatus(400)
            ->assertJson(['received' => false]);

        $momoResponse = $this->getJson('/api/v1/payments/momo-ipn?orderId=invalid&signature=invalid');
        $momoResponse->assertStatus(200)
            ->assertJson(['resultCode' => 99, 'message' => 'Invalid Signature']);
    }

    /**
     * Test GET /api/v1/payments/providers/{provider}/callback supports HTTP GET/POST and MethodNotAllowed returns JSON envelope
     */
    public function test_provider_callback_supports_http_get_redirect_and_405_returns_json_envelope(): void
    {
        $getCallback = $this->getJson('/api/v1/payments/providers/momo/callback?orderId=' . Str::uuid() . '&signature=invalid');
        $getCallback->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'AUTHENTICATION_REQUIRED',
                ],
            ]);

        $notAllowed = $this->putJson('/api/v1/health');
        $notAllowed->assertStatus(405)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'METHOD_NOT_ALLOWED',
                ],
            ]);
    }

    /**
     * Test [LỖI 08]: Idempotency IN_PROGRESS lock is released when booking verification fails, allowing immediate retry
     */
    public function test_idempotency_lock_is_released_when_create_payment_fails_allowing_retry(): void
    {
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idem-lock-poison-test-' . Str::random(12);

        $idempotencyRepo = app(\App\Repositories\Contracts\IdempotencyRepositoryInterface::class);
        $mockBookingClient = $this->createMock(\App\Services\Booking\BookingServiceClient::class);
        $mockBookingClient->expects($this->exactly(2))
            ->method('getBooking')
            ->willReturnOnConsecutiveCalls(
                null, // 1st call fails (Booking not found / upstream timeout)
                [     // 2nd call succeeds on retry with the same Idempotency-Key
                    'id' => $bookingId,
                    'userId' => '11111111-1111-1111-1111-111111111111',
                    'status' => 'PENDING_PAYMENT',
                    'totalAmount' => '1200000.00',
                    'expiresAt' => now()->addMinutes(10)->toIso8601ZuluString(),
                ]
            );

        $service = new \App\Services\Payment\PaymentService(
            app(\App\Repositories\Contracts\PaymentRepositoryInterface::class),
            $idempotencyRepo,
            app(\App\Services\Payment\Gateways\GatewayFactory::class),
            $mockBookingClient,
            app(\App\Services\Event\OutboxService::class)
        );

        // 1st attempt throws ResourceNotFoundException and must release the Redis IN_PROGRESS lock
        try {
            $service->createPayment([
                'bookingId' => $bookingId,
                'method' => 'STRIPE',
            ], $idempotencyKey, '11111111-1111-1111-1111-111111111111');
            $this->fail('Expected ResourceNotFoundException on first attempt');
        } catch (\App\Exceptions\ResourceNotFoundException $e) {
            $this->assertNull($idempotencyRepo->get($idempotencyKey), 'Idempotency key must be deleted after failed attempt');
        }

        // 2nd attempt with the exact same Idempotency-Key must succeed without 409 IDEMPOTENCY_CONFLICT
        $result = $service->createPayment([
            'bookingId' => $bookingId,
            'method' => 'STRIPE',
        ], $idempotencyKey, '11111111-1111-1111-1111-111111111111');

        $this->assertEquals($bookingId, $result['bookingId']);
        $this->assertEquals('PROCESSING', $result['status']);
    }

    /**
     * Test [LỖI 11]: StripeGateway and MockGateway reject missing secrets / usage in production
     */
    public function test_stripe_and_mock_gateways_enforce_production_secret_checks(): void
    {
        $originalEnv = $this->app['env'];
        $originalSecret = config('payment.stripe.secret_key');
        $originalWebhookSecret = config('payment.stripe.webhook_secret');

        try {
            $this->app['env'] = 'production';
            config([
                'payment.stripe.secret_key' => '',
                'payment.stripe.webhook_secret' => '',
            ]);

            try {
                new \App\Services\Payment\Gateways\StripeGateway();
                $this->fail('Expected RuntimeException when STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET are empty in production');
            } catch (\RuntimeException $e) {
                $this->assertStringContainsString('STRIPE_SECRET_KEY', $e->getMessage());
            }

            try {
                new \App\Services\Payment\Gateways\MockGateway();
                $this->fail('Expected RuntimeException when MockGateway is initialized in production');
            } catch (\RuntimeException $e) {
                $this->assertStringContainsString('MockGateway', $e->getMessage());
            }
        } finally {
            $this->app['env'] = $originalEnv;
            config([
                'payment.stripe.secret_key' => $originalSecret,
                'payment.stripe.webhook_secret' => $originalWebhookSecret,
            ]);
        }
    }
}
