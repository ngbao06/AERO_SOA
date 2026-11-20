import httpx
import pytest

from app.main import app


@pytest.mark.asyncio
async def test_health_endpoint_returns_standard_envelope():
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://analytics.test",
    ) as client:
        response = await client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["message"] == "Analytics & Reporting Service is healthy"
    assert body["data"]["status"] == "UP"
    assert body["error"] is None
    assert body["timestamp"]
    assert body["requestId"]


@pytest.mark.asyncio
async def test_metrics_endpoint_exposes_prometheus_metrics():
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://analytics.test",
    ) as client:
        await client.get("/health")
        response = await client.get("/metrics")

    assert response.status_code == 200
    assert "http_requests_total" in response.text or "http_request_duration_seconds" in response.text
