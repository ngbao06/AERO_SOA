<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'paymentId' => $this->id,
            'bookingId' => $this->booking_id,
            'amount' => $this->amount,
            'method' => $this->method,
            'status' => $this->status,
            'checkoutUrl' => 'https://provider.example/checkout',
            'expiresAt' => $this->expires_at->toIso8601ZuluString(),
        ];
    }
}
