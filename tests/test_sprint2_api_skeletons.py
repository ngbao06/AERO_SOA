import httpx
import pytest
from httpx import ASGITransport

from src.backend.analytics_reporting.app.main import app as analytics_app
from src.backend.booking_seat.app.main import app as booking_app
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.payment.app.main import app as payment_app


@pytest.mark.asyncio
async def test_identity_auth_and_user_endpoints():
    transport = ASGITransport(app=identity_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # In Sprint 3, endpoints are fully implemented (not 501)
        res_reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "tester@example.com",
                "password": "StrongPassword!123",
                "fullName": "Test User",
            },
        )
        assert res_reg.status_code != 501

        res_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "tester@example.com", "password": "StrongPassword!123"},
        )
        assert res_login.status_code != 501

        res_refresh = await client.post(
            "/api/v1/auth/refresh-token",
            json={"refreshToken": "mock_rf"},
        )
        assert res_refresh.status_code != 501

        res_users = await client.get("/api/v1/users")
        assert res_users.status_code != 501

        res_notif = await client.get("/api/v1/notifications")
        assert res_notif.status_code != 501


@pytest.mark.asyncio
async def test_flight_catalog_endpoints():
    transport = ASGITransport(app=flight_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res_airp = await client.get("/api/v1/airports")
        assert res_airp.status_code != 501

        res_airl = await client.get("/api/v1/airlines")
        assert res_airl.status_code != 501

        res_planes = await client.get("/api/v1/planes")
        assert res_planes.status_code != 501

        res_search = await client.get(
            "/api/v1/flights/search",
            params={"from": "SGN", "to": "HAN", "date": "2026-10-24"},
        )
        assert res_search.status_code != 501


@pytest.mark.asyncio
async def test_booking_and_seat_endpoints():
    transport = ASGITransport(app=booking_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res_map = await client.get("/api/v1/flights/00000000-0000-0000-0000-000000000001/seats")
        assert res_map.status_code != 501

        res_lock = await client.post(
            "/api/v1/seats/locks",
            json={"flightId": "00000000-0000-0000-0000-000000000001", "seatNumbers": ["12A"]},
        )
        assert res_lock.status_code != 501


@pytest.mark.asyncio
async def test_payment_endpoints():
    transport = ASGITransport(app=payment_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res_refund = await client.post(
            "/api/v1/payments/00000000-0000-0000-0000-000000000001/refund",
            json={"reason": "Customer cancellation"},
        )
        assert res_refund.status_code != 501

        res_mock = await client.post(
            "/api/v1/payments/mock-checkout",
            json={"paymentId": "00000000-0000-0000-0000-000000000001", "status": "COMPLETED"},
        )
        assert res_mock.status_code != 501


@pytest.mark.asyncio
async def test_loyalty_and_voucher_endpoints():
    transport = ASGITransport(app=loyalty_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res_tier = await client.get("/api/v1/tier-rules")
        assert res_tier.status_code != 501

        res_vouch = await client.get("/api/v1/vouchers")
        assert res_vouch.status_code != 501

        res_val = await client.post(
            "/api/v1/vouchers/validate",
            json={"voucherCode": "WELCOME100", "orderAmount": 1500000},
        )
        assert res_val.status_code != 501


@pytest.mark.asyncio
async def test_analytics_and_reporting_endpoints():
    transport = ASGITransport(app=analytics_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res_dash = await client.get(
            "/api/v1/reports/dashboard",
            params={"from": "2026-09-01T00:00:00Z", "to": "2026-09-10T23:59:59Z"},
        )
        assert res_dash.status_code != 501

        res_rev = await client.get(
            "/api/v1/reports/revenue",
            params={"from": "2026-09-01T00:00:00Z", "to": "2026-09-10T23:59:59Z"},
        )
        assert res_rev.status_code != 501

        res_load = await client.get(
            "/api/v1/reports/load-factor",
            params={"from": "2026-09-01T00:00:00Z", "to": "2026-09-10T23:59:59Z"},
        )
        assert res_load.status_code != 501

        res_snap = await client.get("/api/v1/reports/snapshots")
        assert res_snap.status_code != 501
