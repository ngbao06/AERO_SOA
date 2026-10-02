<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Middleware\EnsureIdempotency;
use App\Http\Middleware\VerifyJwtToken;
use App\Http\Middleware\RequireAdminRole;

Route::prefix('v1')->group(function () {
    // Health check (Public)
    Route::get('/health', [PaymentController::class, 'health']);

    // Authenticated Passenger / Owner Payment Endpoints
    Route::middleware([VerifyJwtToken::class])->group(function () {
        // Create payment session (requires Idempotency-Key)
        Route::post('/payments', [PaymentController::class, 'store'])
            ->middleware(EnsureIdempotency::class);
        Route::post('/payments/create', [PaymentController::class, 'store'])
            ->middleware(EnsureIdempotency::class);
        Route::post('/payments/create-url', [PaymentController::class, 'createUrl'])
            ->middleware(EnsureIdempotency::class);

        // Fallback for missing paymentId
        Route::get('/payments', function () {
            return response()->json([
                'success' => false,
                'message' => 'Payment ID is required',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) \Illuminate\Support\Str::uuid(),
            ], 400);
        });

        // Status queries
        Route::get('/payments/{paymentId}', [PaymentController::class, 'show']);
        Route::get('/payments/{paymentId}/status', [PaymentController::class, 'show']);
        Route::get('/bookings/{bookingId}/payment', [PaymentController::class, 'getBookingPayment']);

        // Cancel payment (PROCESSING only)
        Route::post('/payments/cancel', function () {
            return response()->json([
                'success' => false,
                'message' => 'Payment ID is required',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) \Illuminate\Support\Str::uuid(),
            ], 400);
        });
        Route::post('/payments/{paymentId}/cancel', [PaymentController::class, 'cancel']);

        // Refund payment (ADMIN or internal Saga)
        Route::post('/payments/refund', function () {
            return response()->json([
                'success' => false,
                'message' => 'Payment ID is required',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) \Illuminate\Support\Str::uuid(),
            ], 400);
        });
        Route::post('/payments/{paymentId}/refund', [PaymentController::class, 'refund'])
            ->middleware(RequireAdminRole::class);
    });

    // Provider Webhook / IPN Endpoints (Signature-verified, no User JWT)
    Route::match(['GET', 'POST'], '/payments/providers/{provider}/callback', [PaymentController::class, 'callback']);
    Route::match(['GET', 'POST'], '/payments/vnpay-ipn', function (\Illuminate\Http\Request $request, PaymentController $controller) {
        return $controller->callback($request, 'vnpay');
    });
    Route::match(['GET', 'POST'], '/payments/momo-ipn', function (\Illuminate\Http\Request $request, PaymentController $controller) {
        return $controller->callback($request, 'momo');
    });
    Route::post('/payments/webhook/ipn', function (\Illuminate\Http\Request $request, PaymentController $controller) {
        $provider = $request->input('vnp_TxnRef') ? 'vnpay' : ($request->input('orderId') ? 'momo' : 'vnpay');
        return $controller->callback($request, $provider);
    });

    // Mock Gateway helper for automated offline testing
    Route::get('/payments/mock-checkout', [PaymentController::class, 'mockCheckout']);
});
