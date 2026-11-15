<?php

namespace App\Services\Saga;

use App\Services\Payment\RefundHandler;

class RefundPaymentCommandHandler
{
    public function __construct(
        protected RefundHandler $refundHandler
    ) {}

    public function handle(array $command): array
    {
        return $this->refundHandler->handleRefundCommand($command);
    }
}

