<?php

namespace App\Repositories\Redis;

use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;

class IdempotencyRepository implements IdempotencyRepositoryInterface
{
    protected string $prefix = 'idempotency:payment:';

    /**
     * Atomic SET key JSON NX EX 86400 to prevent concurrent race condition
     */
    public function setNx(string $key, array $data, int $ttlSeconds = 86400): bool
    {
        $redisKey = $this->prefix . $key;
        $json = json_encode($data);

        try {
            $result = Redis::set($redisKey, $json, 'EX', $ttlSeconds, 'NX');
            return (bool) ($result === true || $result === 'OK' || (is_object($result) && (string) $result === 'OK'));
        } catch (\Throwable $e) {
            if (app()->environment('testing')) {
                if (Cache::has($redisKey)) {
                    return false;
                }
                Cache::put($redisKey, $data, $ttlSeconds);
                return true;
            }
            Log::error('Redis setNx error: ' . $e->getMessage());
            throw $e;
        }
    }

    public function get(string $key): ?array
    {
        $redisKey = $this->prefix . $key;

        try {
            $raw = Redis::get($redisKey);
            if ($raw === null || $raw === false) {
                return null;
            }
            $decoded = json_decode((string) $raw, true);
            return is_array($decoded) ? $decoded : null;
        } catch (\Throwable $e) {
            if (app()->environment('testing')) {
                $val = Cache::get($redisKey);
                return is_array($val) ? $val : null;
            }
            Log::error('Redis get error: ' . $e->getMessage());
            return null;
        }
    }

    public function set(string $key, array $data, int $ttlSeconds = 86400): bool
    {
        $redisKey = $this->prefix . $key;
        $json = json_encode($data);

        try {
            $result = Redis::set($redisKey, $json, 'EX', $ttlSeconds);
            return (bool) ($result === true || $result === 'OK' || (is_object($result) && (string) $result === 'OK'));
        } catch (\Throwable $e) {
            if (app()->environment('testing')) {
                Cache::put($redisKey, $data, $ttlSeconds);
                return true;
            }
            Log::error('Redis set error: ' . $e->getMessage());
            throw $e;
        }
    }

    public function has(string $key): bool
    {
        $redisKey = $this->prefix . $key;

        try {
            return (bool) Redis::exists($redisKey);
        } catch (\Throwable $e) {
            if (app()->environment('testing')) {
                return Cache::has($redisKey);
            }
            return false;
        }
    }

    public function delete(string $key): bool
    {
        $redisKey = $this->prefix . $key;

        try {
            return (bool) Redis::del($redisKey);
        } catch (\Throwable $e) {
            if (app()->environment('testing')) {
                Cache::forget($redisKey);
                return true;
            }
            return false;
        }
    }
}
