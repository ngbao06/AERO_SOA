import httpx
import pytest
from httpx import ASGITransport

from src.backend.analytics_reporting.app.main import app as analytics_app
from src.backend.booking_seat.app.main import app as booking_app
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.payment.app.main import app as payment_app
from src.gateway.api_gateway.app.main import app as gateway_app

SERVICES = [
    ("Flight Catalog", flight_app, "flight_catalog_service"),
    ("Booking & Seat", booking_app, "booking_seat_service"),
    ("Payment Service", payment_app, "payment_service"),
    ("Loyalty & Voucher", loyalty_app, "loyalty_voucher_service"),
    ("Identity & Notification", identity_app, "identity_notification_service"),
    ("Analytics & Reporting", analytics_app, "analytics_reporting_service"),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("name,app,service_name", SERVICES)
async def test_service_health_and_ready(name, app, service_name):
    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Test /health
        res_health = await client.get("/health")
        assert res_health.status_code == 200
        body_health = res_health.json()
        assert body_health["success"] is True
        assert body_health["data"]["status"] == "UP"
        assert body_health["data"]["service"] == service_name

        # Test /ready
        res_ready = await client.get("/ready")
        assert res_ready.status_code == 200
        body_ready = res_ready.json()
        assert body_ready["success"] is True
        assert body_ready["data"]["status"] in ("READY", "DEGRADED")
        assert body_ready["data"]["service"] == service_name


@pytest.mark.asyncio
async def test_gateway_index_and_ready():
    transport = ASGITransport(app=gateway_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res_index = await client.get("/")
        assert res_index.status_code == 200
        assert "AERO_SOA — API Gateway" in res_index.text

        res_ready = await client.get("/ready")
        assert res_ready.status_code == 200
        body_ready = res_ready.json()
        assert body_ready["success"] is True
        assert body_ready["data"]["status"] == "READY"


@pytest.mark.asyncio
async def test_request_id_middleware_propagation():
    transport = ASGITransport(app=flight_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # When X-Request-Id is passed
        res = await client.get("/health", headers={"X-Request-Id": "req_custom_999"})
        assert res.status_code == 200
        assert res.headers.get("X-Request-Id") == "req_custom_999"

        # When X-Request-Id is omitted, a new req_ is generated
        res2 = await client.get("/health")
        assert res2.status_code == 200
        assert res2.headers.get("X-Request-Id", "").startswith("req_")
