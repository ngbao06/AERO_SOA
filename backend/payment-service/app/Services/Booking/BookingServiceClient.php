<?php

namespace App\Services\Booking;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class BookingServiceClient
{
    protected ?string $baseUrl;
    protected ?string $internalSecret;

    public function __construct()
    {
        $url = config('services.booking.url') ?? env('BOOKING_SERVICE_URL');
        $this->baseUrl = $url ? rtrim((string) $url, '/') : null;
        $this->internalSecret = config('services.booking.internal_secret') ?? env('INTERNAL_SERVICE_SECRET');
    }

    /**
     * Fetch booking details from Booking & Seat Service
     */
    public function getBooking(string $bookingId): ?array
    {
        if (!Str::isUuid($bookingId) || empty($this->baseUrl)) {
            return null;
        }

        try {
            $headers = ['Accept' => 'application/json'];
            if (!empty($this->internalSecret)) {
                $headers['X-Internal-Service'] = 'payment-service';
                $headers['X-Internal-Secret'] = (string) $this->internalSecret;
            }

            $response = Http::timeout(3)
                ->withHeaders($headers)
                ->get("{$this->baseUrl}/api/v1/bookings/{$bookingId}");

            if ($response->successful()) {
                $body = $response->json();
                $data = $body['data'] ?? null;
                if (is_array($data)) {
                    $rawAmount = $data['totalAmount'] ?? $data['subtotalAmount'] ?? null;

                    return [
                        'id' => isset($data['id']) ? (string) $data['id'] : null,
                        'userId' => isset($data['userId']) ? (string) $data['userId'] : null,
                        'status' => isset($data['status']) ? (string) $data['status'] : null,
                        'totalAmount' => $rawAmount !== null ? number_format((float) $rawAmount, 2, '.', '') : null,
                        'expiresAt' => $data['expiresAt'] ?? null,
                    ];
                }
            }
        } catch (\Throwable $e) {
            Log::warning("BookingServiceClient: unable to reach Booking Service at {$this->baseUrl}: " . $e->getMessage());
        }

        return null;
    }
}
