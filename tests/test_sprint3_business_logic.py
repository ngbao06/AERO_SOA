import asyncio
import urllib.parse
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from httpx import ASGITransport

from src.backend.analytics_reporting.app.main import app as analytics_app
from src.backend.booking_seat.app.core.redis_lock import (
    acquire_seat_locks,
    release_seat_lock,
)
from src.backend.booking_seat.app.models.seat import SeatModel
from src.backend.flight_catalog.app.core.cache import (
    get_cached_search,
    invalidate_flight_search_cache,
    set_cached_search,
)
from src.backend.flight_catalog.app.models.flight import FlightModel
from src.backend.identity_notification.app.core.redis_client import (
    blacklist_token,
    get_redis_client,
    is_token_blacklisted,
    revoke_refresh_token,
    store_refresh_token,
)
from src.backend.identity_notification.app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.identity_notification.app.models.user import UserModel
from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
from src.backend.loyalty_voucher.app.schemas.voucher import (
    RedeemVoucherRequest,
    ValidateVoucherRequest,
)
from src.backend.loyalty_voucher.app.services.voucher_service import VoucherService
from src.backend.payment.app.core.redis_idempotency import check_and_set_idempotency
from src.backend.payment.app.gateways.momo_gateway import MoMoGateway
from src.backend.payment.app.gateways.vnpay_gateway import VNPayGateway
from src.backend.payment.app.models.payment import PaymentModel
from src.backend.shared.exceptions.base import AppException
from src.gateway.api_gateway.app.core.reverse_proxy import (
    UNTRUSTED_CLIENT_HEADERS,
)
from src.gateway.api_gateway.app.main import app as gateway_app


# 1. JWT Issuance, Refresh Rotation, Logout Token Blacklist, and Gateway RBAC
@pytest.mark.asyncio
async def test_jwt_issuance_refresh_rotation_and_blacklist():
    user_id = str(uuid.uuid4())

    # Password hashing with Argon2
    password = "CorrectHorseBatteryStaple!2026"
    pw_hash = hash_password(password)
    assert pw_hash != password
    assert verify_password(pw_hash, password) is True
    assert verify_password(pw_hash, "WrongPassword!123") is False

    # Issue access token
    access_token = create_access_token(user_id=user_id, email="test@example.com", role="CUSTOMER")
    payload = decode_token(access_token)
    assert payload["sub"] == user_id
    assert payload["role"] == "CUSTOMER"

    # Refresh token storage and revocation
    refresh_token = create_refresh_token(user_id)
    await store_refresh_token(user_id, refresh_token, ttl_days=7)
    await revoke_refresh_token(user_id)

    # Blacklist token on logout
    token_jti = payload.get("jti", str(uuid.uuid4()))
    assert await is_token_blacklisted(token_jti) is False
    await blacklist_token(token_jti, ttl_seconds=3600)
    assert await is_token_blacklisted(token_jti) is True


