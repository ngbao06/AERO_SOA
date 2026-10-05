<?php

namespace App\Http\Resources;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CreatePaymentResource extends JsonResource
{
    /**
     * Transform the create payment session into an array.
     *
     * Contract: APIs.md Section 6.1:
     * - paymentId
     * - bookingId
     * - amount
     * - method
     * - status
     * - checkoutUrl
     * - expiresAt
     */
    public function toArray(Request $request): array
    {
        if (is_array($this->resource)) {
            $rawMethod = $this->resource['method'] ?? null;
            $rawStatus = $this->resource['status'] ?? null;

            return [
                'paymentId' => (string) ($this->resource['paymentId'] ?? $this->resource['id'] ?? ''),
                'bookingId' => (string) ($this->resource['bookingId'] ?? $this->resource['booking_id'] ?? ''),
                'amount' => number_format((float) ($this->resource['amount'] ?? 0), 2, '.', ''),
                'method' => $rawMethod instanceof PaymentMethod ? $rawMethod->value : (string) $rawMethod,
                'status' => $rawStatus instanceof PaymentStatus ? $rawStatus->value : (string) $rawStatus,
                'checkoutUrl' => (string) ($this->resource['checkoutUrl'] ?? ''),
                'expiresAt' => isset($this->resource['expiresAt'])
                    ? (string) $this->resource['expiresAt']
                    : ($this->resource['expires_at'] ? (string) $this->resource['expires_at'] : null),
            ];
        }

        return [
            'paymentId' => (string) $this->id,
            'bookingId' => (string) $this->booking_id,
            'amount' => number_format((float) $this->amount, 2, '.', ''),
            'method' => $this->method instanceof PaymentMethod ? $this->method->value : (string) $this->method,
            'status' => $this->status instanceof PaymentStatus ? $this->status->value : (string) $this->status,
            'checkoutUrl' => (string) ($this->checkoutUrl ?? $this->checkout_url ?? ''),
            'expiresAt' => $this->expires_at ? $this->expires_at->toIso8601ZuluString() : null,
        ];
    }
}
