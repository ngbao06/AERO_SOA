<?php

namespace App\Services\Payment\Gateways;

use App\Exceptions\BusinessRuleViolationException;
use App\Models\Payment;
use Illuminate\Support\Str;

class BankTransferGateway implements PaymentGatewayInterface
{
    protected string $bankCode;
    protected string $accountNo;
    protected string $accountName;
    protected ?string $webhookSecret;

    public function __construct()
    {
        $this->bankCode = (string) config('payment.bank_transfer.bank_code', 'MB');
        $this->accountNo = (string) config('payment.bank_transfer.account_number', config('payment.bank_transfer.account_no', '0987654321'));
        $this->accountName = (string) config('payment.bank_transfer.account_name', 'AERO SOA AIRLINE');
        $this->webhookSecret = (string) config('payment.bank_transfer.webhook_secret', '');

        if (empty($this->webhookSecret)) {
            if (app()->environment('production')) {
                throw new \RuntimeException('Bank Transfer credentials (BANK_TRANSFER_WEBHOOK_SECRET) are not configured');
            }
        }
    }

    public function generatePaymentUrl(Payment $payment, array $options = []): string
    {
        $amount = (int) round((float) $payment->amount);
        $orderInfo = 'AERO ' . substr((string) $payment->booking_id, 0, 8);
        $encodedInfo = urlencode($orderInfo);
        $encodedName = urlencode($this->accountName);

        // Standard VietQR QuickLink format for banking apps in Vietnam
        return "https://img.vietqr.io/image/{$this->bankCode}-{$this->accountNo}-compact2.png?amount={$amount}&addInfo={$encodedInfo}&accountName={$encodedName}";
    }

    public function verifyWebhookSignature(array $payload): bool
    {
        if (empty($this->webhookSecret)) {
            return false;
        }

        $signature = $payload['signature'] ?? $payload['X-Provider-Signature'] ?? null;
        if (!$signature) {
            return false;
        }

        $transId = (string) ($payload['transactionReference'] ?? $payload['transId'] ?? $payload['providerTransactionId'] ?? '');
        $amount = (string) ($payload['amount'] ?? '');
        $expected = hash_hmac('sha256', "{$transId}|{$amount}", $this->webhookSecret);

        return hash_equals(strtolower($expected), strtolower((string) $signature));
    }

    public function parseWebhookResponse(array $payload): array
    {
        $status = strtoupper($payload['status'] ?? 'SUCCESS');
        $isSuccess = ($status === 'SUCCESS' || ($payload['resultCode'] ?? -1) === 0);

        $txnRef = $payload['transactionReference'] ?? $payload['transId'] ?? $payload['providerTransactionId'] ?? null;
        if ($isSuccess) {
            if (empty($txnRef) || $txnRef === '0' || $txnRef === 0) {
                throw new BusinessRuleViolationException('Callback missing required provider transaction ID');
            }
        } else {
            if (empty($txnRef) || $txnRef === '0' || $txnRef === 0) {
                $orderRef = $payload['paymentId'] ?? $payload['orderId'] ?? 'UNKNOWN';
                $txnRef = 'BT_FAILED_' . $orderRef;
            }
        }

        return [
            'isSuccess' => $isSuccess,
            'paymentId' => $payload['paymentId'] ?? $payload['orderId'] ?? null,
            'transactionReference' => (string) $txnRef,
            'amount' => isset($payload['amount']) ? (float) $payload['amount'] : null,
            'message' => $payload['message'] ?? ($isSuccess ? 'Bank transfer verified' : 'Bank transfer failed'),
            'rawStatus' => $status,
        ];
    }

    public function refund(Payment $payment, float $amount, string $reason): array
    {
        $refundTxnId = 'BT_REF_' . Str::uuid();

        return [
            'isSuccess' => true,
            'providerRefundId' => $refundTxnId,
            'message' => 'Bank transfer refund instruction registered',
        ];
    }

    public function queryTransaction(Payment $payment): array
    {
        $lateSuccessTx = $payment->transactions()
            ->whereNotNull('provider_transaction_id')
            ->get()
            ->first(fn ($tx) => !empty($tx->raw_response['lateWebhook']) && ($tx->raw_response['status'] ?? '') === 'SUCCESS');

        $isCompleted = in_array($payment->status->value, ['COMPLETED', 'REFUNDED'], true) || $lateSuccessTx !== null;
        $providerTxnId = $payment->provider_transaction_id ?? $lateSuccessTx?->provider_transaction_id;

        return [
            'found' => $isCompleted || $payment->status->value === 'PROCESSING',
            'status' => $isCompleted ? 'COMPLETED' : $payment->status->value,
            'isSuccess' => $isCompleted,
            'providerTransactionId' => $providerTxnId,
            'amount' => (float) $payment->amount,
            'message' => $isCompleted ? 'Bank transfer verified' : 'Bank transfer pending or not completed',
            'rawResponse' => ['status' => $isCompleted ? 'COMPLETED' : $payment->status->value],
        ];
    }
}
