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

    // 2. Provider Webhook / IPN Callback (Public - Registered BEFORE parameterized {paymentId} routes to prevent route shadowing)
    $allowedProviders = app()->environment('local', 'testing')
        ? ['vnpay', 'momo', 'bank_transfer', 'mock']
        : ['vnpay', 'momo', 'bank_transfer'];

    Route::match(['GET', 'POST'], '/payments/providers/{provider}/callback', [PaymentController::class, 'callback'])
        ->whereIn('provider', $allowedProviders);

    Route::match(['GET', 'POST'], '/payments/vnpay-ipn', [PaymentController::class, 'vnpayIpn']);
    Route::match(['GET', 'POST'], '/payments/momo-ipn', [PaymentController::class, 'momoIpn']);
    Route::post('/payments/webhook/ipn', [PaymentController::class, 'vnpayIpn']);

    // 3. Mock Payment Gateway (Sandbox simulation for testing without internet - strictly restricted to local/testing)
    if (app()->environment('local', 'testing')) {
        Route::match(['GET', 'POST'], '/payments/mock-checkout', [PaymentController::class, 'mockCheckout']);
        Route::post('/payments/mock-simulate', [PaymentController::class, 'mockSimulate']);
    }

    // 4. Authenticated Endpoints (Bearer token required)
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
        // Standard endpoint per APIs.md & payment_contract.yaml:
        Route::post('/payments', [PaymentController::class, 'store'])
            ->middleware(EnsureIdempotency::class);
        // Alias endpoint per PROJECT_PLAN.md Sprint 3 TV4:
        Route::post('/payments/create-url', [PaymentController::class, 'store'])
            ->middleware(EnsureIdempotency::class);

        // Status queries (constrained with whereUuid to prevent shadowing static routes)
        Route::get('/payments/{paymentId}', [PaymentController::class, 'show'])
            ->whereUuid('paymentId');
        Route::get('/bookings/{bookingId}/payment', [PaymentController::class, 'getBookingPayment'])
            ->whereUuid('bookingId');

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
        Route::post('/payments/{paymentId}/cancel', [PaymentController::class, 'cancel'])
            ->whereUuid('paymentId');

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
            ->whereUuid('paymentId')
            ->middleware(RequireAdminRole::class);
    });
});
