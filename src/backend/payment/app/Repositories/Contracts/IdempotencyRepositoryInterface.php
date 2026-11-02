<?php

namespace App\Repositories\Contracts;

interface IdempotencyRepositoryInterface
{
    public function get(string $key): ?array;
    public function set(string $key, array $data, int $ttlSeconds = 86400): bool;
    public function setNx(string $key, array $data, int $ttlSeconds = 86400): bool;
    public function has(string $key): bool;
    public function delete(string $key): bool;
}
