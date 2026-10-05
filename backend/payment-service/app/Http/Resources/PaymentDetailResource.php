<?php

namespace App\Http\Resources;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentDetailResource extends JsonResource
{
    /**
     * Transform the payment detail into an array.
     *
     * Contract: APIs.md Section 12.3:
     * - paymentId
     * - bookingId
     * - amount
     * - method
     * - status
     * - providerTransactionId
     * - expiresAt
     * - createdAt
     * - updatedAt
     */
    public function toArray(Request $request): array
    {
        return [
            'paymentId' => (string) $this->id,
            'bookingId' => (string) $this->booking_id,
            'amount' => number_format((float) $this->amount, 2, '.', ''),
            'method' => $this->method instanceof PaymentMethod ? $this->method->value : (string) $this->method,
            'status' => $this->status instanceof PaymentStatus ? $this->status->value : (string) $this->status,
            'providerTransactionId' => $this->provider_transaction_id,
            'expiresAt' => $this->expires_at ? $this->expires_at->toIso8601ZuluString() : null,
            'createdAt' => $this->created_at ? $this->created_at->toIso8601ZuluString() : null,
            'updatedAt' => $this->updated_at ? $this->updated_at->toIso8601ZuluString() : null,
        ];
    }
}
