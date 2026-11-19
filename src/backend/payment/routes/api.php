<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Middleware\EnsureIdempotency;
use App\Http\Middleware\VerifyInternalService;
use App\Http\Middleware\VerifyJwtToken;
use App\Http\Middleware\RequireAdminRole;

Route::prefix('v1')->group(function () {
    // 1. Health check (Public)
    Route::get('/health', [PaymentController::class, 'health']);

    // 1b. Internal service-to-service endpoints (blocked by API Gateway; requires X-Internal-Service + X-Internal-Secret)
    Route::middleware([VerifyInternalService::class])->group(function () {
        Route::get('/internal/payments/verify-reference/{reference}', [PaymentController::class, 'verifyReferenceInternal']);
    });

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
        // Admin Cashflow Summary & Payment Reconciliation (Sprint 8 TV4)
        Route::middleware([RequireAdminRole::class])->group(function () {
            Route::get('/admin/payments/summary', [PaymentController::class, 'summary']);
            Route::get('/payments/summary', [PaymentController::class, 'summary']);
            Route::post('/admin/payments/reconcile', [PaymentController::class, 'reconcile']);
            Route::post('/payments/reconcile', [PaymentController::class, 'reconcile']);
        });

        // Fallback for missing paymentId in path (controller action for route:cache compatibility)
        Route::get('/payments', [PaymentController::class, 'missingPaymentId']);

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
        Route::post('/payments/cancel', [PaymentController::class, 'missingPaymentId']);
        Route::post('/payments/{paymentId}/cancel', [PaymentController::class, 'cancel'])
            ->whereUuid('paymentId');

        // Refund payment (ADMIN or authenticated Saga internal call)
        Route::post('/payments/refund', [PaymentController::class, 'missingPaymentId']);
        Route::post('/payments/{paymentId}/refund', [PaymentController::class, 'refund'])
            ->whereUuid('paymentId')
            ->middleware(RequireAdminRole::class);
    });
});
