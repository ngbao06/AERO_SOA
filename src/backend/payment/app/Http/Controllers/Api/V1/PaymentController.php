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
                'amount' => number_format((float) $refund->amount, 2, '.', ''),
                'reason' => $refund->reason,
            ],
            'Refund request accepted',
            202
        );
    }

    /**
     * Webhook / IPN callback for third-party gateways (VNPay, MoMo, Bank Transfer, Mock)
     */
    public function callback(Request $request, string $provider): JsonResponse
    {
        $payload = $request->all();
        if ($request->hasHeader('X-Provider-Signature')) {
            $payload['X-Provider-Signature'] = $request->header('X-Provider-Signature');
        }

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
     * VNPay IPN Webhook endpoint (GET/POST /api/v1/payments/vnpay-ipn)
     */
    public function vnpayIpn(Request $request): JsonResponse
    {
        $payload = $request->all();
        if ($request->hasHeader('X-Provider-Signature')) {
            $payload['X-Provider-Signature'] = $request->header('X-Provider-Signature');
        }

        try {
            $result = $this->paymentService->processWebhook('vnpay', $payload);

            if (!empty($result['duplicate'])) {
                return response()->json(['RspCode' => '02', 'Message' => 'Order already confirmed']);
            }

            return response()->json(['RspCode' => '00', 'Message' => 'Confirm Success']);
        } catch (\App\Exceptions\InvalidSignatureException $e) {
            return response()->json(['RspCode' => '97', 'Message' => 'Invalid Checksum']);
        } catch (\App\Exceptions\ResourceNotFoundException $e) {
            return response()->json(['RspCode' => '01', 'Message' => 'Order not found']);
        } catch (\Throwable $e) {
            return response()->json(['RspCode' => '99', 'Message' => 'Unknown error: ' . $e->getMessage()]);
        }
    }

    /**
     * MoMo IPN Webhook endpoint (GET/POST /api/v1/payments/momo-ipn)
     */
    public function momoIpn(Request $request): JsonResponse
    {
        $payload = $request->all();
        if ($request->hasHeader('X-Provider-Signature')) {
            $payload['X-Provider-Signature'] = $request->header('X-Provider-Signature');
        }

        try {
            $result = $this->paymentService->processWebhook('momo', $payload);

            return response()->json([
                'partnerCode' => $payload['partnerCode'] ?? config('payment.momo.partner_code', 'MOMO_TEST_PARTNER'),
                'orderId' => $payload['orderId'] ?? ($result['payment']->id ?? ''),
                'resultCode' => 0,
                'message' => 'Confirm Success',
                'responseTime' => now()->timestamp * 1000,
            ]);
        } catch (\App\Exceptions\InvalidSignatureException $e) {
            return response()->json(['resultCode' => 99, 'message' => 'Invalid Signature'], 400);
        } catch (\Throwable $e) {
            return response()->json(['resultCode' => 99, 'message' => $e->getMessage()], 400);
        }
    }

    /**
     * Mock Checkout Page/Endpoint for testing without internet
     */
    public function mockCheckout(Request $request): mixed
    {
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
                'X-Provider-Signature' => env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature'),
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
     * Mock Simulate API for automated test without internet
     */
    public function mockSimulate(Request $request): JsonResponse
    {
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
            'X-Provider-Signature' => env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature'),
        ];

        $result = $this->paymentService->processWebhook('mock', $payload);

        return $this->successResponse([
            'paymentId' => (string) $result['payment']->id,
            'status' => $result['payment']->status->value,
            'simulatedAction' => $action,
        ], 'Payment simulation executed successfully');
    }

    /**
     * Auth login endpoint fallback for isolated tests
     */
    public function authLogin(Request $request): JsonResponse
    {
        $email = $request->input('email', '');
        $isAdmin = str_starts_with($email, 'admin');

        $userId = $isAdmin
            ? 'a1b2c3d4-0000-0000-0000-000000000001'
            : 'a1b2c3d4-0000-0000-0000-000000000003';
        $roles = $isAdmin ? ['ADMIN', 'PASSENGER'] : ['PASSENGER'];

        $secret = env('JWT_SECRET', 'super_secret_jwt_key_for_aero_soa_dev_2026');
        $now = time();

        $header = rtrim(strtr(base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode(json_encode([
            'sub' => $userId,
            'userId' => $userId,
            'roles' => $roles,
            'iss' => 'aero-identity-service',
            'aud' => 'aero-soa',
            'iat' => $now,
            'exp' => $now + 900,
        ])), '+/', '-_'), '=');
        $sig = rtrim(strtr(base64_encode(hash_hmac('sha256', "$header.$payload", $secret, true)), '+/', '-_'), '=');

        $accessToken = "$header.$payload.$sig";
        $refreshToken = (string) Str::uuid();

        return $this->successResponse([
            'accessToken' => $accessToken,
            'tokenType' => 'Bearer',
            'expiresIn' => 900,
            'refreshToken' => $refreshToken,
            'refreshExpiresIn' => 604800,
        ], 'Login successful', 200);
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
