<?php

namespace App\Services\Payment\Gateways;

use InvalidArgumentException;

class GatewayFactory
{
    public function make(string $provider): PaymentGatewayInterface
    {
        $normalized = strtoupper(trim($provider));

        return match ($normalized) {
            'VNPAY' => app(VNPayGateway::class),
            'MOMO' => app(MoMoGateway::class),
            'MOCK' => app(MockGateway::class),
            'BANK_TRANSFER' => app(MockGateway::class),
            default => throw new InvalidArgumentException("Unsupported payment gateway provider: {$provider}"),
        };
    }
}
