<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Middleware\EnsureIdempotency;
use App\Http\Middleware\VerifyJwtToken;
use App\Http\Middleware\RequireAdminRole;
use Illuminate\Support\Str;

Route::prefix('v1')->group(function () {
    // 1. Health check (Public)
    Route::get('/health', [PaymentController::class, 'health']);

    // 2. Authenticated Endpoints (Bearer token required)
    Route::middleware([VerifyJwtToken::class])->group(function () {
        // Fallback for missing paymentId in path
        Route::get('/payments', function () {
            return response()->json([
                'success' => false,
                'message' => 'Payment ID is required in URL path',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) Str::uuid(),
            ], 400);
        });

        // Create payment session (requires Idempotency-Key)
        Route::post('/payments', [PaymentController::class, 'store'])
            ->middleware(EnsureIdempotency::class);

        // Status queries
        Route::get('/payments/{paymentId}', [PaymentController::class, 'show']);
        Route::get('/bookings/{bookingId}/payment', [PaymentController::class, 'getBookingPayment']);

        // Cancel payment (PROCESSING only)
        Route::post('/payments/cancel', function () {
            return response()->json([
                'success' => false,
                'message' => 'Payment ID is required in URL path',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) Str::uuid(),
            ], 400);
        });
        Route::post('/payments/{paymentId}/cancel', [PaymentController::class, 'cancel']);

        // Refund payment (ADMIN or authenticated Saga internal call)
        Route::post('/payments/refund', function () {
            return response()->json([
                'success' => false,
                'message' => 'Payment ID is required in URL path',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) Str::uuid(),
            ], 400);
        });
        Route::post('/payments/{paymentId}/refund', [PaymentController::class, 'refund'])
            ->middleware(RequireAdminRole::class);
    });

    // 3. Provider Webhook / IPN Callback (POST only, signature verified, strictly limited providers)
    Route::post('/payments/providers/{provider}/callback', [PaymentController::class, 'callback'])
        ->whereIn('provider', ['vnpay', 'momo', 'bank_transfer', 'mock']);
});
