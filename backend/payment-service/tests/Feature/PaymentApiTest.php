<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\Payment;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;

class PaymentApiTest extends TestCase
{
    use RefreshDatabase;

    protected string $validToken = 'Bearer valid-test-token';
    protected string $adminToken = 'Bearer valid-admin-token';

    /**
     * Test Health Endpoint
     */
    public function test_health_check_returns_ok(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'ok',
                'service' => 'payment-service',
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
            'idempotency_key' => $idempotencyKey,
            'status' => 'PROCESSING',
        ]);
    }

    /**
     * Test Idempotency: Replaying same key with same payload returns original result
     */
    public function test_idempotency_replays_same_response_on_identical_request(): void
    {
        $bookingId = (string) Str::uuid();
        $idempotencyKey = 'idempotency-key-replay-' . Str::random(16);

        $resp1 = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'VNPAY',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $resp1->assertStatus(201);
        $paymentId1 = $resp1->json('data.paymentId');

        // Repeat with identical key and payload
        $resp2 = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId,
            'method' => 'VNPAY',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $resp2->assertStatus(201);
        $this->assertEquals($paymentId1, $resp2->json('data.paymentId'));
    }

    /**
     * Test Idempotency Conflict: Same key with different payload returns 409
     */
    public function test_idempotency_conflict_returns_409(): void
    {
        $bookingId1 = (string) Str::uuid();
        $bookingId2 = (string) Str::uuid();
        $idempotencyKey = 'idempotency-key-conflict-' . Str::random(16);

        // First request
        $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId1,
            'method' => 'VNPAY',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ])->assertStatus(201);

        // Second request with SAME idempotency key but DIFFERENT bookingId
        $conflictResp = $this->postJson('/api/v1/payments', [
            'bookingId' => $bookingId2,
            'method' => 'MOMO',
        ], [
            'Authorization' => $this->validToken,
            'Idempotency-Key' => $idempotencyKey,
        ]);

        $conflictResp->assertStatus(409)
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
            'idempotency_key' => 'idempotency-get-test-' . Str::random(16),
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
                    'paymentId' => (string) $payment->id,
                    'bookingId' => (string) $payment->booking_id,
                    'status' => 'PROCESSING',
                ],
            ]);
    }

    /**
     * Test Get Non-existent Payment returns 404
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
     * Test Get Payment by Booking ID
     */
    public function test_get_booking_payment_success(): void
    {
        $bookingId = (string) Str::uuid();
        Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idempotency-booking-test-' . Str::random(16),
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
                    'bookingId' => $bookingId,
                    'status' => 'PROCESSING',
                ],
            ]);
    }

    /**
     * Test Cancel Payment (PROCESSING status)
     */
    public function test_cancel_processing_payment_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-cancel-test-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/cancel", [
            'reason' => 'Passenger changed mind',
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
     * Test Cancel Already Cancelled Payment returns 409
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
     * Test IPN Webhook Callback (Mock Provider)
     */
    public function test_webhook_callback_mock_success(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-test-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson('/api/v1/payments/providers/mock/callback', [
            'paymentId' => (string) $payment->id,
            'status' => 'SUCCESS',
            'amount' => 1200000.00,
            'transactionReference' => 'MOCK_TXN_9999',
            'signature' => 'test_mock_signature_valid',
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'COMPLETED',
            'provider_transaction_id' => 'MOCK_TXN_9999',
        ]);
    }

    /**
     * Test IPN Webhook Invalid Signature returns 400
     */
    public function test_webhook_callback_invalid_signature_returns_400(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-webhook-fail-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson('/api/v1/payments/providers/mock/callback', [
            'paymentId' => (string) $payment->id,
            'status' => 'SUCCESS',
            'signature' => 'invalid-fake-signature',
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
     * Test Refund: Non-Admin receives 403
     */
    public function test_refund_requires_admin_role(): void
    {
        $payment = Payment::create([
            'booking_id' => (string) Str::uuid(),
            'idempotency_key' => 'idempotency-refund-auth-' . Str::random(16),
            'amount' => '1200000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'expires_at' => now()->addMinutes(5),
        ]);

        $response = $this->postJson("/api/v1/payments/{$payment->id}/refund", [
            'reason' => 'Flight cancelled',
            'amount' => '1200000.00',
        ], [
            'Authorization' => $this->validToken, // PASSENGER role only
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
     * Test Refund: Completed Payment by Admin (Happy Path)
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
            'amount' => '1200000.00',
        ], [
            'Authorization' => $this->adminToken,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'status' => 'REFUNDED',
                    'amount' => '1200000.00',
                ],
            ]);

        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => 'REFUNDED',
        ]);

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $payment->id,
            'amount' => 1200000.00,
            'status' => 'REFUNDED',
        ]);
    }

    /**
     * Test Refund: Exceeding amount returns 422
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
            'amount' => '2000000.00', // Exceeds 1,200,000.00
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
}
