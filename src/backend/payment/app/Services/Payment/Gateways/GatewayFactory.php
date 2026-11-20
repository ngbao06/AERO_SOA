<?php

namespace App\Services\Payment\Gateways;

use InvalidArgumentException;

class GatewayFactory
{
    public function make(string $provider): PaymentGatewayInterface
    {
        $normalized = strtoupper(trim($provider));

        return match ($normalized) {
            'MOMO' => app(MoMoGateway::class),
            'STRIPE' => app(StripeGateway::class),
            'MOCK' => $this->makeMockGateway(),
            default => throw new InvalidArgumentException("Unsupported payment gateway provider: {$provider}"),
        };
    }

    protected function makeMockGateway(): PaymentGatewayInterface
    {
        if (!app()->environment('local', 'testing')) {
            throw new InvalidArgumentException('Mock payment gateway is strictly disabled in this environment');
        }

        return app(MockGateway::class);
    }
}
