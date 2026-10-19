<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OutboxEvent extends Model
{
    use HasFactory, HasUuids;

    public $timestamps = false;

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
