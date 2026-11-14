<?php

namespace App\Repositories\Postgres;

use App\Models\Payment;
use App\Models\Refund;
use App\Models\PaymentTransaction;
use App\Repositories\Contracts\PaymentRepositoryInterface;

use Illuminate\Support\Str;

class PaymentRepository implements PaymentRepositoryInterface
{
    public function findById(string $id): ?Payment
    {
        if (!Str::isUuid($id)) {
            return null;
        }
        return Payment::find($id);
    }

    public function findByBookingId(string $bookingId): ?Payment
    {
        if (!Str::isUuid($bookingId)) {
            return null;
        }
        return Payment::where('booking_id', $bookingId)->latest()->first();
    }

    public function findByIdempotencyKey(string $idempotencyKey): ?Payment
    {
        return Payment::where('idempotency_key', $idempotencyKey)->first();
    }

    public function create(array $data): Payment
    {
        return Payment::create($data);
    }

    public function update(Payment $payment, array $data): Payment
    {
        if (!isset($data['updated_at'])) {
            $data['updated_at'] = now();
        }
        $payment->update($data);
        return $payment->fresh();
    }

    public function createRefund(Payment $payment, array $data): Refund
    {
        return $payment->refunds()->create($data);
    }

    public function logTransaction(array $data): PaymentTransaction
    {
        if (isset($data['raw_response']) && is_array($data['raw_response'])) {
            $data['raw_response'] = \App\Services\Security\SensitiveDataMasker::maskArray($data['raw_response']);
        }

        return PaymentTransaction::create($data);
    }
}
