<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;

class PaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'paymentId' => (string) $this->id,
            'bookingId' => (string) $this->booking_id,
            'amount' => number_format((float) $this->amount, 2, '.', ''),
            'method' => $this->method instanceof PaymentMethod ? $this->method->value : (string) $this->method,
            'status' => $this->status instanceof PaymentStatus ? $this->status->value : (string) $this->status,
            'checkoutUrl' => $this->checkout_url ?? '',
            'transactionReference' => $this->provider_transaction_id,
            'expiresAt' => $this->expires_at ? $this->expires_at->toIso8601ZuluString() : null,
            'createdAt' => $this->created_at ? $this->created_at->toIso8601ZuluString() : null,
            'updatedAt' => $this->updated_at ? $this->updated_at->toIso8601ZuluString() : null,
        ];
    }
}
