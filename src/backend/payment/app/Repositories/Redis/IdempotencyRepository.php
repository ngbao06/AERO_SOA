<?php

namespace App\Repositories\Redis;

use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use Illuminate\Support\Facades\Cache;

class IdempotencyRepository implements IdempotencyRepositoryInterface
{
    protected string $prefix = 'idempotency:payment:';

    public function get(string $key): ?array
    {
        return Cache::get($this->prefix . $key);
    }

    public function set(string $key, array $data, int $ttlSeconds = 86400): bool
    {
        return Cache::put($this->prefix . $key, $data, $ttlSeconds);
    }

    public function has(string $key): bool
    {
        return Cache::has($this->prefix . $key);
    }
}
