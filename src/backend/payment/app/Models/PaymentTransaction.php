<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Enums\TransactionType;
use App\Enums\TransactionStatus;

class PaymentTransaction extends Model
{
    use HasFactory, HasUuids;

    const UPDATED_AT = null;

    protected $fillable = [
        'payment_id',
        'type',
        'amount',
        'status',
        'provider_transaction_id',
        'raw_response',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'type' => TransactionType::class,
        'status' => TransactionStatus::class,
        'raw_response' => 'array',
    ];

    protected static function booted(): void
    {
        static::saving(function (PaymentTransaction $transaction): void {
            if (is_array($transaction->raw_response)) {
                $transaction->raw_response = \App\Services\Security\SensitiveDataMasker::maskArray($transaction->raw_response);
            }
        });
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class);
    }

    /**
     * Link transaction to booking_id via raw_response or associated payment
     */
    public function getBookingIdAttribute(): ?string
    {
        return $this->raw_response['bookingId']
            ?? $this->raw_response['booking_id']
            ?? (string) ($this->payment?->booking_id ?? null);
    }

    /**
     * Link transaction to saga_id via raw_response
     */
    public function getSagaIdAttribute(): ?string
    {
        return $this->raw_response['sagaId']
            ?? $this->raw_response['saga_id']
            ?? null;
    }
}
