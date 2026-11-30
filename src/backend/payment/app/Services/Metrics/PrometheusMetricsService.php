<?php

namespace App\Services\Metrics;

use Prometheus\CollectorRegistry;
use Prometheus\RenderTextFormat;
use Prometheus\Storage\InMemory;
use Prometheus\Storage\Redis as PrometheusRedis;
use Throwable;

class PrometheusMetricsService
{
    private ?CollectorRegistry $registry = null;
    private static ?InMemory $fallbackStorage = null;

    public function recordHttpRequest(string $method, string $route, int $statusCode, float $durationSeconds): void
    {
        try {
            $registry = $this->registry();

            $counter = $registry->getOrRegisterCounter(
                'aero_payment',
                'http_requests_total',
                'Total HTTP requests processed by payment-service',
                ['method', 'route', 'status_code']
            );
            $counter->inc([$method, $route, (string) $statusCode]);

            $histogram = $registry->getOrRegisterHistogram(
                'aero_payment',
                'http_request_duration_seconds',
                'HTTP request duration in seconds for payment-service',
                ['method', 'route', 'status_code'],
                [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0]
            );
            $histogram->observe($durationSeconds, [$method, $route, (string) $statusCode]);
        } catch (Throwable) {
            // Never let metrics storage errors interrupt payment request processing.
        }
    }

    public function render(): string
    {
        try {
            $registry = $this->registry();
            $up = $registry->getOrRegisterGauge(
                'aero_payment',
                'service_up',
                'Availability gauge for payment-service',
                ['service']
            );
            $up->set(1, ['payment-service']);

            return (new RenderTextFormat())->render($registry->getMetricFamilySamples());
        } catch (Throwable) {
            return "# HELP aero_payment_service_up Availability gauge for payment-service\n# TYPE aero_payment_service_up gauge\naero_payment_service_up{service=\"payment-service\"} 1\n";
        }
    }

    public function contentType(): string
    {
        return RenderTextFormat::MIME_TYPE;
    }

    private function registry(): CollectorRegistry
    {
        if ($this->registry !== null) {
            return $this->registry;
        }

        if (!app()->environment('testing') && extension_loaded('redis')) {
            try {
                $redisConfig = config('database.redis.default', []);
                $password = $redisConfig['password'] ?? null;
                $storage = new PrometheusRedis([
                    'host' => (string) ($redisConfig['host'] ?? env('REDIS_HOST', 'redis')),
                    'port' => (int) ($redisConfig['port'] ?? env('REDIS_PORT', 6379)),
                    'password' => ($password === '' || $password === null) ? null : (string) $password,
                    'timeout' => 0.5,
                    'read_timeout' => '1.0',
                ]);
                $this->registry = new CollectorRegistry($storage, false);
                return $this->registry;
            } catch (Throwable) {
                // Fall back to process-local InMemory storage if Redis is unavailable.
            }
        }

        if (self::$fallbackStorage === null) {
            self::$fallbackStorage = new InMemory();
        }
        $this->registry = new CollectorRegistry(self::$fallbackStorage, false);
        return $this->registry;
    }
}
