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
