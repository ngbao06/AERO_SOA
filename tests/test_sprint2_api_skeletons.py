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
        # Register
        res_reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "tester@example.com",
                "password": "StrongPassword!123",
                "fullName": "Test User",
            },
        )
        assert res_reg.status_code == 201
        assert res_reg.json()["success"] is True
        assert res_reg.json()["data"]["email"] == "tester@example.com"

        # Verify email
        res_ver = await client.post(
            "/api/v1/auth/verify-email",
            json={"email": "tester@example.com", "code": "123456"},
        )
        assert res_ver.status_code == 200
        assert res_ver.json()["data"]["status"] == "ACTIVE"

        # Login
        res_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "tester@example.com", "password": "StrongPassword!123"},
        )
        assert res_login.status_code == 200
        assert "tokens" in res_login.json()["data"]

        # Refresh token
        res_refresh = await client.post(
            "/api/v1/auth/refresh-token",
            json={"refreshToken": "mock_rf"},
        )
        assert res_refresh.status_code == 200
        assert res_refresh.json()["data"]["accessToken"] is not None

        # Users list
        res_users = await client.get("/api/v1/users")
        assert res_users.status_code == 200
        assert len(res_users.json()["data"]) >= 1

        # Notifications
        res_notif = await client.get("/api/v1/notifications")
        assert res_notif.status_code == 200
        assert res_notif.json()["success"] is True


@pytest.mark.asyncio
async def test_flight_catalog_endpoints():
    transport = ASGITransport(app=flight_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Airports list
        res_airp = await client.get("/api/v1/airports")
        assert res_airp.status_code == 200
        assert len(res_airp.json()["data"]) >= 1

        # Airlines list
        res_airl = await client.get("/api/v1/airlines")
        assert res_airl.status_code == 200
        assert len(res_airl.json()["data"]) >= 1

        # Search flights
        res_search = await client.get(
            "/api/v1/flights/search",
            params={"from": "SGN", "to": "HAN", "date": "2026-10-24"},
        )
        assert res_search.status_code == 200
        assert res_search.json()["data"][0]["flightNumber"] == "VN123"

        # Internal verify endpoint
        res_int_ver = await client.get("/internal/flights/flig_123/verify")
        assert res_int_ver.status_code == 200
        assert res_int_ver.json()["data"]["status"] == "SCHEDULED"


@pytest.mark.asyncio
async def test_booking_and_seat_endpoints():
    transport = ASGITransport(app=booking_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Seat map
        res_map = await client.get("/api/v1/seats/map/flig_123")
        assert res_map.status_code == 200
        assert res_map.json()["data"]["totalSeats"] >= 1

        # Seat lock
        res_lock = await client.post(
            "/api/v1/seats/lock",
            json={"flightId": "flig_123", "seatNumbers": ["12A"]},
        )
        assert res_lock.status_code == 200
        assert len(res_lock.json()["data"]["lockedSeats"]) == 1

        # Create booking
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
        assert res_book.status_code == 201
        assert res_book.json()["data"]["status"] == "PENDING_PAYMENT"

        # Cancel booking
        res_cancel = await client.post("/api/v1/bookings/book_999/cancel")
        assert res_cancel.status_code == 200
        assert res_cancel.json()["data"]["status"] == "CANCELLED"

        # Ticket gate checkin
        res_gate = await client.post("/api/v1/tickets/tk_123/gate-checkin")
        assert res_gate.status_code == 200
        assert res_gate.json()["data"]["status"] == "CHECKED_IN"


@pytest.mark.asyncio
async def test_payment_endpoints():
    transport = ASGITransport(app=payment_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Create payment URL
        res_url = await client.post(
            "/api/v1/payments/create-url",
            json={"bookingId": "book_123", "provider": "VNPAY"},
        )
        assert res_url.status_code == 201
        assert "sandbox.vnpayment.vn" in res_url.json()["data"]["paymentUrl"]

        # IPN webhooks
        res_vnp_ipn = await client.post("/api/v1/payments/vnpay-ipn")
        assert res_vnp_ipn.status_code == 200
        assert res_vnp_ipn.json()["RspCode"] == "00"

        # Mock checkout
        res_mock = await client.post(
            "/api/v1/payments/mock-checkout",
            json={"paymentId": "pay_test_001", "status": "COMPLETED"},
        )
        assert res_mock.status_code == 200
        assert res_mock.json()["data"]["status"] == "COMPLETED"


@pytest.mark.asyncio
async def test_loyalty_and_voucher_endpoints():
    transport = ASGITransport(app=loyalty_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Profile
        res_prof = await client.get("/api/v1/loyalty/profile/usr_123")
        assert res_prof.status_code == 200
        assert res_prof.json()["data"]["tierName"] == "SILVER"

        # Vouchers list
        res_vouch = await client.get("/api/v1/vouchers")
        assert res_vouch.status_code == 200
        assert len(res_vouch.json()["data"]) >= 1

        # Validate voucher
        res_val = await client.post(
            "/api/v1/vouchers/validate",
            json={"voucherCode": "WELCOME100", "orderAmount": 1500000},
        )
        assert res_val.status_code == 200
        assert res_val.json()["data"]["isValid"] is True
        assert res_val.json()["data"]["discountApplied"] == 100000

        # Tier rules
        res_tier = await client.get("/api/v1/tier-rules")
        assert res_tier.status_code == 200
        assert len(res_tier.json()["data"]) >= 3


@pytest.mark.asyncio
async def test_analytics_and_reporting_endpoints():
    transport = ASGITransport(app=analytics_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Revenue
        res_rev = await client.get("/api/v1/reports/revenue")
        assert res_rev.status_code == 200
        assert res_rev.json()["data"]["totalRevenue"] > 0

        # Occupancy
        res_occ = await client.get("/api/v1/reports/flights-occupancy")
        assert res_occ.status_code == 200
        assert res_occ.json()["data"]["averageOccupancyRate"] > 0

        # Charts
        res_chart = await client.get("/api/v1/reports/charts")
        assert res_chart.status_code == 200
        assert res_chart.json()["data"]["chartType"] == "LINE"
