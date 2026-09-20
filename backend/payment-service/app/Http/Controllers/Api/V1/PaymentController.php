<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreatePaymentRequest;
use App\Http\Requests\RefundPaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Http\Responses\ApiResponse;
use App\Models\Payment;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    use ApiResponse;

    public function store(CreatePaymentRequest $request)
    {
        // Business logic to be implemented
        return $this->successResponse(
            [
                'paymentId' => 'mock-uuid', 
                'bookingId' => $request->validated('bookingId'),
                'amount' => '1200000.00',
                'method' => $request->validated('method'),
                'status' => 'PROCESSING',
                'checkoutUrl' => 'https://provider.example/checkout',
                'expiresAt' => now()->addMinutes(15)->toIso8601ZuluString(),
            ],
            'Payment created successfully',
            201
        );
    }

    public function show(string $paymentId)
    {
        $payment = Payment::findOrFail($paymentId);
        return $this->successResponse(
            new PaymentResource($payment),
            'Payment retrieved successfully'
        );
    }

    public function getBookingPayment(string $bookingId)
    {
        $payment = Payment::where('booking_id', $bookingId)->firstOrFail();
        return $this->successResponse(
            new PaymentResource($payment),
            'Payment retrieved successfully'
        );
    }

    public function cancel(string $paymentId)
    {
        // Cancel logic
        return $this->successResponse(
            null,
            'Payment cancelled successfully'
        );
    }

    public function refund(RefundPaymentRequest $request, string $paymentId)
    {
        // Refund logic
        return $this->successResponse(
            null,
            'Payment refunded successfully'
        );
    }

    public function callback(Request $request, string $provider)
    {
        // Webhook processing
        return response()->json(['message' => 'Callback processed']);
    }
}