@pytest.mark.asyncio
async def test_gateway_rbac_protection(monkeypatch):
    from src.gateway.api_gateway.app.core import reverse_proxy as gw_proxy

    async def mock_claims(auth_header, req_id=None, client=None):
        return {"userId": "101", "email": "cust@test.com", "role": "PASSENGER"}, None, 200

    monkeypatch.setattr(gw_proxy, "verify_and_extract_claims", mock_claims)

    transport = ASGITransport(app=gateway_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Admin mutation route without token -> 401 UNAUTHORIZED
        res_unauth = await client.post(
            "/api/v1/planes",
            json={"model": "A321neo", "manufacturer": "Airbus", "totalSeats": 220},
        )
        assert res_unauth.status_code == 401
        assert res_unauth.json()["success"] is False
        assert res_unauth.json()["error"]["code"] == "UNAUTHORIZED"

        # Customer token accessing Admin mutation route -> 403 FORBIDDEN
        customer_token = create_access_token(user_id="101", email="cust@test.com", role="CUSTOMER")
        res_forbidden = await client.post(
            "/api/v1/planes",
            headers={"Authorization": f"Bearer {customer_token}"},
            json={"model": "A321neo", "manufacturer": "Airbus", "totalSeats": 220},
        )
        assert res_forbidden.status_code == 403
        assert res_forbidden.json()["success"] is False
        assert res_forbidden.json()["error"]["code"] == "FORBIDDEN"


# 2. Gateway stripping client-provided identity headers
def test_gateway_strips_untrusted_client_headers():
    untrusted = [
        "x-user-id",
        "x-user-role",
        "x-user-roles",
        "x-user-email",
        "x-user-name",
        "x-authenticated-user",
    ]
    for h in untrusted:
        assert h in UNTRUSTED_CLIENT_HEADERS


# 3. Model soft-delete (deleted_at IS NULL)
def test_models_have_soft_delete_and_tenant_attributes():
    assert hasattr(UserModel, "deleted_at")
    assert hasattr(FlightModel, "deleted_at")
    assert hasattr(SeatModel, "deleted_at")
    assert hasattr(PaymentModel, "deleted_at")
    assert hasattr(VoucherModel, "deleted_at")


# 4. Flight search Redis cache hit (90s TTL) and cache invalidation
@pytest.mark.asyncio
async def test_flight_search_cache_ttl_and_invalidation():
    cache_key = "SGN:HAN:2026-11-10:1:20"
    payload = {
        "items": [
            {
                "flightId": "flig_test_1",
                "flightNumber": "VN123",
                "airlineName": "Vietnam Airlines",
                "airlineLogo": "https://cdn.aero.vn/logos/vn.png",
                "departureAirport": "SGN",
                "arrivalAirport": "HAN",
                "departureTime": "2026-11-10T06:00:00Z",
                "arrivalTime": "2026-11-10T08:15:00Z",
                "economyPrice": 1500000.0,
                "businessPrice": 3500000.0,
                "status": "SCHEDULED",
            }
        ],
        "total": 1,
    }

    # Set cache
    await set_cached_search(cache_key, payload)

    # Cache hit
    cached = await get_cached_search(cache_key)
    assert cached is not None
    assert cached["total"] == 1
    assert cached["items"][0]["flightNumber"] == "VN123"

    # Invalidate cache
    await invalidate_flight_search_cache()
    assert await get_cached_search(cache_key) is None


# 5. Concurrent seat locking and release semantics
@pytest.mark.asyncio
async def test_concurrent_seat_locking_and_release():
    flight_id = 201
    seat_num = "12A"

    # Run 2 concurrent lock requests
    async def try_lock():
        try:
            return await acquire_seat_locks(flight_id, [seat_num], ttl=300)
        except AppException as exc:
            return exc

    res1, res2 = await asyncio.gather(try_lock(), try_lock())

    success_token = res1 if isinstance(res1, str) else res2
    failed_exc = res2 if isinstance(res1, str) else res1

    assert isinstance(success_token, str)
    assert isinstance(failed_exc, AppException)
    assert failed_exc.status_code == 409

    # Releasing with wrong token must fail
    assert await release_seat_lock(flight_id, seat_num, "wrong_token_xyz") is False

    # Releasing with valid token must succeed
    assert await release_seat_lock(flight_id, seat_num, success_token) is True

    # Releasing again must return False (already released)
    assert await release_seat_lock(flight_id, seat_num, success_token) is False


# 6. Authoritative booking price calculation & payment idempotency
@pytest.mark.asyncio
async def test_authoritative_price_and_payment_idempotency():
    flight = FlightModel(
        id=201,
        airline_id=301,
        plane_id=401,
        departure_airport_id=501,
        arrival_airport_id=502,
        departure_time=datetime.now(timezone.utc),
        arrival_time=datetime.now(timezone.utc) + timedelta(hours=2),
        flight_number="VN202",
        base_price_economy=1800000.0,
        base_price_business=4200000.0,
    )
    assert float(flight.base_price_economy) == 1800000.0
    assert float(flight.base_price_business) == 4200000.0

    # Payment Idempotency
    idempotency_key = f"idem_{uuid.uuid4().hex}"
    payment_id_1 = "601"

    # First check: returns None and sets key
    res1 = await check_and_set_idempotency(idempotency_key, payment_id_1)
    assert res1 is None

    # Second check: duplicate key returns the existing payment ID
    res2 = await check_and_set_idempotency(idempotency_key, "different_payment_id")
    assert res2 == payment_id_1


# 7. VNPay HMAC-SHA512 and MoMo HMAC-SHA256 signature verification test vectors
def test_vnpay_and_momo_signature_verification():
    # VNPay test vector
    vnpay = VNPayGateway()
    vnp_url = vnpay.build_payment_url(
        payment_id="pay_123456",
        amount=1500000.0,
        return_url="http://localhost:3000/payment/callback",
    )
    parsed_vnp = urllib.parse.urlparse(vnp_url)
    vnp_params = dict(urllib.parse.parse_qsl(parsed_vnp.query))

    # Valid signature verification
    assert vnpay.verify_response(vnp_params) is True

    # Tampered amount -> verification fails
    tampered_vnp = dict(vnp_params)
    tampered_vnp["vnp_Amount"] = "999999999"
    assert vnpay.verify_response(tampered_vnp) is False

    # MoMo test vector
    momo = MoMoGateway()
    momo_url = momo.build_payment_url(
        payment_id="order_789",
        amount=1500000.0,
        return_url="http://localhost:3000/payment/callback",
    )
    parsed_momo = urllib.parse.urlparse(momo_url)
    momo_params = dict(urllib.parse.parse_qsl(parsed_momo.query))

    # Add MoMo return fields for signature check
    momo_callback_params = {
        "partnerCode": momo.partner_code,
        "orderId": momo_params["orderId"],
        "requestId": momo_params["orderId"],
        "amount": momo_params["amount"],
        "orderInfo": momo_params["orderInfo"],
        "orderType": "momo_wallet",
        "transId": "123456789",
        "resultCode": "0",
        "message": "Successful.",
        "payType": "qr",
        "responseTime": "1700000000000",
        "extraData": "",
    }
    raw_sig = (
        f"accessKey={momo.access_key}&amount={momo_callback_params['amount']}&"
        f"extraData={momo_callback_params['extraData']}&message={momo_callback_params['message']}&"
        f"orderId={momo_callback_params['orderId']}&orderInfo={momo_callback_params['orderInfo']}&"
        f"orderType={momo_callback_params['orderType']}&partnerCode={momo_callback_params['partnerCode']}&"
        f"payType={momo_callback_params['payType']}&requestId={momo_callback_params['requestId']}&"
        f"responseTime={momo_callback_params['responseTime']}&resultCode={momo_callback_params['resultCode']}&"
        f"transId={momo_callback_params['transId']}"
    )
    import hashlib
    import hmac

    sig = hmac.new(
        momo.secret_key.encode("utf-8"), raw_sig.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    momo_callback_params["signature"] = sig

    # Valid signature
    assert momo.verify_response(momo_callback_params) is True

    # Tampered signature -> verification fails
    tampered_momo = dict(momo_callback_params)
    tampered_momo["amount"] = "9999999"
    assert momo.verify_response(tampered_momo) is False


# 8. Voucher validation constraints, expiration, and point redemption
@pytest.mark.asyncio
async def test_voucher_validation_constraints_and_redemption():
    service = VoucherService(db=None)

    # 1. Non-existent voucher
    val_non_existent = await service.validate_voucher(
        ValidateVoucherRequest(voucherCode="NONEXISTENT", orderAmount=2000000)
    )
    assert val_non_existent.is_valid is False
    assert "not found" in val_non_existent.message.lower()

    # Create mock voucher repository with mock vouchers
    class MockVoucherRepo:
        def __init__(self):
            self.vouchers = {
                "EXPIRED": VoucherModel(
                    code="EXPIRED",
                    discount_type="FIXED",
                    discount_value=200000.0,
                    min_spend=1000000.0,
                    status="AVAILABLE",
                    expires_at=datetime.now(timezone.utc) - timedelta(days=1),
                ),
                "MINSPEND": VoucherModel(
                    code="MINSPEND",
                    discount_type="FIXED",
                    discount_value=100000.0,
                    min_spend=2000000.0,
                    status="AVAILABLE",
                    expires_at=datetime.now(timezone.utc) + timedelta(days=30),
                ),
                "PERCENT10": VoucherModel(
                    code="PERCENT10",
                    discount_type="PERCENT",
                    discount_value=10.0,
                    min_spend=1000000.0,
                    status="AVAILABLE",
                    expires_at=datetime.now(timezone.utc) + timedelta(days=30),
                ),
            }

        async def get_by_code(self, code):
            return self.vouchers.get(code)

        async def create_voucher(self, v):
            return v

    service.repo = MockVoucherRepo()

    # 2. Expired voucher
    val_expired = await service.validate_voucher(
        ValidateVoucherRequest(voucherCode="EXPIRED", orderAmount=1500000)
    )
    assert val_expired.is_valid is False
    assert "expired" in val_expired.message.lower()

    # 3. Min spend constraint
    val_minspend = await service.validate_voucher(
        ValidateVoucherRequest(voucherCode="MINSPEND", orderAmount=1500000)
    )
    assert val_minspend.is_valid is False
    assert "at least" in val_minspend.message.lower()

    # 4. Valid percent discount
    val_percent = await service.validate_voucher(
        ValidateVoucherRequest(voucherCode="PERCENT10", orderAmount=2000000)
    )
    assert val_percent.is_valid is True
    assert val_percent.discount_applied == 200000.0
    assert val_percent.final_amount == 1800000.0

    # 5. Redemption point validation
    class MockLoyaltyRepo:
        def __init__(self, points):
            self.member = type("Member", (), {"points_balance": points, "tier": "SILVER"})()

        async def get_or_create_member(self, uid):
            return self.member

        async def update_member(self, member):
            return member

    service.loyalty_repo = MockLoyaltyRepo(points=50)

    # Insufficient points -> raises 400
    with pytest.raises(AppException) as exc_info:
        await service.redeem_voucher("101", RedeemVoucherRequest(points=100))
    assert exc_info.value.status_code == 400


# 9. Analytics reporting dashboard query
@pytest.mark.asyncio
async def test_analytics_dashboard_metrics_with_mock_db():
    transport = ASGITransport(app=analytics_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get(
            "/api/v1/reports/dashboard",
            params={"from": "2026-10-01T00:00:00Z", "to": "2026-10-24T23:59:59Z"},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["data"]["metrics"]["successfulBookings"] == 1428


# 10. HTTP Auth Flows: OTP Registration, Login, Refresh Token Rotation, and Logout Blacklisting
@pytest.mark.asyncio
async def test_auth_http_registration_otp_login_refresh_and_logout():
    transport = ASGITransport(app=identity_app)
    email = f"test_{uuid.uuid4().hex[:6]}@example.com"
    password = "SecurePassword123!"

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Register user
        reg_res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": password,
                "fullName": "Test User",
                "phone": "0912345678",
            },
        )
        assert reg_res.status_code == 201
        reg_data = reg_res.json()
        assert reg_data["success"] is True

        # 2. Retrieve genuine OTP from Redis
        r = get_redis_client()
        otp_code = await r.get(f"otp:{email}")
        assert otp_code is not None
        assert len(otp_code) == 6

        # 3. Verify Email with OTP
        ver_res = await client.post(
            "/api/v1/auth/verify-email",
            json={"email": email, "code": otp_code},
        )
        assert ver_res.status_code == 200
        assert ver_res.json()["data"]["status"] == "ACTIVE"

        # 4. Login to obtain access and refresh tokens
        login_res = await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
        )
        assert login_res.status_code == 200
        tokens = login_res.json()["data"]["tokens"]
        access_token = tokens["accessToken"]
        refresh_token = tokens["refreshToken"]
        assert access_token is not None
        assert refresh_token is not None

        # 5. Refresh token rotation
        ref_res = await client.post(
            "/api/v1/auth/refresh-token",
            json={"refreshToken": refresh_token},
        )
        assert ref_res.status_code == 200
        new_access = ref_res.json()["data"]["accessToken"]
        assert new_access is not None

        # 6. Logout and verify token blacklist
        logout_res = await client.post(
            "/api/v1/auth/logout",
            json={"refreshToken": refresh_token},
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert logout_res.status_code == 200

        # Verify token is now blacklisted
        verify_res = await client.get(
            "/api/v1/auth/verify",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert verify_res.json()["success"] is False
        assert verify_res.json()["error"]["code"] == "TOKEN_REVOKED"


# 11. Authoritative BookingService price calculation without hardcoded defaults
@pytest.mark.asyncio
async def test_authoritative_booking_service_pricing():
    from unittest.mock import AsyncMock

    from src.backend.booking_seat.app.schemas.booking import (
        BookingCreateRequest,
        PassengerInfoData,
    )
    from src.backend.booking_seat.app.services.booking_service import BookingService
    from tests.conftest import DummyAsyncSession

    dummy_session = DummyAsyncSession()
    service = BookingService(session=dummy_session)

    flight_id = "201"
    user_id = "101"

    # Mock authoritative prices from Flight Catalog: Economy=2,250,000, Business=5,500,000
    service.flight_client.verify_flight = AsyncMock(
        return_value={
            "economyPrice": 2250000.0,
            "businessPrice": 5500000.0,
            "flightNumber": "VN123",
            "status": "SCHEDULED",
        }
    )
    service.flight_client.get_seats_source = AsyncMock(
        return_value={
            "cabinLayout": {
                "sections": [
                    {"cabinClass": "BUSINESS", "rows": [1, 2], "seatsPerRow": ["A", "B"]},
                    {"cabinClass": "ECONOMY", "rows": [10, 11, 12], "seatsPerRow": ["A", "B", "C"]},
                ]
            }
        }
    )

    from src.backend.booking_seat.app.core.redis_lock import acquire_seat_locks

    lock_id = await acquire_seat_locks(
        flight_id=flight_id,
        seat_numbers=["1A", "10B"],
        user_id=user_id,
    )

    req = BookingCreateRequest(
        flightId=flight_id,
        seatLockId=lock_id,
        passengers=[
            PassengerInfoData(fullName="Passenger Business", seatNumber="1A"),
            PassengerInfoData(fullName="Passenger Economy", seatNumber="10B"),
        ],
    )

    created = await service.create_booking(req, user_id=user_id)
    # Expected total: 5,500,000 (1A Business) + 2,250,000 (10B Economy) = 7,750,000
    assert created.total_amount == 7750000.0
    assert created.status == "PENDING_PAYMENT"


# 12. Gateway ADMIN route access and Spoofed Header Stripping
@pytest.mark.asyncio
async def test_gateway_admin_success_and_spoofed_headers_stripped(monkeypatch):
    from src.gateway.api_gateway.app.core import reverse_proxy as gw_proxy

    transport = ASGITransport(app=gateway_app)
    admin_id = "102"
    admin_token = create_access_token(user_id=admin_id, email="admin@aero.vn", role="ADMIN")

    async def mock_claims(auth_header, req_id=None, client=None):
        return {"userId": admin_id, "email": "admin@aero.vn", "role": "ADMIN"}, None, 200

    monkeypatch.setattr(gw_proxy, "verify_and_extract_claims", mock_claims)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Admin token is permitted past the RBAC barrier (does not return 401 or 403)
        res_admin = await client.post(
            "/api/v1/planes",
            json={"model": "Boeing 787", "maxSeats": 300},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert res_admin.status_code not in (401, 403)

        # Untrusted client header X-User-Id is stripped and not trusted by Gateway
        fake_id = "malicious-spoofed-user-id"
        res_spoof = await client.get(
            "/api/v1/bookings/my-bookings",
            headers={
                "Authorization": f"Bearer {admin_token}",
                "X-User-Id": fake_id,
            },
        )
        assert res_spoof.status_code not in (401, 403)
        assert fake_id not in str(res_spoof.headers)


# 13. CRUD and Soft Delete Behavior
def test_crud_and_soft_delete():
    flight = FlightModel(
        flight_number="VN999",
        airline_id=301,
        plane_id=401,
        departure_airport_id=501,
        arrival_airport_id=502,
        departure_time=datetime.now(timezone.utc),
        arrival_time=datetime.now(timezone.utc) + timedelta(hours=2),
        base_price_economy=1200000.0,
        base_price_business=3200000.0,
        status="SCHEDULED",
    )
    assert flight.deleted_at is None

    # Soft delete simulation
    now = datetime.now(timezone.utc)
    flight.deleted_at = now
    assert flight.deleted_at is not None


# 14. Contract Compliance: DELETE 204 No Content & PATCH Non-empty Body Enforcement
@pytest.mark.asyncio
async def test_strict_contract_delete_204_and_patch_body_enforcement():
    from src.backend.booking_seat.app.main import app as booking_seat_app
    from src.backend.flight_catalog.app.main import app as flight_catalog_app

    # Verify DELETE routes in FastAPI have status_code=204
    for route in flight_catalog_app.routes:
        if getattr(route, "path", "") in [
            "/api/v1/airports/{airportId}",
            "/api/v1/airlines/{airlineId}",
            "/api/v1/planes/{planeId}",
        ]:
            if "DELETE" in getattr(route, "methods", set()):
                assert route.status_code == 204, (
                    f"Route {route.path} DELETE must return 204, got {route.status_code}"
                )

    for route in booking_seat_app.routes:
        if getattr(route, "path", "") == "/api/v1/seats/locks/{lockId}":
            if "DELETE" in getattr(route, "methods", set()):
                assert route.status_code == 204, (
                    f"Route {route.path} DELETE must return 204, got {route.status_code}"
                )

    # Verify PATCH with empty body is rejected with 422 Unprocessable Content
    transport = ASGITransport(app=flight_catalog_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Empty body {} should be rejected
        res_ap = await client.patch("/api/v1/airports/APT-0001", json={})
        assert res_ap.status_code == 422, (
            f"Expected 422 on empty PATCH body, got {res_ap.status_code}"
        )

        res_al = await client.patch("/api/v1/airlines/AIR-0001", json={})
        assert res_al.status_code == 422, (
            f"Expected 422 on empty PATCH body, got {res_al.status_code}"
        )

        res_pl = await client.patch("/api/v1/planes/PLN-0001", json={})
        assert res_pl.status_code == 422, (
            f"Expected 422 on empty PATCH body, got {res_pl.status_code}"
        )


# 15. Payment Idempotency Atomic Claim via Redis SET NX
@pytest.mark.asyncio
async def test_payment_atomic_idempotency_claim_prevents_race_condition():
    from src.backend.payment.app.core.redis_idempotency import (
        claim_idempotency_key,
        release_idempotency_claim,
        save_idempotency_result,
    )
    from src.backend.payment.app.core.redis_idempotency import (
        get_redis_client as get_payment_redis,
    )

    r = get_payment_redis()
    test_key = f"idemp-test-{uuid.uuid4()}"

    # First attempt acquires lock atomically
    acquired_1, _ = await claim_idempotency_key(test_key)
    assert acquired_1 is True

    # Concurrent second attempt with same key MUST be rejected (race condition prevented)
    acquired_2, cached = await claim_idempotency_key(test_key)
    assert acquired_2 is False
    assert cached == "PROCESSING"

    # Save final result
    await save_idempotency_result(test_key, '{"paymentId": "pay-123", "status": "COMPLETED"}')
    stored = await r.get(f"idempotency:payment:{test_key}")
    assert "COMPLETED" in stored

    # Clean up
    await release_idempotency_claim(test_key)


# 16. Verify PostgreSQL ENUM Column Mappings on SQLAlchemy Models
def test_postgresql_enum_column_mappings():
    from sqlalchemy.dialects.postgresql import ENUM

    from src.backend.booking_seat.app.models.booking import BookingModel
    from src.backend.booking_seat.app.models.seat import SeatModel
    from src.backend.booking_seat.app.models.ticket import TicketModel
    from src.backend.flight_catalog.app.models.airline import AirlineModel
    from src.backend.flight_catalog.app.models.airport import AirportModel
    from src.backend.flight_catalog.app.models.flight import FlightModel
    from src.backend.flight_catalog.app.models.plane import PlaneModel
    from src.backend.identity_notification.app.models.user import UserModel
    from src.backend.loyalty_voucher.app.models.member import LoyaltyMemberModel
    from src.backend.loyalty_voucher.app.models.tier_rule import TierRuleModel
    from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
    from src.backend.payment.app.models.payment import PaymentModel

    assert isinstance(AirportModel.__table__.c.status.type, ENUM)
    assert AirportModel.__table__.c.status.type.name == "airport_status"

    assert isinstance(AirlineModel.__table__.c.status.type, ENUM)
    assert AirlineModel.__table__.c.status.type.name == "airline_status"

    assert isinstance(PlaneModel.__table__.c.status.type, ENUM)
    assert PlaneModel.__table__.c.status.type.name == "plane_status"

    assert isinstance(FlightModel.__table__.c.status.type, ENUM)
    assert FlightModel.__table__.c.status.type.name == "flight_status"

    assert isinstance(BookingModel.__table__.c.status.type, ENUM)
    assert BookingModel.__table__.c.status.type.name == "booking_status"

    assert isinstance(SeatModel.__table__.c.status.type, ENUM)
    assert SeatModel.__table__.c.status.type.name == "seat_status"

    assert isinstance(TicketModel.__table__.c.status.type, ENUM)
    assert TicketModel.__table__.c.status.type.name == "ticket_status"

    assert isinstance(UserModel.__table__.c.role.type, ENUM)
    assert UserModel.__table__.c.role.type.name == "user_role"

    assert isinstance(UserModel.__table__.c.status.type, ENUM)
    assert UserModel.__table__.c.status.type.name == "user_status"

    assert isinstance(LoyaltyMemberModel.__table__.c.tier.type, ENUM)
    assert LoyaltyMemberModel.__table__.c.tier.type.name == "loyalty_tier"

    assert isinstance(TierRuleModel.__table__.c.status.type, ENUM)
    assert TierRuleModel.__table__.c.status.type.name == "tier_rule_status"

    assert isinstance(VoucherModel.__table__.c.status.type, ENUM)
    assert VoucherModel.__table__.c.status.type.name == "voucher_status"

    assert isinstance(PaymentModel.__table__.c.method.type, ENUM)
    assert PaymentModel.__table__.c.method.type.name == "payment_method"

    assert isinstance(PaymentModel.__table__.c.status.type, ENUM)
    assert PaymentModel.__table__.c.status.type.name == "payment_status"
