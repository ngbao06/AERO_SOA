<?php

namespace App\Http\Resources;

use App\Enums\PaymentStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CancelPaymentResource extends JsonResource
{
    /**
     * Transform the cancelled payment response into an array.
     *
     * Contract: APIs.md Section 12.3:
     * - paymentId
     * - status
     * - cancelledAt
     */
    public function toArray(Request $request): array
    {
        return [
            'paymentId' => (string) $this->id,
            'status' => $this->status instanceof PaymentStatus ? $this->status->value : (string) $this->status,
            'cancelledAt' => $this->updated_at ? $this->updated_at->toIso8601ZuluString() : now()->toIso8601ZuluString(),
        ];
    }
}
