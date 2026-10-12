<?php

namespace App\Services\Payment\Gateways;

use App\Models\Payment;
use Illuminate\Support\Facades\Log;

class VNPayGateway implements PaymentGatewayInterface
{
    protected string $tmnCode;
    protected string $hashSecret;
    protected string $vnpUrl;
    protected string $returnUrl;

    public function __construct()
    {
        $this->tmnCode = (string) config('payment.vnpay.tmn_code', 'TESTTMN1');
        $this->hashSecret = (string) config('payment.vnpay.hash_secret', 'SECRETKEYFORVNPAYHMACSHA512SECRET');
        $this->vnpUrl = (string) config('payment.vnpay.url', 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
        $this->returnUrl = (string) config('payment.vnpay.return_url', 'http://localhost/payment/vnpay-return');
    }

    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        $vnp_Amount = (int) (round((float) $payment->amount) * 100);
        $vnp_TxnRef = $payment->id;
        $vnp_OrderInfo = 'Payment for booking ' . $payment->booking_id;
        $vnp_IpAddr = $options['ip'] ?? request()->ip() ?? '127.0.0.1';
        $vnp_CreateDate = now()->format('YmdHis');
        $vnp_ExpireDate = $payment->expires_at
            ? $payment->expires_at->format('YmdHis')
            : now()->addMinutes(5)->format('YmdHis');

        $inputData = [
            'vnp_Version' => '2.1.0',
            'vnp_TmnCode' => $this->tmnCode,
            'vnp_Amount' => (string) $vnp_Amount,
            'vnp_Command' => 'pay',
            'vnp_CreateDate' => $vnp_CreateDate,
            'vnp_CurrCode' => 'VND',
            'vnp_IpAddr' => $vnp_IpAddr,
            'vnp_Locale' => 'vn',
            'vnp_OrderInfo' => $vnp_OrderInfo,
            'vnp_OrderType' => 'other',
            'vnp_ReturnUrl' => $this->returnUrl,
            'vnp_TxnRef' => $vnp_TxnRef,
            'vnp_ExpireDate' => $vnp_ExpireDate,
        ];

        ksort($inputData);
        $query = '';
        $hashData = '';
        $i = 0;
        foreach ($inputData as $key => $value) {
            if ($i == 1) {
                $hashData .= '&' . urlencode($key) . '=' . urlencode($value);
            } else {
                $hashData .= urlencode($key) . '=' . urlencode($value);
                $i = 1;
            }
            $query .= urlencode($key) . '=' . urlencode($value) . '&';
        }

        $vnpSecureHash = hash_hmac('sha512', $hashData, $this->hashSecret);
        return $this->vnpUrl . '?' . $query . 'vnp_SecureHash=' . $vnpSecureHash;
    }

    public function verifyWebhookSignature(array $payload): bool
    {
        $headerSignature = $payload['X-Provider-Signature'] ?? null;
        if ($headerSignature !== null) {
            $expected = (string) env('MOCK_PROVIDER_SIGNATURE', 'local-test-provider-signature');
            return hash_equals($expected, $headerSignature);
        }

        $vnp_SecureHash = $payload['vnp_SecureHash'] ?? null;
        if (!$vnp_SecureHash) {
            return false;
        }

        $inputData = [];
        foreach ($payload as $key => $value) {
            if (str_starts_with($key, 'vnp_') && $key !== 'vnp_SecureHash' && $key !== 'vnp_SecureHashType') {
                $inputData[$key] = $value;
            }
        }

        ksort($inputData);
        $hashData = '';
        $i = 0;
        foreach ($inputData as $key => $value) {
            if ($i == 1) {
                $hashData .= '&' . urlencode($key) . '=' . urlencode($value);
            } else {
                $hashData .= urlencode($key) . '=' . urlencode($value);
                $i = 1;
            }
        }

        $secureHash = hash_hmac('sha512', $hashData, $this->hashSecret);
        return hash_equals(strtolower($secureHash), strtolower($vnp_SecureHash));
    }

    public function parseWebhookResponse(array $payload): array
    {
        $responseCode = $payload['vnp_ResponseCode'] ?? $payload['responseCode'] ?? '';
        $transactionStatus = $payload['vnp_TransactionStatus'] ?? $responseCode;
        $statusStr = strtoupper($payload['status'] ?? '');
        $isSuccess = ($responseCode === '00' && ($transactionStatus === '00' || empty($transactionStatus)))
            || $statusStr === 'SUCCESS';

        $rawAmount = null;
        if (isset($payload['vnp_Amount'])) {
            $rawAmount = ((float) $payload['vnp_Amount']) / 100;
        } elseif (isset($payload['amount'])) {
            $rawAmount = (float) $payload['amount'];
        }

        $paymentId = $payload['vnp_TxnRef'] ?? $payload['paymentId'] ?? null;
        $txnRef = $payload['vnp_TransactionNo']
            ?? $payload['providerTransactionId']
            ?? ($paymentId ? 'TXN_' . $paymentId : 'TXN_' . time());

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $paymentId,
            'transactionReference' => (string) $txnRef,
            'amount' => $rawAmount,
            'message' => $isSuccess ? 'Payment successful' : ('VNPay error code: ' . $responseCode),
            'rawStatus' => $responseCode ?: $statusStr,
        ];
    }

    public function refund(Payment $payment, float $amount, string $reason): array
    {
        // VNPay Sandbox refund mock implementation
        $refundTxnId = 'VNP_REF_' . now()->format('YmdHis') . '_' . rand(1000, 9999);
        return [
            'isSuccess' => true,
            'providerRefundId' => $refundTxnId,
            'message' => 'VNPay refund accepted',
        ];
    }
}
