<?php

namespace Tests\Feature;

use Tests\TestCase;

class MetricsEndpointTest extends TestCase
{
    public function test_metrics_endpoint_exposes_prometheus_text(): void
    {
        $this->get('/up')->assertStatus(200);

        $response = $this->get('/metrics');
        $response->assertStatus(200);
        $content = $response->getContent();
        $this->assertIsString($content);
        $this->assertStringContainsString('aero_payment_service_up', $content);
        $this->assertStringContainsString('aero_payment_http_requests_total', $content);
    }
}
