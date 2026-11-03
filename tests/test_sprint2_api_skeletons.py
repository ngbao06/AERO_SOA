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
        # Contract exists, but persistence/mail delivery is not implemented in Sprint 2.
        res_reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "tester@example.com",
                "password": "StrongPassword!123",
                "fullName": "Test User",
            },
        )
        assert res_reg.status_code == 501
        assert res_reg.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # Verify email
        res_ver = await client.post(
            "/api/v1/auth/verify-email",
            json={"email": "tester@example.com", "code": "123456"},
        )
        assert res_ver.status_code == 501

        # Login -> 501 NOT_IMPLEMENTED (no fake auth success!)
        res_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "tester@example.com", "password": "StrongPassword!123"},
        )
        assert res_login.status_code == 501
        assert res_login.json()["success"] is False
        assert res_login.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # Refresh token -> 501 NOT_IMPLEMENTED
        res_refresh = await client.post(
            "/api/v1/auth/refresh-token",
            json={"refreshToken": "mock_rf"},
        )
        assert res_refresh.status_code == 501
        assert res_refresh.json()["success"] is False

        # No database-backed list yet; do not return sample users.
        res_users = await client.get("/api/v1/users")
        assert res_users.status_code == 501

        # No MongoDB-backed list yet; do not return sample notifications.
        res_notif = await client.get("/api/v1/notifications")
        assert res_notif.status_code == 501


@pytest.mark.asyncio
async def test_flight_catalog_endpoints():
    transport = ASGITransport(app=flight_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Sprint 2 exposes contracts only; catalog data must come from repositories.
        res_airp = await client.get("/api/v1/airports")
        assert res_airp.status_code == 501

        # Airlines list
        res_airl = await client.get("/api/v1/airlines")
        assert res_airl.status_code == 501

        # Planes list
        res_planes = await client.get("/api/v1/planes")
        assert res_planes.status_code == 501

        # Search flights
        res_search = await client.get(
            "/api/v1/flights/search",
            params={"from": "SGN", "to": "HAN", "date": "2026-10-24"},
        )
        assert res_search.status_code == 501

        # Internal verify endpoint
        res_int_ver = await client.get("/internal/flights/flig_123/verify")
        assert res_int_ver.status_code == 501


@pytest.mark.asyncio
async def test_booking_and_seat_endpoints():
    transport = ASGITransport(app=booking_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Seat map -> 501 NOT_IMPLEMENTED (no fake seat map)
        res_map = await client.get("/api/v1/flights/flig_123/seats")
        assert res_map.status_code == 501
        assert res_map.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # Seat lock -> 501 NOT_IMPLEMENTED (distributed Redis lock not yet wired)
        res_lock = await client.post(
            "/api/v1/seats/locks",
            json={"flightId": "flig_123", "seatNumbers": ["12A"]},
        )
        assert res_lock.status_code == 501
        assert res_lock.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # Create booking -> 501 NOT_IMPLEMENTED (saga orchestration not yet wired)
        res_book = await client.post(
            "/api/v1/bookings",
            json={
                "flightId": "flig_123",
                "lockTokens": ["tok_12A_abc123"],
                "passengers": [
                    {
                        "fullName": "Nguyen Van A",
                        "idCard": "079200001234",
                        "seatNumber": "12A",
                        "ticketType": "ADULT",
                    }
                ],
            },
        )
        assert res_book.status_code == 501
        assert res_book.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # Cancel booking -> 501 NOT_IMPLEMENTED
        res_cancel = await client.post("/api/v1/bookings/book_999/cancel")
        assert res_cancel.status_code == 501


@pytest.mark.asyncio
async def test_payment_endpoints():
    transport = ASGITransport(app=payment_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Create payment URL -> 501 NOT_IMPLEMENTED (requires authoritative booking price check)
        res_url = await client.post(
            "/api/v1/payments/create-url",
            json={"bookingId": "book_123", "provider": "VNPAY"},
        )
        assert res_url.status_code == 501
        assert res_url.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # IPN webhooks -> 501 NOT_IMPLEMENTED (no fake ACK!)
        res_vnp_ipn = await client.post("/api/v1/payments/vnpay-ipn")
        assert res_vnp_ipn.status_code == 501
        assert res_vnp_ipn.json()["error"]["code"] == "NOT_IMPLEMENTED"

        # Refund -> 501 NOT_IMPLEMENTED (no fake refund!)
        res_refund = await client.post(
            "/api/v1/payments/pay_123/refund",
            json={"reason": "Customer cancellation"},
        )
        assert res_refund.status_code == 501

        # Mock gateway must still read a real stored payment; it cannot invent amount/status.
        res_mock = await client.post(
            "/api/v1/payments/mock-checkout",
            json={"paymentId": "pay_test_001", "status": "COMPLETED"},
        )
        assert res_mock.status_code == 501


@pytest.mark.asyncio
async def test_loyalty_and_voucher_endpoints():
    transport = ASGITransport(app=loyalty_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Seeded data is read through repositories in Sprint 3, not embedded in routes.
        res_tier = await client.get("/api/v1/tier-rules")
        assert res_tier.status_code == 501

        # Vouchers list -> 200
        res_vouch = await client.get("/api/v1/vouchers")
        assert res_vouch.status_code == 501

        # Validate voucher -> 200
        res_val = await client.post(
            "/api/v1/vouchers/validate",
            json={"voucherCode": "WELCOME100", "orderAmount": 1500000},
        )
        assert res_val.status_code == 501

        # Apply voucher -> 501 NOT_IMPLEMENTED
        res_apply = await client.post(
            "/api/v1/vouchers/apply",
            json={"code": "WELCOME10", "bookingId": "book_123"},
        )
        assert res_apply.status_code == 501


@pytest.mark.asyncio
async def test_analytics_and_reporting_endpoints():
    transport = ASGITransport(app=analytics_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Reporting must read MongoDB seed/read models, not return embedded metrics.
        res_dash = await client.get(
            "/api/v1/reports/dashboard",
            params={"from": "2026-09-01T00:00:00Z", "to": "2026-09-10T23:59:59Z"},
        )
        assert res_dash.status_code == 501

        # Revenue
        res_rev = await client.get(
            "/api/v1/reports/revenue",
            params={"from": "2026-09-01T00:00:00Z", "to": "2026-09-10T23:59:59Z"},
        )
        assert res_rev.status_code == 501

        # Load factor
        res_load = await client.get(
            "/api/v1/reports/load-factor",
            params={"from": "2026-09-01T00:00:00Z", "to": "2026-09-10T23:59:59Z"},
        )
        assert res_load.status_code == 501

        # Snapshots listing -> 501 NOT_IMPLEMENTED
        res_snap = await client.get("/api/v1/reports/snapshots")
        assert res_snap.status_code == 501
