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

class PaymentApiTest extends TestCase
{
    use RefreshDatabase;

    protected string $validToken = 'Bearer valid-test-token';
    protected string $adminToken = 'Bearer valid-admin-token';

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
            'method' => 'VNPAY',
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
            'method' => 'VNPAY',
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
            'method' => 'VNPAY',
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
            'method' => 'VNPAY',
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
     * Test Normal Create Payment (Happy Path)
     */
    public function test_create_payment_success(): void
    {
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idempotency-key-test-' . Str::random(16);

        $response = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'VNPAY',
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
                    'method' => 'VNPAY',
                    'status' => 'PROCESSING',
                ],
            ]);

        $this->assertDatabaseHas('payments', [
            'booking_id' => $bookingId,
            'method' => 'VNPAY',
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
            'method' => 'VNPAY',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $res1->assertStatus(201);
        $paymentId1 = $res1->json('data.paymentId');

        $res2 = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'VNPAY',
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
            'method' => 'VNPAY',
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
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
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
                ],
            ]);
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
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->getJson("/api/v1/bookings/{$bookingId}/payment", [
            'Authorization' => $this->validToken,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'paymentId' => $payment->id,
                    'bookingId' => $bookingId,
                ],
            ]);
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
            'method' => PaymentMethod::VNPAY,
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
                'data' => [
                    'status' => 'CANCELLED',
                ],
            ]);

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'CANCELLED',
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
            'method' => PaymentMethod::VNPAY,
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
     * Test Webhook IPN Callback Success
     */
    public function test_webhook_callback_mock_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson('/api/v1/payments/providers/mock/callback', [
            'paymentId' => $payment->id,
            'status' => 'SUCCESS',
            'amount' => 1200000.00,
            'transactionReference' => 'MOCK_TXN_001',
            'signature' => 'test_mock_signature_valid',
        ]);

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
     * Test Webhook IPN Callback with Invalid Signature returns 400
     */
    public function test_webhook_callback_invalid_signature_returns_400(): void
    {
        $response = $this->postJson('/api/v1/payments/providers/mock/callback', [
            'paymentId' => (string) Str::uuid(),
            'status' => 'SUCCESS',
            'amount' => 1200000.00,
            'signature' => 'invalid_signature_here',
        ]);

        $response->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'INVALID_CHECKSUM',
                ],
            ]);
    }

    /**
     * Test Webhook IPN Callback Deduplication
     */
    public function test_webhook_callback_deduplication(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-dedup-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $payload = [
            'paymentId' => $payment->id,
            'status' => 'SUCCESS',
            'amount' => 1200000.00,
            'transactionReference' => 'MOCK_TXN_DEDUP',
            'signature' => 'test_mock_signature_valid',
        ];

        // 1st call
        $this->postJson('/api/v1/payments/providers/mock/callback', $payload)->assertStatus(200);

        // 2nd duplicate call
        $res2 = $this->postJson('/api/v1/payments/providers/mock/callback', $payload);
        $res2->assertStatus(200);
        $this->assertStringContainsString('deduplicated', strtolower($res2->json('message')));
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
            'method' => PaymentMethod::VNPAY,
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
     * Test Refund: Full Refund Returns 202 Accepted
     */
    public function test_refund_completed_payment_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-ok-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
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
                    'amount' => '1200000.00',
                    'reason' => 'TICKET_ISSUANCE_FAILED',
                    'status' => 'REFUNDED',
                ],
            ]);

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
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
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
            'method' => PaymentMethod::VNPAY,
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
     * Test JWT HS256 Token Validation
     */
    public function test_jwt_valid_signature_success(): void
    {
        $header = base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $payload = base64_encode(json_encode([
            'sub' => (string) Str::uuid(),
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'exp' => time() + 3600,
        ]));
        $secret = env('JWT_SECRET', 'super_secret_jwt_key_for_aero_soa_dev_2026');
        $signature = base64_encode(hash_hmac('sha256', "$header.$payload", $secret, true));

        $jwt = "$header.$payload.$signature";

        $response = $this->getJson('/api/v1/payments/' . Str::uuid(), [
            'Authorization' => "Bearer $jwt",
        ]);

        // Token is valid, response is 404 because payment doesn't exist
        $response->assertStatus(404);
    }

    /**
     * Test JWT Expired returns 401 TOKEN_EXPIRED
     */
    public function test_jwt_expired_returns_401(): void
    {
        $header = base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $payload = base64_encode(json_encode([
            'sub' => (string) Str::uuid(),
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['PASSENGER'],
            'iss' => 'aero-identity-service',
            'exp' => time() - 3600, // Expired 1 hour ago
        ]));
        $secret = env('JWT_SECRET', 'super_secret_jwt_key_for_aero_soa_dev_2026');
        $signature = base64_encode(hash_hmac('sha256', "$header.$payload", $secret, true));

        $jwt = "$header.$payload.$signature";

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
}
