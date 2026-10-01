<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreatePaymentRequest;
use App\Http\Requests\RefundPaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Http\Responses\ApiResponse;
use App\Services\Payment\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected PaymentService $paymentService
    ) {}

    /**
     * Create payment session
     */
    public function store(CreatePaymentRequest $request): JsonResponse
    {
        $idempotencyKey = $request->header('Idempotency-Key')
            ?? $request->attributes->get('idempotency_key')
            ?? $request->input('idempotencyKey');

        $userId = $request->attributes->get('userId');

        $data = $this->paymentService->createPayment(
            $request->validated(),
            $idempotencyKey,
            $userId
        );

        return $this->successResponse(
            $data,
            'Payment session created successfully',
            201
        );
    }

    /**
     * Create payment URL (Week 3 deliverable alias)
     */
    public function createUrl(CreatePaymentRequest $request): JsonResponse
    {
        return $this->store($request);
    }

    /**
     * Get payment by ID
     */
    public function show(string $paymentId): JsonResponse
    {
        $payment = $this->paymentService->getPaymentById($paymentId);

        return $this->successResponse(
            new PaymentResource($payment),
            'Payment retrieved successfully'
        );
    }

    /**
     * Get payment by Booking ID
     */
    public function getBookingPayment(string $bookingId): JsonResponse
    {
        $payment = $this->paymentService->getPaymentByBookingId($bookingId);

        return $this->successResponse(
            new PaymentResource($payment),
            'Payment retrieved successfully'
        );
    }

    /**
     * Cancel payment
     */
    public function cancel(Request $request, string $paymentId): JsonResponse
    {
        $payment = $this->paymentService->cancelPayment(
            $paymentId,
            $request->input('reason')
        );

        return $this->successResponse(
            new PaymentResource($payment),
            'Payment cancelled successfully'
        );
    }

    /**
     * Refund completed payment
     */
    public function refund(RefundPaymentRequest $request, string $paymentId): JsonResponse
    {
        $result = $this->paymentService->refundPayment(
            $paymentId,
            (float) $request->validated('amount'),
            $request->validated('reason')
        );

        return $this->successResponse(
            [
                'payment' => new PaymentResource($result['payment']),
                'refundId' => (string) $result['refund']->id,
                'amount' => number_format((float) $result['refund']->amount, 2, '.', ''),
                'reason' => $result['refund']->reason,
                'status' => $result['refund']->status,
            ],
            'Payment refunded successfully'
        );
    }

    /**
     * Webhook / IPN callback for third-party gateways (VNPay, MoMo, Mock)
     */
    public function callback(Request $request, string $provider): JsonResponse
    {
        $payload = $request->all();
        $result = $this->paymentService->processWebhook($provider, $payload);

        $normalizedProvider = strtolower($provider);

        // VNPay IPN requires RspCode and Message
        if ($normalizedProvider === 'vnpay') {
            return response()->json([
                'RspCode' => $result['isSuccess'] ? '00' : '99',
                'Message' => $result['isSuccess'] ? 'Confirm Success' : 'Payment Failed',
                'success' => $result['isSuccess'],
            ]);
        }

        // MoMo IPN response
        if ($normalizedProvider === 'momo') {
            return response()->json([
                'resultCode' => $result['isSuccess'] ? 0 : 99,
                'message' => $result['isSuccess'] ? 'Success' : 'Failed',
                'success' => $result['isSuccess'],
            ]);
        }

        return $this->successResponse(
            [
                'paymentId' => (string) $result['payment']->id,
                'status' => $result['payment']->status->value,
            ],
            $result['message']
        );
    }

    /**
     * Health check endpoint
     */
    public function health(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'payment-service',
            'timestamp' => now()->toIso8601ZuluString(),
        ]);
    }

    /**
     * Mock checkout simulator endpoint
     */
    public function mockCheckout(Request $request): JsonResponse
    {
        $paymentId = $request->query('paymentId');
        $payment = $this->paymentService->getPaymentById($paymentId);

        return response()->json([
            'message' => 'Mock checkout gateway page',
            'payment' => new PaymentResource($payment),
            'action' => 'Submit IPN callback with paymentId to simulate gateway callback',
        ]);
    }
}
