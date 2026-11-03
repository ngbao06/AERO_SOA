<?php

namespace App\Services\Saga;

use App\Services\Payment\RefundHandler;

class CancelPaymentCommandHandler
{
    public function __construct(
        protected RefundHandler $refundHandler
    ) {}

    public function handle(array $command): array
    {
        return $this->refundHandler->handleCancelCommand($command);
    }
}

