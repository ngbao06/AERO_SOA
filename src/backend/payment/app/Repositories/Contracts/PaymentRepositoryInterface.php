<?php

namespace App\Repositories\Contracts;

use App\Models\Payment;
use App\Models\Refund;
use App\Models\PaymentTransaction;

interface PaymentRepositoryInterface
{
    public function findById(string $id): ?Payment;
    public function findByBookingId(string $bookingId): ?Payment;
    public function findByIdempotencyKey(string $idempotencyKey): ?Payment;
    public function create(array $data): Payment;
    public function update(Payment $payment, array $data): Payment;
    public function createRefund(Payment $payment, array $data): Refund;
    public function logTransaction(array $data): PaymentTransaction;
}
