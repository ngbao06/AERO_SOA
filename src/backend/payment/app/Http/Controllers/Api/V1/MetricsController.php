<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Metrics\PrometheusMetricsService;
use Illuminate\Http\Response;

class MetricsController extends Controller
{
    public function __construct(
        private readonly PrometheusMetricsService $metrics
    ) {}

    public function index(): Response
    {
        return response($this->metrics->render(), 200)
            ->header('Content-Type', $this->metrics->contentType());
    }
}
