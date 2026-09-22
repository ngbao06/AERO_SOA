<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\PaymentController;

Route::prefix('v1')->group(function () {
    Route::post('/payments', [PaymentController::class, 'store']);
    Route::get('/payments/{paymentId}', [PaymentController::class, 'show']);
    Route::get('/bookings/{bookingId}/payment', [PaymentController::class, 'getBookingPayment']);
    Route::post('/payments/{paymentId}/cancel', [PaymentController::class, 'cancel']);
    Route::post('/payments/{paymentId}/refund', [PaymentController::class, 'refund']);
    Route::post('/payments/providers/{provider}/callback', [PaymentController::class, 'callback']);
});
