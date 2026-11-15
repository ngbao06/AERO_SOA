<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Enums\RefundStatus;

class Refund extends Model
{
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = [
        'id',
        'refund_id',
        'payment_id',
        'amount',
        'reason',
        'status',
        'provider_refund_id',
    ];

    protected $appends = [
        'refund_id',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'status' => RefundStatus::class,
    ];

    public function getRefundIdAttribute(): string
    {
        return (string) ($this->attributes['id'] ?? '');
    }

    public function setRefundIdAttribute(?string $value): void
    {
        if ($value !== null && $value !== '') {
            $this->attributes['id'] = $value;
        }
    }

    public function isRefunded(): bool
    {
        return in_array($this->status, [RefundStatus::COMPLETED, RefundStatus::REFUNDED], true);
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class);
    }
}
