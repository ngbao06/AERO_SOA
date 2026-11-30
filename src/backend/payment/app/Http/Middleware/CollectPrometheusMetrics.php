<?php

namespace App\Http\Middleware;

use App\Services\Metrics\PrometheusMetricsService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CollectPrometheusMetrics
{
    public function __construct(
        private readonly PrometheusMetricsService $metrics
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->is('metrics')) {
            return $next($request);
        }

        $start = hrtime(true);
        $response = $next($request);
        $elapsedSeconds = max(0.0, (hrtime(true) - $start) / 1_000_000_000);

        $routeUri = $request->route()?->uri();
        $route = is_string($routeUri) && $routeUri !== '' ? '/' . ltrim($routeUri, '/') : 'unmatched';

        $this->metrics->recordHttpRequest(
            $request->getMethod(),
            $route,
            $response->getStatusCode(),
            $elapsedSeconds
        );

        return $response;
    }
}
