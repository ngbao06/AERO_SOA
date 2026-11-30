<?php

namespace Tests\Unit;

use Tests\TestCase;
use App\Services\Booking\BookingServiceClient;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class BookingServiceClientTest extends TestCase
{
    public function test_returns_null_when_booking_id_is_not_uuid(): void
    {
        $client = new BookingServiceClient();
        $result = $client->getBooking('invalid-uuid');

        $this->assertNull($result);
    }

    public function test_fetches_booking_via_http_when_configured(): void
    {
        $bookingId = (string) Str::uuid();
        config([
            'services.booking.url' => 'http://mock-booking-service:8081',
            'services.booking.internal_secret' => 'test-secret-123',
        ]);

        Http::fake([
            'http://mock-booking-service:8081/api/v1/bookings/*' => Http::response([
                'success' => true,
                'data' => [
                    'id' => $bookingId,
                    'userId' => '22222222-2222-2222-2222-222222222222',
                    'status' => 'PENDING_PAYMENT',
                    'totalAmount' => '2500000.00',
                    'expiresAt' => '2026-10-05T12:00:00Z',
                    'sagaId' => '33333333-3333-3333-3333-333333333333',
                ],
            ], 200),
        ]);

        $client = new BookingServiceClient();
        $result = $client->getBooking($bookingId);

        $this->assertNotNull($result);
        $this->assertEquals($bookingId, $result['id']);
        $this->assertEquals('22222222-2222-2222-2222-222222222222', $result['userId']);
        $this->assertEquals('2500000.00', $result['totalAmount']);
        $this->assertEquals('33333333-3333-3333-3333-333333333333', $result['sagaId']);

        Http::assertSent(function ($request) use ($bookingId) {
            return $request->url() === "http://mock-booking-service:8081/api/v1/bookings/{$bookingId}"
                && $request->header('X-Internal-Service')[0] === 'payment-service'
                && $request->header('X-Internal-Secret')[0] === 'test-secret-123'
                && !empty($request->header('X-User-Id')[0])
                && $request->header('X-User-Roles')[0] === 'ADMIN,SERVICE';
        });
    }

    public function test_returns_null_when_booking_service_returns_404(): void
    {
        $bookingId = (string) Str::uuid();
        config([
            'services.booking.url' => 'http://mock-booking-service:8081',
            'services.booking.internal_secret' => 'test-secret-123',
        ]);

        Http::fake([
            'http://mock-booking-service:8081/api/v1/bookings/*' => Http::response([
                'success' => false,
                'error' => ['code' => 'RESOURCE_NOT_FOUND'],
            ], 404),
        ]);

        $client = new BookingServiceClient();
        $result = $client->getBooking($bookingId);

        $this->assertNull($result);
    }

    public function test_returns_null_when_url_not_configured(): void
    {
        $bookingId = (string) Str::uuid();
        config([
            'services.booking.url' => null,
            'services.booking.internal_secret' => null,
        ]);
        putenv('BOOKING_SERVICE_URL');
        unset($_ENV['BOOKING_SERVICE_URL']);

        $client = new BookingServiceClient();
        $result = $client->getBooking($bookingId);

        $this->assertNull($result);
    }

    public function test_sets_null_for_missing_fields_without_default_values(): void
    {
        $bookingId = (string) Str::uuid();
        config([
            'services.booking.url' => 'http://mock-booking-service:8081',
            'services.booking.internal_secret' => 'test-secret-123',
        ]);

        Http::fake([
            'http://mock-booking-service:8081/api/v1/bookings/*' => Http::response([
                'success' => true,
                'data' => [
                    // Empty data with no fields provided
                ],
            ], 200),
        ]);

        $client = new BookingServiceClient();
        $result = $client->getBooking($bookingId);

        $this->assertNotNull($result);
        $this->assertNull($result['id']);
        $this->assertNull($result['userId']);
        $this->assertNull($result['status']);
        $this->assertNull($result['totalAmount']);
        $this->assertNull($result['expiresAt']);
        $this->assertNull($result['sagaId']);
    }
}
