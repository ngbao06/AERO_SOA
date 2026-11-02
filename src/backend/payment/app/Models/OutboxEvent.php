<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * @method static \Illuminate\Database\Eloquent\Builder|OutboxEvent skipLocked()
 */
class OutboxEvent extends Model
{
    use HasFactory, HasUuids;

    public $timestamps = false;

    public function scopeSkipLocked(\Illuminate\Database\Eloquent\Builder $query): \Illuminate\Database\Eloquent\Builder
    {
        $connection = $query->getQuery()->getConnection();
        if ($connection instanceof \Illuminate\Database\Connection && $connection->getDriverName() === 'pgsql') {
            return $query->lock('FOR UPDATE SKIP LOCKED');
        }

        return $query->lockForUpdate();
    }

    protected $fillable = [
        'aggregate_type',
        'aggregate_id',
        'event_type',
        'event_version',
        'payload',
        'status',
        'retry_count',
        'error_message',
        'created_at',
        'published_at',
    ];

    protected $casts = [
        'payload' => 'array',
        'retry_count' => 'integer',
        'event_version' => 'integer',
        'created_at' => 'datetime',
        'published_at' => 'datetime',
    ];
}
