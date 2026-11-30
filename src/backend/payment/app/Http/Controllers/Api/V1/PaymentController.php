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
use App\Services\Payment\ReconciliationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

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
     * Refund completed payment (ADMIN or internal Saga) -> HTTP 202 Accepted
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
            ],
            'Refund request accepted',
            202
        );
    }

    /**
     * Webhook / IPN callback for third-party gateways (MoMo, Stripe, Mock)
     */
    public function callback(Request $request, string $provider): JsonResponse
    {
        $payload = $request->all();
        $normalizedProvider = strtolower(trim($provider));

        if ($request->hasHeader('X-Provider-Signature')) {
            $payload['X-Provider-Signature'] = $request->header('X-Provider-Signature');
        }
        if ($normalizedProvider === 'stripe') {
            $payload['_rawBody'] = $request->getContent();
            if ($request->hasHeader('Stripe-Signature')) {
                $payload['_stripeSignature'] = $request->header('Stripe-Signature');
            }
        }

        $result = $this->paymentService->processWebhook($provider, $payload);

        return $this->successResponse(
            [
                'accepted' => true,
                'duplicate' => $result['duplicate'] ?? false,
                'paymentId' => (string) $result['payment']->id,
                'status' => $result['payment']->status->value,
            ],
            $result['message'] ?? 'Callback accepted',
            200
        );
    }

    /**
     * Stripe Webhook endpoint (POST /api/v1/payments/stripe-webhook)
     */
    public function stripeWebhook(Request $request): JsonResponse
    {
        $rawBody = $request->getContent();
        $decoded = json_decode($rawBody, true);
        $payload = is_array($decoded) ? $decoded : $request->all();
        $payload['_rawBody'] = $rawBody;
        if ($request->hasHeader('Stripe-Signature')) {
            $payload['_stripeSignature'] = $request->header('Stripe-Signature');
        }

        try {
            $result = $this->paymentService->processWebhook('stripe', $payload);
            return response()->json([
                'received' => true,
                'duplicate' => $result['duplicate'] ?? false,
                'paymentId' => (string) $result['payment']->id,
                'status' => $result['payment']->status->value,
            ], 200);
        } catch (\App\Exceptions\InvalidSignatureException $e) {
            return response()->json(['received' => false, 'message' => 'Invalid Stripe webhook signature'], 400);
        } catch (\App\Exceptions\ResourceNotFoundException $e) {
            return response()->json(['received' => false, 'message' => 'Payment not found'], 404);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error(
                'Stripe webhook processing failed: ' . \App\Services\Security\SensitiveDataMasker::maskString($e->getMessage()),
                [
                    'payload' => \App\Services\Security\SensitiveDataMasker::maskArray($payload),
                    'exception' => $e,
                ]
            );
            return response()->json(['received' => false, 'message' => 'Webhook processing error'], 400);
        }
    }

    /**
     * MoMo IPN Webhook endpoint (GET/POST /api/v1/payments/momo-ipn)
     */
    public function momoIpn(Request $request): JsonResponse
    {
        $payload = $request->all();

        try {
            $result = $this->paymentService->processWebhook('momo', $payload);

            return response()->json([
                'partnerCode' => $payload['partnerCode'] ?? config('payment.momo.partner_code', 'MOMO'),
                'orderId' => $payload['orderId'] ?? ($result['payment']->id ?? ''),
                'resultCode' => 0,
                'message' => 'Confirm Success',
                'responseTime' => (int) (now()->timestamp * 1000),
            ], 200);
        } catch (\App\Exceptions\InvalidSignatureException $e) {
            return response()->json([
                'partnerCode' => $payload['partnerCode'] ?? (string) config('payment.momo.partner_code', 'MOMO'),
                'orderId' => (string) ($payload['orderId'] ?? ''),
                'resultCode' => 99,
                'message' => 'Invalid Signature',
                'responseTime' => (int) (now()->timestamp * 1000),
            ], 200);
        } catch (\App\Exceptions\ResourceNotFoundException $e) {
            return response()->json([
                'partnerCode' => $payload['partnerCode'] ?? (string) config('payment.momo.partner_code', 'MOMO'),
                'orderId' => (string) ($payload['orderId'] ?? ''),
                'resultCode' => 49,
                'message' => 'Order not found',
                'responseTime' => (int) (now()->timestamp * 1000),
            ], 200);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error(
                'MoMo IPN processing failed: ' . \App\Services\Security\SensitiveDataMasker::maskString($e->getMessage()),
                [
                    'payload' => \App\Services\Security\SensitiveDataMasker::maskArray($payload),
                    'exception' => $e,
                ]
            );
            return response()->json([
                'partnerCode' => $payload['partnerCode'] ?? (string) config('payment.momo.partner_code', 'MOMO'),
                'orderId' => (string) ($payload['orderId'] ?? ''),
                'resultCode' => 99,
                'message' => 'Unknown error',
                'responseTime' => (int) (now()->timestamp * 1000),
            ], 200);
        }
    }

    /**
     * Mock Checkout Page/Endpoint for testing without internet (strictly local/testing)
     */
    public function mockCheckout(Request $request): mixed
    {
        if (!app()->environment('local', 'testing')) {
            abort(404, 'Mock gateway is only available in local or testing environments');
        }

        $paymentId = $request->input('paymentId');
        $amount = $request->input('amount');

        if ($request->isMethod('post')) {
            $status = $request->input('status', 'SUCCESS');
            $responseCode = $status === 'SUCCESS' ? '00' : '51';

            $callbackPayload = [
                'paymentId' => $paymentId,
                'status' => $status,
                'responseCode' => $responseCode,
                'amount' => $amount,
                'X-Provider-Signature' => (string) (getenv('MOCK_PROVIDER_SIGNATURE') ?: config('payment.mock.provider_signature', 'local-test-provider-signature')),
                'providerTransactionId' => 'MOCK_TXN_' . time(),
            ];

            $result = $this->paymentService->processWebhook('mock', $callbackPayload);

            return $this->successResponse([
                'paymentId' => $paymentId,
                'status' => $result['payment']->status->value,
                'message' => 'Mock checkout completed',
            ], 'Mock checkout completed successfully');
        }

        // Return HTML simulation interface for GET
        $html = "<!DOCTYPE html>
<html>
<head><title>AERO_SOA - Mock Payment Gateway</title><style>body{font-family:sans-serif;padding:40px;background:#f4f6f9;text-align:center;} .box{max-width:400px;margin:auto;background:#fff;padding:30px;border-radius:12px;box-shadow:0 4px 12px rgba(0,0,0,0.1);} button{padding:12px 24px;border:none;border-radius:6px;cursor:pointer;font-weight:bold;margin:10px;} .btn-success{background:#10b981;color:#fff;} .btn-fail{background:#ef4444;color:#fff;}</style></head>
<body>
<div class='box'>
<h2>Cổng Thanh Toán Mô Phỏng</h2>
<p><strong>Mã thanh toán:</strong> " . htmlspecialchars($paymentId ?? 'N/A') . "</p>
<p><strong>Số tiền:</strong> " . number_format((float) ($amount ?? 0), 2) . " VND</p>
<form method='POST' action='/api/v1/payments/mock-checkout'>
<input type='hidden' name='paymentId' value='" . htmlspecialchars($paymentId ?? '') . "'>
<input type='hidden' name='amount' value='" . htmlspecialchars($amount ?? '') . "'>
<button type='submit' name='status' value='SUCCESS' class='btn-success'>Thanh toán Thành công</button>
<button type='submit' name='status' value='FAILED' class='btn-fail'>Thanh toán Thất bại</button>
</form>
</div>
</body></html>";

        return response($html, 200)->header('Content-Type', 'text/html');
    }

    /**
     * Mock Simulate API for automated test without internet (strictly local/testing)
     */
    public function mockSimulate(Request $request): JsonResponse
    {
        if (!app()->environment('local', 'testing')) {
            return response()->json(['message' => 'Not Found'], 404);
        }

        $validated = $request->validate([
            'paymentId' => 'required|uuid',
            'action' => 'nullable|string|in:SUCCESS,FAIL,FAILED',
        ]);

        $action = strtoupper($validated['action'] ?? 'SUCCESS');
        $isSuccess = ($action === 'SUCCESS');

        $payload = [
            'paymentId' => $validated['paymentId'],
            'status' => $isSuccess ? 'SUCCESS' : 'FAILED',
            'responseCode' => $isSuccess ? '00' : '51',
            'providerTransactionId' => 'SIM_TXN_' . time(),
            'X-Provider-Signature' => (string) (getenv('MOCK_PROVIDER_SIGNATURE') ?: config('payment.mock.provider_signature', 'local-test-provider-signature')),
        ];

        $result = $this->paymentService->processWebhook('mock', $payload);

        return $this->successResponse([
            'paymentId' => (string) $result['payment']->id,
            'status' => $result['payment']->status->value,
            'simulatedAction' => $action,
        ], 'Payment simulation executed successfully');
    }

    /**
     * Fallback handler when paymentId is omitted in URL path (route:cache compatible)
     */
    public function missingPaymentId(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Payment ID is required in URL path',
            'data' => null,
            'error' => [
                'code' => 'VALIDATION_ERROR',
                'details' => [['field' => 'paymentId', 'issue' => 'Missing paymentId in URL']],
            ],
            'timestamp' => now()->toIso8601ZuluString(),
            'requestId' => (string) \Illuminate\Support\Str::uuid(),
        ], 400);
    }

    /**
     * Root service status endpoint (route:cache compatible)
     */
    public function rootStatus(): JsonResponse
    {
        return response()->json(['service' => 'Payment Service', 'status' => 'UP']);
    }

    /**
     * Admin Cashflow & Payment Summary Report (GET /api/v1/admin/payments/summary)
     */
    public function summary(Request $request, ReconciliationService $reconciliationService): JsonResponse
    {
        $validated = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date|after_or_equal:from',
            'method' => 'nullable|string|in:MOMO,STRIPE,momo,stripe',
        ]);

        $summary = $reconciliationService->getPaymentSummary($validated);

        return $this->successResponse(
            $summary,
            'Payment summary report retrieved successfully',
            200
        );
    }

    /**
     * Admin Payment Reconciliation Endpoint (POST /api/v1/admin/payments/reconcile)
     */
    public function reconcile(Request $request, ReconciliationService $reconciliationService): JsonResponse
    {
        $validated = $request->validate([
            'staleMinutes' => 'nullable|integer|min:0|max:43200',
            'limit' => 'nullable|integer|min:1|max:500',
            'autoResolve' => 'nullable|boolean',
            'completeExpired' => 'nullable|boolean',
            'paymentIds' => 'nullable|array',
            'paymentIds.*' => 'uuid',
            'providerRecords' => 'nullable|array',
            'providerRecords.*.paymentId' => 'nullable|string',
            'providerRecords.*.providerTransactionId' => 'nullable|string',
            'providerRecords.*.amount' => 'nullable|numeric|min:0',
            'providerRecords.*.status' => 'nullable|string',
        ]);

        $report = $reconciliationService->reconcile($validated);

        return $this->successResponse(
            $report,
            'Payment reconciliation completed successfully',
            200
        );
    }

    /**
     * Internal service-to-service endpoint to authoritatively verify a payment reference
     * (by payment UUID or provider_transaction_id) for cabin upgrades or reconciliation.
     */
    public function verifyReferenceInternal(
        string $reference,
        \App\Services\Booking\BookingServiceClient $bookingClient
    ): JsonResponse {
        $trimmed = trim($reference);
        if ($trimmed === '') {
            return response()->json([
                'success' => false,
                'message' => 'Payment reference is required',
                'data' => null,
                'error' => ['code' => 'VALIDATION_ERROR', 'details' => []],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) \Illuminate\Support\Str::uuid(),
            ], 400);
        }

        $query = \App\Models\Payment::query()->where('provider_transaction_id', $trimmed);
        if (\Illuminate\Support\Str::isUuid($trimmed)) {
            $query->orWhere('id', $trimmed);
        }

        $payment = $query->first();
        if (!$payment) {
            return response()->json([
                'success' => false,
                'message' => 'Payment reference not found',
                'data' => null,
                'error' => ['code' => 'RESOURCE_NOT_FOUND', 'details' => []],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => (string) \Illuminate\Support\Str::uuid(),
            ], 404);
        }

        $booking = $bookingClient->getBooking((string) $payment->booking_id);
        $userId = $booking['userId'] ?? null;

        return $this->successResponse(
            [
                'paymentId' => (string) $payment->id,
                'bookingId' => (string) $payment->booking_id,
                'userId' => $userId,
                'amount' => number_format((float) $payment->amount, 2, '.', ''),
                'currency' => 'VND',
                'status' => $payment->status->value,
                'method' => $payment->method->value,
                'providerTransactionId' => $payment->provider_transaction_id,
            ],
            'Payment reference verified successfully',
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
