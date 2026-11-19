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
        $url = config('services.booking.url') ?: (getenv('BOOKING_SERVICE_URL') ?: null);
        $this->baseUrl = $url ? rtrim((string) $url, '/') : null;
        $this->internalSecret = config('services.booking.internal_secret') ?: (getenv('INTERNAL_SERVICE_SECRET') ?: null);
    }

    /**
     * Fetch booking details from Booking & Seat Service
     */
    public function getBooking(string $bookingId, ?string $userId = null): ?array
    {
        if (!Str::isUuid($bookingId)) {
            return null;
        }

        if (empty($this->baseUrl)) {
            return null;
        }

        try {
            $effectiveUserId = $userId;
            if (empty($effectiveUserId) && function_exists('request') && request()) {
                $effectiveUserId = request()->attributes->get('userId') ?? request()->header('X-User-Id');
            }
            if (empty($effectiveUserId) || !Str::isUuid((string) $effectiveUserId)) {
                $effectiveUserId = '00000000-0000-0000-0000-000000000000';
            }

            $headers = [
                'Accept' => 'application/json',
                'X-User-Id' => (string) $effectiveUserId,
                'X-User-Roles' => 'ADMIN,SERVICE',
            ];
            if (!empty($this->internalSecret)) {
                $headers['X-Internal-Service'] = 'payment-service';
                $headers['X-Internal-Secret'] = (string) $this->internalSecret;
            }

            $response = Http::connectTimeout(2.0)
                ->timeout(5.0)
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
                        'sagaId' => isset($data['sagaId']) && Str::isUuid((string) $data['sagaId']) ? (string) $data['sagaId'] : null,
                    ];
                }
            } else {
                $sanitizedBody = \App\Services\Security\SensitiveDataMasker::maskString($response->body());
                Log::warning("BookingServiceClient: HTTP {$response->status()} from Booking Service for booking {$bookingId}: {$sanitizedBody}");
            }
        } catch (\Throwable $e) {
            $sanitizedMsg = \App\Services\Security\SensitiveDataMasker::maskString($e->getMessage());
            Log::warning("BookingServiceClient: unable to reach Booking Service at {$this->baseUrl}: {$sanitizedMsg}");
        }

        return null;
    }
}
