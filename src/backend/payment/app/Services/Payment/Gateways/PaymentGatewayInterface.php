<?php

namespace App\Services\Payment\Gateways;

use App\Models\Payment;

interface PaymentGatewayInterface
{
    /**
     * Generate redirect URL to sandbox/live gateway
     */
    public function generatePaymentUrl(Payment $payment, array $options = []): string;

    /**
     * Verify callback/IPN signature
     */
    public function verifyWebhookSignature(array $payload): bool;

    /**
     * Parse webhook data into a normalized result
     * @return array [
     *   'isSuccess' => bool,
     *   'paymentId' => ?string,
     *   'transactionReference' => string,
     *   'amount' => ?float,
     *   'message' => string,
     *   'rawStatus' => string,
     * ]
     */
    public function parseWebhookResponse(array $payload): array;

    /**
     * Execute refund against provider
     */
    public function refund(Payment $payment, float $amount, string $reason): array;
}
