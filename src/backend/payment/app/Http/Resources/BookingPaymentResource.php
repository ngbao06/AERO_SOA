<?php

namespace App\Http\Resources;

use App\Enums\PaymentStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BookingPaymentResource extends JsonResource
{
    /**
     * Transform the booking payment summary into an array.
     *
     * Contract: APIs.md Section 12.3:
     * - paymentId
     * - bookingId
     * - amount
     * - status
     * - expiresAt
     *
     * Note: Per specification, booking payment summary only contains payment summary
     * and strictly excludes checkoutUrl, providerTransactionId, and method.
     */
    public function toArray(Request $request): array
    {
        return [
            'paymentId' => (string) $this->id,
            'bookingId' => (string) $this->booking_id,
            'amount' => number_format((float) $this->amount, 2, '.', ''),
            'status' => $this->status instanceof PaymentStatus ? $this->status->value : (string) $this->status,
            'expiresAt' => $this->expires_at ? $this->expires_at->toIso8601ZuluString() : null,
        ];
    }
}
