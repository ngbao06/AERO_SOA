<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreatePaymentRequest;
use App\Http\Requests\RefundPaymentRequest;
use App\Http\Resources\BookingPaymentResource;
use App\Http\Resources\CancelPaymentResource;
use App\Http\Resources\CreatePaymentResource;
use App\Http\Resources\PaymentDetailResource;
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
        $roles = (array) $request->attributes->get('roles', []);

        $data = $this->paymentService->createPayment(
            $request->validated(),
            $idempotencyKey,
            $userId,
            $roles
        );

        return $this->successResponse(
            new CreatePaymentResource($data),
            'Payment session created successfully',
            201
        );
    }

    /**
     * Get payment by ID (Payment detail)
     */
    public function show(Request $request, string $paymentId): JsonResponse
    {
        $userId = $request->attributes->get('userId');
        $roles = (array) $request->attributes->get('roles', []);

        $payment = $this->paymentService->getPaymentById($paymentId, $userId, $roles);

        return $this->successResponse(
            new PaymentDetailResource($payment),
            'Payment retrieved successfully'
        );
    }

    /**
     * Get payment by Booking ID (Payment summary)
     */
    public function getBookingPayment(Request $request, string $bookingId): JsonResponse
    {
        $userId = $request->attributes->get('userId');
        $roles = (array) $request->attributes->get('roles', []);

        $payment = $this->paymentService->getPaymentByBookingId($bookingId, $userId, $roles);

        return $this->successResponse(
            new BookingPaymentResource($payment),
            'Booking payment retrieved successfully'
        );
    }

    /**
     * Cancel payment (PROCESSING status only)
     */
    public function cancel(Request $request, string $paymentId): JsonResponse
    {
        $userId = $request->attributes->get('userId');
        $roles = (array) $request->attributes->get('roles', []);

        $payment = $this->paymentService->cancelPayment(
            $paymentId,
            $request->input('reason', 'Cancelled by passenger'),
            $userId,
            $roles
        );

        return $this->successResponse(
            new CancelPaymentResource($payment),
            'Payment cancelled successfully'
        );
    }

    /**
     * Refund completed payment (ADMIN or internal Saga) -> HTTP 200 OK (Synchronous execution)
     */
    public function refund(RefundPaymentRequest $request, string $paymentId): JsonResponse
    {
        $result = $this->paymentService->refundPayment(
            $paymentId,
            (string) $request->validated('reason'),
            $request->filled('amount') ? (float) $request->validated('amount') : null
        );

        $refund = $result['refund'];

        return $this->successResponse(
            [
                'paymentId' => (string) $result['payment']->id,
                'status' => 'REFUNDED',
                'refundReference' => (string) $refund->id,
                'refundId' => (string) $refund->id,
                'amount' => number_format((float) $refund->amount, 2, '.', ''),
                'reason' => $refund->reason,
                'providerRefundId' => $refund->provider_refund_id,
                'createdAt' => $refund->created_at ? $refund->created_at->toIso8601ZuluString() : now()->toIso8601ZuluString(),
            ],
            'Refund processed successfully',
            200
        );
    }

    /**
     * Webhook / IPN callback for third-party gateways (VNPay, MoMo, Bank Transfer, Mock)
     */
    public function callback(Request $request, string $provider): JsonResponse
    {
        $payload = $request->all();
        $result = $this->paymentService->processWebhook($provider, $payload);

        return $this->successResponse(
            [
                'accepted' => true,
                'duplicate' => $result['duplicate'] ?? false,
                'paymentId' => (string) $result['payment']->id,
                'status' => $result['payment']->status->value,
                'provider' => $result['provider'],
                'transactionReference' => $result['transactionReference'],
                'RspCode' => '00',
                'Message' => 'Confirm Success',
            ],
            $result['message'] ?? 'Callback accepted',
            200
        );
    }

    /**
     * Health check endpoint with standard response envelope
     */
    public function health(): JsonResponse
    {
        return $this->successResponse(
            [
                'status' => 'ok',
                'service' => 'payment-service',
            ],
            'Payment service is healthy',
            200
        );
    }
}
