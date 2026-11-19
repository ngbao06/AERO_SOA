<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Services\Booking\BookingServiceClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class InternalPaymentVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_verify_reference_rejects_missing_or_wrong_internal_credentials(): void
    {
        config(['services.booking.internal_secret' => 'internal-test-secret']);

        // Missing headers -> 401
        $this->getJson('/api/v1/internal/payments/verify-reference/TX-123')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'AUTHENTICATION_REQUIRED');

        // Missing secret -> 401
        $this->withHeaders(['X-Internal-Service' => 'booking-seat-service'])
            ->getJson('/api/v1/internal/payments/verify-reference/TX-123')
            ->assertStatus(401);

        // Wrong secret -> 403
        $this->withHeaders([
            'X-Internal-Service' => 'booking-seat-service',
            'X-Internal-Secret' => 'wrong-secret',
        ])->getJson('/api/v1/internal/payments/verify-reference/TX-123')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_verify_reference_returns_authoritative_payment_details_with_valid_secret(): void
    {
        config(['services.booking.internal_secret' => 'internal-test-secret']);
        $bookingId = (string) Str::uuid();
        $userId = (string) Str::uuid();

        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem-' . Str::uuid(),
            'amount' => '1500000.00',
            'method' => PaymentMethod::VNPAY,
            'status' => PaymentStatus::COMPLETED,
            'provider_transaction_id' => 'VNP-UPGRADE-999',
            'expires_at' => now()->addMinutes(5),
        ]);

        $mockBooking = $this->mock(BookingServiceClient::class);
        $mockBooking->shouldReceive('getBooking')
            ->with($bookingId)
            ->andReturn([
                'id' => $bookingId,
                'userId' => $userId,
                'status' => 'CONFIRMED',
            ]);

        $headers = [
            'X-Internal-Service' => 'booking-seat-service',
            'X-Internal-Secret' => 'internal-test-secret',
        ];

        // Lookup by provider_transaction_id
        $this->withHeaders($headers)
            ->getJson('/api/v1/internal/payments/verify-reference/VNP-UPGRADE-999')
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.paymentId', (string) $payment->id)
            ->assertJsonPath('data.bookingId', $bookingId)
            ->assertJsonPath('data.userId', $userId)
            ->assertJsonPath('data.amount', '1500000.00')
            ->assertJsonPath('data.currency', 'VND')
            ->assertJsonPath('data.status', 'COMPLETED');

        // Lookup by payment UUID
        $this->withHeaders($headers)
            ->getJson("/api/v1/internal/payments/verify-reference/{$payment->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.providerTransactionId', 'VNP-UPGRADE-999');

        // Unknown reference -> 404
        $this->withHeaders($headers)
            ->getJson('/api/v1/internal/payments/verify-reference/UNKNOWN-REF')
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'RESOURCE_NOT_FOUND');
    }
}
