import os
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from httpx import ASGITransport

from src.backend.booking_seat.app.core.config import settings as booking_settings
from src.backend.booking_seat.app.main import app as booking_app
from src.backend.booking_seat.app.models.booking import BookingModel
from src.backend.booking_seat.app.schemas.booking import (
    BookingCreateRequest,
    BookingCreateResponseData,
    BookingInitiateRequest,
    PassengerInfoData,
)
from src.backend.booking_seat.app.schemas.seat import LockedSeatInfo, SeatLockResponseData
from src.backend.booking_seat.app.services.booking_service import BookingService
from src.backend.booking_seat.app.utils.cabin_layout import get_seat_cabin_class, parse_cabin_layout
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.flight_catalog.app.models.airline import AirlineModel
from src.backend.flight_catalog.app.models.airport import AirportModel
from src.backend.flight_catalog.app.models.flight import FlightModel
from src.backend.flight_catalog.app.models.plane import PlaneModel
from src.backend.flight_catalog.app.repositories.plane_repository import PlaneRepository
from src.backend.flight_catalog.app.schemas.flight import FlightStatusUpdateRequest
from src.backend.flight_catalog.app.services.flight_service import FlightService
from src.backend.identity_notification.app.core.security import create_access_token
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.identity_notification.app.models.user import UserModel
from src.backend.identity_notification.app.repositories.user_repository import UserRepository
from src.backend.loyalty_voucher.app.core.config import settings as loyalty_settings
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.loyalty_voucher.app.models.tier_rule import TierRuleModel
from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
from src.backend.loyalty_voucher.app.repositories.loyalty_repository import LoyaltyRepository
from src.backend.loyalty_voucher.app.repositories.voucher_repository import VoucherRepository
from src.backend.loyalty_voucher.app.schemas.voucher import (
    ApplyVoucherData,
    InternalApplyVoucherRequest,
)
from src.backend.loyalty_voucher.app.services.voucher_service import VoucherService
from src.backend.payment.app.main import app as payment_app
from src.backend.payment.app.models.payment import PaymentModel
from src.backend.payment.app.services.payment_service import PaymentService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.gateway.api_gateway.app.core import reverse_proxy as gw_proxy
from src.gateway.api_gateway.app.main import app as gateway_app


async def _fake_apply_voucher(
    _service,
    code_or_req,
    booking_id=None,
    user_id=None,
    amount=None,
):
    code = (
        getattr(code_or_req, "voucher_code", None)
        or getattr(code_or_req, "code", None)
        or str(code_or_req)
    )
    return ApplyVoucherData(
        voucherId=601,
        code=code,
        discountType="FIXED",
        discountValue="50000",
        discountAmount="50000" if amount is not None else None,
        finalAmount=str(amount - 50000) if amount is not None else None,
        status="USED",
        bookingId=booking_id,
    )


@pytest.mark.asyncio
async def test_public_apply_voucher_route_calls_service_with_supported_signature(monkeypatch):
    monkeypatch.setattr(VoucherService, "apply_voucher", _fake_apply_voucher)
    transport = ASGITransport(app=loyalty_app, raise_app_exceptions=False)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/v1/vouchers/apply",
            json={"code": "SAVE50K", "bookingId": "BKG-0701"},
            headers={"X-User-Id": "101"},
        )

    assert response.status_code == 200
    assert response.json()["data"]["code"] == "SAVE50K"


@pytest.mark.asyncio
async def test_internal_apply_voucher_route_calls_service_with_supported_signature(monkeypatch):
    monkeypatch.setattr(VoucherService, "apply_voucher", _fake_apply_voucher)
    transport = ASGITransport(app=loyalty_app, raise_app_exceptions=False)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/internal/vouchers/apply",
            json={
                "voucherCode": "SAVE50K",
                "bookingId": 701,
                "userId": 101,
                "amount": 600000,
            },
            headers={
                "X-Internal-Service": "booking-service",
                "X-Internal-Secret": loyalty_settings.INTERNAL_SERVICE_SECRET,
            },
        )

    assert response.status_code == 200
    assert response.json()["data"]["discountAmount"] == "50000"


@pytest.mark.asyncio
async def test_gateway_removes_from_public():
    """Verify that seats locks, bookings and payments require authentication on Gateway."""
    transport = ASGITransport(app=gateway_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # POST /seats/locks requires auth
        res_lock = await client.post(
            "/api/v1/seats/locks", json={"flightId": "FLT-0201", "seatNumbers": ["1A"]}
        )
        assert res_lock.status_code == 401

        # POST /bookings requires auth
        res_booking = await client.post("/api/v1/bookings", json={"flightId": "FLT-0201"})
        assert res_booking.status_code == 401

        # POST /payments requires auth
        res_payment = await client.post(
            "/api/v1/payments", json={"bookingId": "BKG-0701", "method": "VNPAY"}
        )
        assert res_payment.status_code == 401


@pytest.mark.asyncio
async def test_gateway_user_me_allowed_for_passenger(monkeypatch):
    """Ensure /api/v1/users/me returns HTTP 200 and exact user profile envelope for passenger."""
    user_id = "101"
    user_email = "passenger@aero.test"
    u_uuid = int(user_id)
    test_user = UserModel(
        id=u_uuid,
        email=user_email,
        full_name="Passenger Test",
        role="PASSENGER",
        status="ACTIVE",
    )
    monkeypatch.setattr(UserRepository, "get_by_id", AsyncMock(return_value=test_user))

    token = create_access_token(user_id=user_id, email=user_email, role="PASSENGER")

    # 1. Direct Identity Service check
    transport_id = ASGITransport(app=identity_app)
    async with httpx.AsyncClient(transport=transport_id, base_url="http://test") as id_client:
        res_id = await id_client.get("/api/v1/users/me", headers={"X-User-Id": user_id})
        assert res_id.status_code == 200
        data = res_id.json()["data"]
        assert data["userId"] == "USR-0101"
        assert data["email"] == user_email
        assert data["role"] == "PASSENGER"

    # 2. Gateway Proxying check (Gateway validates passenger token and forwards to identity)
    async def mock_claims(auth_header, req_id=None, client=None):
        return {"userId": user_id, "email": user_email, "role": "PASSENGER"}, None, 200

    async def mock_forward_request(*args, **kwargs):
        content_json = {
            "success": True,
            "message": "Success",
            "data": {
                "userId": "USR-0101",
                "email": user_email,
                "fullName": "Passenger Test",
                "role": "PASSENGER",
                "status": "ACTIVE",
            },
        }
        return httpx.Response(200, json=content_json, headers={"content-type": "application/json"})

    monkeypatch.setattr(gw_proxy, "verify_and_extract_claims", mock_claims)
    monkeypatch.setattr(httpx.AsyncClient, "request", mock_forward_request)

    transport_gw = ASGITransport(app=gateway_app)
    async with httpx.AsyncClient(transport=transport_gw, base_url="http://test") as client:
        res = await client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        assert body["data"]["userId"] == "USR-0101"
        assert body["data"]["email"] == user_email
        assert body["data"]["role"] == "PASSENGER"


@pytest.mark.asyncio
async def test_flight_status_transition_validation():
    """Verify state machine: invalid transition raises 409 INVALID_STATUS_TRANSITION."""
    session = AsyncMock()
    service = FlightService(session=session)

    f_id = 201
    flight = FlightModel(
        id=f_id,
        flight_number="VN123",
        airline_id=301,
        plane_id=401,
        departure_airport_id=501,
        arrival_airport_id=502,
        departure_time=datetime.now(timezone.utc),
        arrival_time=datetime.now(timezone.utc),
        base_price_economy=1000000.0,
        base_price_business=3000000.0,
        status="SCHEDULED",
    )
    flight.departure_airport = AirportModel(
        iata_code="SGN", name="Tan Son Nhat", city="HCMC", country="VN", timezone="UTC"
    )
    flight.arrival_airport = AirportModel(
        iata_code="HAN", name="Noi Bai", city="Hanoi", country="VN", timezone="UTC"
    )
    flight.plane = PlaneModel(registration_code="VN-A321", max_seats=180, cabin_layout={"rows": []})
    service.flight_repo.get_by_id = AsyncMock(return_value=flight)
    service.flight_repo.update = AsyncMock(return_value=flight)
    flight.airline = AirlineModel(code="VN", name="Vietnam Airlines")

    # Valid transition: SCHEDULED -> BOARDING
    res = await service.update_flight_status(
        str(f_id), FlightStatusUpdateRequest(status="BOARDING")
    )
    assert res.status == "BOARDING"

    # Invalid transition: BOARDING -> ARRIVED (must depart first)
    with pytest.raises(AppException) as exc_info:
        await service.update_flight_status(str(f_id), FlightStatusUpdateRequest(status="ARRIVED"))
    assert exc_info.value.status_code == 409
    assert exc_info.value.code == ErrorCode.INVALID_STATUS_TRANSITION.value


@pytest.mark.asyncio
async def test_plane_creation_requires_valid_cabin_layout():
    """Verify that plane creation requires non-empty cabin layout with rows/sections."""
    transport = ASGITransport(app=flight_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Invalid layout (missing rows and sections)
        res_bad = await client.post(
            "/api/v1/planes",
            json={
                "airlineId": "AIR-0301",
                "model": "A321",
                "totalSeats": 180,
                "cabinLayout": {"something": "else"},
            },
        )
        assert res_bad.status_code == 400
        assert res_bad.json()["error"]["code"] == "CABIN_LAYOUT_INVALID"


@pytest.mark.asyncio
async def test_payment_idempotency_key_validation():
    """Verify that payment creation requires Idempotency-Key of 16-100 characters."""
    transport = ASGITransport(app=payment_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        user_id = "101"
        # Missing Idempotency-Key
        res_missing = await client.post(
            "/api/v1/payments",
            json={"bookingId": "BKG-0701", "method": "VNPAY"},
            headers={"X-User-Id": user_id},
        )
        assert res_missing.status_code == 400
        assert res_missing.json()["error"]["code"] == "IDEMPOTENCY_KEY_REQUIRED"

        # Too short Idempotency-Key (< 16 chars)
        res_short = await client.post(
            "/api/v1/payments",
            json={"bookingId": "BKG-0702", "method": "VNPAY"},
            headers={"Idempotency-Key": "short-key", "X-User-Id": user_id},
        )
        assert res_short.status_code == 400
        assert res_short.json()["error"]["code"] == "IDEMPOTENCY_KEY_REQUIRED"


@pytest.mark.asyncio
async def test_loyalty_adjustment_requires_admin_role():
    """Verify that adjusting loyalty points requires ADMIN role header from Gateway."""
    transport = ASGITransport(app=loyalty_app)
    user_id = "USR-0101"
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Passenger role -> 403 Forbidden
        res_pax = await client.post(
            f"/api/v1/loyalty/users/{user_id}/adjustments",
            json={"type": "EARN", "points": 500, "reason": "Test bonus"},
            headers={"X-User-Id": user_id, "X-User-Role": "PASSENGER"},
        )
        assert res_pax.status_code == 403
        assert res_pax.json()["error"]["code"] == "FORBIDDEN"


@pytest.mark.asyncio
async def test_voucher_and_tier_rule_delete_returns_204(monkeypatch):
    """Verify that deleting vouchers and tier rules returns HTTP 204 No Content."""
    transport = ASGITransport(app=loyalty_app)
    r_uuid = 501
    v_uuid = 601
    rule = TierRuleModel(
        id=r_uuid, tier="GOLD", minimum_points=10000, minimum_flight_miles=15000, status="ACTIVE"
    )
    voucher = VoucherModel(
        id=v_uuid,
        code="DISCOUNT10",
        discount_type="FIXED",
        discount_value=100000,
        min_spend=500000,
        max_usage=100,
        usage_count=0,
        status="ACTIVE",
    )

    monkeypatch.setattr(LoyaltyRepository, "get_tier_rule_by_id", AsyncMock(return_value=rule))
    monkeypatch.setattr(LoyaltyRepository, "update_tier_rule", AsyncMock(return_value=rule))
    monkeypatch.setattr(VoucherRepository, "get_by_id", AsyncMock(return_value=voucher))
    monkeypatch.setattr(VoucherRepository, "update_voucher", AsyncMock(return_value=voucher))

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Delete tier rule
        res_rule = await client.delete(f"/api/v1/tier-rules/TIR-{r_uuid:04d}")
        assert res_rule.status_code == 204

        # Delete voucher
        res_voucher = await client.delete(f"/api/v1/vouchers/VCH-{v_uuid:04d}")
        assert res_voucher.status_code == 204


@pytest.mark.asyncio
async def test_booking_ownership_fail_closed():
    """Verify that booking detail access fails closed when identity is missing or mismatched."""
    b_id = 701
    owner_id = 101
    booking = BookingModel(
        id=b_id,
        user_id=owner_id,
        flight_id=201,
        status="CONFIRMED",
        total_amount=1500000.0,
    )

    service = BookingService(session=AsyncMock())
    service.booking_repo.get_by_id = AsyncMock(return_value=booking)
    service.booking_repo.get_tickets_by_booking_id = AsyncMock(return_value=[])

    # 1. Missing identity (None) when not ADMIN -> 401 UNAUTHORIZED
    with pytest.raises(AppException) as exc_401:
        await service.get_booking_detail(str(b_id), client_user_id=None, client_role="PASSENGER")
    assert exc_401.value.status_code == 401
    assert exc_401.value.code == ErrorCode.UNAUTHORIZED.value

    # 2. Mismatched identity (different passenger) -> 403 FORBIDDEN
    other_user_id = "102"
    with pytest.raises(AppException) as exc_403:
        await service.get_booking_detail(
            str(b_id), client_user_id=other_user_id, client_role="PASSENGER"
        )
    assert exc_403.value.status_code == 403
    assert exc_403.value.code == ErrorCode.FORBIDDEN.value

    # 3. Owner passenger -> OK
    res_owner = await service.get_booking_detail(
        str(b_id), client_user_id=str(owner_id), client_role="PASSENGER"
    )
    assert res_owner.booking_id == b_id

    # 4. Admin -> OK without user identity
    res_admin = await service.get_booking_detail(
        str(b_id), client_user_id=None, client_role="ADMIN"
    )
    assert res_admin.booking_id == b_id


@pytest.mark.asyncio
async def test_payment_ownership_cross_user_rejected():
    """Verify payment ownership checks: missing identity (401), cross-user (403), admin (200)."""
    p_id = 801
    b_id = 701
    owner_user_id = "101"
    payment = PaymentModel(
        id=p_id,
        booking_id=b_id,
        amount=2000000.0,
        status="PROCESSING",
    )

    service = PaymentService(db=AsyncMock())
    service.booking_client.get_booking = AsyncMock(
        return_value={"bookingId": str(b_id), "userId": owner_user_id}
    )

    # 1. Missing identity when not ADMIN -> 401 UNAUTHORIZED
    with pytest.raises(AppException) as exc_401:
        await service.verify_payment_ownership(
            payment, client_user_id=None, client_role="PASSENGER"
        )
    assert exc_401.value.status_code == 401
    assert exc_401.value.code == ErrorCode.UNAUTHORIZED.value

    # 2. Cross-user mismatch -> 403 FORBIDDEN
    attacker_id = "102"
    with pytest.raises(AppException) as exc_403:
        await service.verify_payment_ownership(
            payment, client_user_id=attacker_id, client_role="PASSENGER"
        )
    assert exc_403.value.status_code == 403
    assert exc_403.value.code == ErrorCode.FORBIDDEN.value

    # 3. Owner -> Passes without exception
    await service.verify_payment_ownership(
        payment, client_user_id=owner_user_id, client_role="PASSENGER"
    )

    # 4. Admin -> Passes without exception
    await service.verify_payment_ownership(payment, client_user_id=None, client_role="ADMIN")


@pytest.mark.asyncio
async def test_voucher_min_spend_validation():
    """Verify voucher min_spend validation: order below minimum spend raises 400 VALIDATION_ERROR."""
    voucher = VoucherModel(
        id=601,
        code="SAVE100K",
        discount_type="FIXED",
        discount_value=100000,
        min_spend=1500000,
        status="ACTIVE",
        expires_at=datetime.now(timezone.utc) + timedelta(days=30),
        max_usage=100,
        usage_count=0,
    )

    service = VoucherService(db=AsyncMock())
    service.repo.get_by_code_for_update = AsyncMock(return_value=voucher)

    # Order amount 1,000,000 < min_spend 1,500,000 -> 400 VALIDATION_ERROR
    req_below = InternalApplyVoucherRequest(voucherCode="SAVE100K", bookingId=701, amount=1000000)
    with pytest.raises(AppException) as exc_info:
        await service.apply_voucher(req_below)
    assert exc_info.value.status_code == 400
    assert exc_info.value.code == ErrorCode.VALIDATION_ERROR.value


@pytest.mark.asyncio
async def test_dynamic_tier_rules_and_flight_miles():
    """Verify dynamic tier evaluation from database and flight miles multiplier (Business x2)."""
    from src.backend.loyalty_voucher.app.models.member import LoyaltyMemberModel
    from src.backend.loyalty_voucher.app.services.loyalty_service import LoyaltyService

    service = LoyaltyService(db=AsyncMock())
    rules = [
        TierRuleModel(id=501, tier="SILVER", minimum_points=0, status="ACTIVE"),
        TierRuleModel(id=502, tier="GOLD", minimum_points=5000, status="ACTIVE"),
        TierRuleModel(id=503, tier="DIAMOND", minimum_points=10000, status="ACTIVE"),
    ]
    service.repo.list_tier_rules = AsyncMock(return_value=rules)

    u_id = 101
    member = LoyaltyMemberModel(id=401, user_id=u_id, tier="SILVER", points_balance=0)
    service.repo.get_or_create_member = AsyncMock(return_value=member)
    service.repo.update_member = AsyncMock(return_value=member)
    service._log_history = AsyncMock()

    # 1. Economy flight (1000 miles) -> 1000 points
    await service.record_flight(str(u_id), miles=1000, seat_class="ECONOMY", flight_id="201")
    assert member.points_balance == 1000
    assert member.tier == "SILVER"

    # 2. Business flight (2500 miles * 2 = 5000 points) -> Total 6000 points -> Promoted to GOLD!
    await service.record_flight(str(u_id), miles=2500, seat_class="BUSINESS", flight_id="202")
    assert member.points_balance == 6000
    assert member.tier == "GOLD"


@pytest.mark.asyncio
async def test_gateway_identity_down_returns_503(monkeypatch):
    """Verify that Gateway returns 503 UPSTREAM_UNAVAILABLE (fail-closed) when Identity service is unreachable."""
    transport = ASGITransport(app=gateway_app)
    token = create_access_token(user_id=str(uuid.uuid4()), email="test@aero.test", role="PASSENGER")

    async def mock_identity_fail(auth_header, req_id=None, client=None):
        return (
            None,
            ResponseEnvelope.fail(
                code=ErrorCode.UPSTREAM_UNAVAILABLE.value,
                message="Identity service unreachable",
                request_id=req_id,
            ),
            503,
        )

    monkeypatch.setattr(gw_proxy, "verify_and_extract_claims", mock_identity_fail)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 503
        body = res.json()
        assert body["error"]["code"] == "UPSTREAM_UNAVAILABLE"


@pytest.mark.asyncio
async def test_booking_initiate_success_and_failure_releases_lock():
    """Verify /bookings/initiate creates PENDING_PAYMENT booking and failure releases Redis lock."""
    service = BookingService(session=AsyncMock())
    f_id = "201"
    u_id = "101"
    lock_token = str(uuid.uuid4())

    mock_lock_res = SeatLockResponseData(
        lock_id=lock_token,
        flight_id=f_id,
        seat_numbers=["12A"],
        expires_at="2026-11-05T00:00:00Z",
        locked_seats=[
            LockedSeatInfo(seatNumber="12A", lockToken=lock_token, expiresAt="2026-11-05T00:00:00Z")
        ],
    )
    service.seat_service.lock_seats = AsyncMock(return_value=mock_lock_res)
    b_uuid = 701
    mock_booking = BookingCreateResponseData(
        id=b_uuid,
        bookingId=b_uuid,
        userId=int(u_id),
        flightId=int(f_id),
        pnr="AERO789",
        status="PENDING_PAYMENT",
        totalAmount=1500000.0,
        expiresAt="2026-11-05T00:15:00Z",
    )
    service.create_booking = AsyncMock(return_value=mock_booking)

    req = BookingInitiateRequest(
        flightId=f_id,
        seatNumbers=["12A"],
        passengers=[
            PassengerInfoData(
                fullName="Nguyen Van A", identityDocument="079095001234", seatNumber="12A"
            )
        ],
        voucherCode=None,
    )

    result = await service.initiate_booking(req, user_id=u_id)
    assert result.status == "PENDING_PAYMENT"
    create_args = service.create_booking.call_args[0][0]
    assert create_args.seat_lock_id == lock_token

    # Failure case: create_booking raises error -> releases Redis lock immediately
    service.seat_service.release_lock_by_id = AsyncMock()
    service.create_booking = AsyncMock(
        side_effect=RuntimeError("Database error during booking creation")
    )

    with pytest.raises(RuntimeError):
        await service.initiate_booking(req, user_id=u_id)
    service.seat_service.release_lock_by_id.assert_called_once_with(lock_token, user_id=u_id)


@pytest.mark.asyncio
async def test_booking_status_ownership_fail_closed():
    """Verify GET /bookings/{id}/status fails closed on missing identity (401), cross-user (403), admin (200)."""
    b_id = 701
    owner_id = 101
    booking = BookingModel(
        id=b_id,
        user_id=owner_id,
        flight_id=201,
        status="PENDING_PAYMENT",
        total_amount=1000000.0,
    )

    service = BookingService(session=AsyncMock())
    service.booking_repo.get_by_id = AsyncMock(return_value=booking)

    # 1. Missing identity header when not ADMIN -> 401 UNAUTHORIZED
    with pytest.raises(AppException) as exc_401:
        await service.get_booking_status(str(b_id), client_user_id=None, client_role="PASSENGER")
    assert exc_401.value.status_code == 401

    # 2. Attacker user ID -> 403 FORBIDDEN
    attacker_id = "102"
    with pytest.raises(AppException) as exc_403:
        await service.get_booking_status(
            str(b_id), client_user_id=attacker_id, client_role="PASSENGER"
        )
    assert exc_403.value.status_code == 403

    # 3. Owner user ID -> 200 OK
    res_owner = await service.get_booking_status(
        str(b_id), client_user_id=str(owner_id), client_role="PASSENGER"
    )
    assert res_owner.booking_id == b_id
    assert res_owner.booking_status == "PENDING_PAYMENT"

    # 4. Admin -> 200 OK without client_user_id
    res_admin = await service.get_booking_status(
        str(b_id), client_user_id=None, client_role="ADMIN"
    )
    assert res_admin.booking_id == b_id


@pytest.mark.asyncio
async def test_payment_idempotency_fingerprint_behavior(monkeypatch):
    """Verify payment idempotency: replay on same fingerprint, 409 on different booking/method, 403 on different user."""
    service = PaymentService(db=AsyncMock())
    user_1 = "101"
    user_2 = "102"
    booking_1 = "701"
    booking_2 = "702"
    idemp_key = "test-idemp-fingerprint-key-12345678"

    service.booking_client.get_booking = AsyncMock(
        return_value={"bookingId": booking_1, "userId": user_1, "totalAmount": 1500000}
    )

    cached_store = {}

    async def mock_claim(key, ttl=86400):
        if key in cached_store:
            return False, cached_store[key]
        cached_store[key] = "PROCESSING"
        return True, None

    async def mock_save(key, val, ttl=86400):
        cached_store[key] = val

    monkeypatch.setattr(
        "src.backend.payment.app.services.payment_service.claim_idempotency_key", mock_claim
    )
    monkeypatch.setattr(
        "src.backend.payment.app.services.payment_service.save_idempotency_result", mock_save
    )

    created_payment = PaymentModel(
        id=801, booking_id=int(booking_1), amount=1500000.0, status="PROCESSING"
    )
    service.payment_repo.create_payment = AsyncMock(return_value=created_payment)
    service.payment_repo.create_transaction = AsyncMock()

    # 1. First payment creation
    res1 = await service.create_payment_url(
        booking_id_str=booking_1,
        provider="VNPAY",
        idempotency_key=idemp_key,
        client_user_id=user_1,
        client_role="PASSENGER",
    )
    assert res1.booking_id == int(booking_1)
    assert res1.provider == "VNPAY"

    # 2. Retry with same key and same fingerprint -> cached response
    res2 = await service.create_payment_url(
        booking_id_str=booking_1,
        provider="VNPAY",
        idempotency_key=idemp_key,
        client_user_id=user_1,
        client_role="PASSENGER",
    )
    assert res2.payment_id == res1.payment_id

    # 3. Same key, different booking -> 409 IDEMPOTENCY_CONFLICT
    with pytest.raises(AppException) as exc_bkg:
        await service.create_payment_url(
            booking_id_str=booking_2,
            provider="VNPAY",
            idempotency_key=idemp_key,
            client_user_id=user_1,
            client_role="PASSENGER",
        )
    assert exc_bkg.value.status_code == 409
    assert exc_bkg.value.code == ErrorCode.IDEMPOTENCY_CONFLICT.value

    # 4. Same key, different method -> 409 IDEMPOTENCY_CONFLICT
    with pytest.raises(AppException) as exc_meth:
        await service.create_payment_url(
            booking_id_str=booking_1,
            provider="MOMO",
            idempotency_key=idemp_key,
            client_user_id=user_1,
            client_role="PASSENGER",
        )
    assert exc_meth.value.status_code == 409

    # 5. Same key, different user -> 403 FORBIDDEN
    with pytest.raises(AppException) as exc_user:
        await service.create_payment_url(
            booking_id_str=booking_1,
            provider="VNPAY",
            idempotency_key=idemp_key,
            client_user_id=user_2,
            client_role="PASSENGER",
        )
    assert exc_user.value.status_code == 403


@pytest.mark.asyncio
async def test_cached_payment_without_identity_rejected(monkeypatch):
    """Verify payment idempotency cache hit without authenticated identity is rejected with 401 fail-closed."""
    service = PaymentService(db=AsyncMock())
    user_1 = "101"
    booking_1 = "701"
    idemp_key = "test-cached-unauth-key-12345678"

    cached_payload = {
        "fingerprint": {
            "userId": user_1,
            "bookingId": booking_1,
            "method": "VNPAY",
        },
        "id": "801",
        "paymentId": "801",
        "bookingId": booking_1,
        "paymentUrl": "http://vnpay.vn/test",
        "checkoutUrl": "http://vnpay.vn/test",
        "method": "VNPAY",
        "provider": "VNPAY",
        "status": "PROCESSING",
        "amount": 1500000.0,
    }

    async def mock_claim(key, ttl=86400):
        # Key already claimed/exists in cache
        import json

        return False, json.dumps(cached_payload)

    monkeypatch.setattr(
        "src.backend.payment.app.services.payment_service.claim_idempotency_key", mock_claim
    )

    # 1. Missing client_user_id on cache hit -> raises 401 UNAUTHORIZED
    with pytest.raises(AppException) as exc_unauth:
        await service.create_payment_url(
            booking_id_str=booking_1,
            provider="VNPAY",
            idempotency_key=idemp_key,
            client_user_id=None,
            client_role=None,
        )
    assert exc_unauth.value.status_code == 401
    assert exc_unauth.value.code == ErrorCode.UNAUTHORIZED.value

    # 2. Empty string client_user_id on cache hit -> raises 401 UNAUTHORIZED
    with pytest.raises(AppException) as exc_empty:
        await service.create_payment_url(
            booking_id_str=booking_1,
            provider="VNPAY",
            idempotency_key=idemp_key,
            client_user_id=" ",
            client_role=None,
        )
    assert exc_empty.value.status_code == 401


@pytest.mark.asyncio
async def test_internal_service_secret_enforced(monkeypatch):
    """Verify internal service endpoints enforce secret on Booking and Loyalty services."""
    from src.backend.booking_seat.app.repositories.booking_repository import BookingRepository

    b_uuid = 701
    u_uuid = 101
    booking = BookingModel(
        id=b_uuid,
        user_id=u_uuid,
        flight_id=201,
        status="PENDING_PAYMENT",
        total_amount=2500000.0,
    )
    monkeypatch.setattr(BookingRepository, "get_by_id", AsyncMock(return_value=booking))

    transport_booking = ASGITransport(app=booking_app)
    async with httpx.AsyncClient(transport=transport_booking, base_url="http://test") as b_client:
        # Missing secret -> 403 Forbidden
        res_no_sec = await b_client.get(
            f"/internal/bookings/{b_uuid}/price", headers={"X-Internal-Service": "payment-service"}
        )
        assert res_no_sec.status_code == 403

        # Invalid secret -> 403 Forbidden
        res_bad_sec = await b_client.get(
            f"/internal/bookings/{b_uuid}/price",
            headers={"X-Internal-Service": "payment-service", "X-Internal-Secret": "wrong_secret"},
        )
        assert res_bad_sec.status_code == 403

        # Correct secret -> 200 OK with authoritative price and owner
        res_ok = await b_client.get(
            f"/internal/bookings/{b_uuid}/price",
            headers={
                "X-Internal-Service": "payment-service",
                "X-Internal-Secret": booking_settings.INTERNAL_SERVICE_SECRET,
            },
        )
        assert res_ok.status_code == 200
        data = res_ok.json()["data"]
        assert data["bookingId"] == b_uuid
        assert data["userId"] == u_uuid
        assert float(data["totalAmount"]) == 2500000.0

    # Test Loyalty Service internal endpoints and restore API
    transport_loyalty = ASGITransport(app=loyalty_app)
    async with httpx.AsyncClient(transport=transport_loyalty, base_url="http://test") as l_client:
        apply_payload = {
            "voucherCode": "PROMO2026",
            "bookingId": str(b_uuid),
            "amount": 1000000.0,
        }
        # 1. /internal/vouchers/apply without secret -> 403 Forbidden
        res_apply_no_sec = await l_client.post(
            "/internal/vouchers/apply",
            json=apply_payload,
            headers={"X-Internal-Service": "booking-service"},
        )
        assert res_apply_no_sec.status_code == 403

        # 2. /internal/vouchers/apply with bad secret -> 403 Forbidden
        res_apply_bad_sec = await l_client.post(
            "/internal/vouchers/apply",
            json=apply_payload,
            headers={"X-Internal-Service": "booking-service", "X-Internal-Secret": "bad_secret"},
        )
        assert res_apply_bad_sec.status_code == 403

        restore_payload = {
            "voucherId": 601,
            "sagaId": str(uuid.uuid4()),
            "reason": "Saga compensation",
        }
        # 3. /internal/vouchers/restore without secret -> 403 Forbidden
        res_restore_no_sec = await l_client.post(
            "/internal/vouchers/restore",
            json=restore_payload,
            headers={"X-Internal-Service": "booking-service"},
        )
        assert res_restore_no_sec.status_code == 403

        # 4. /api/v1/vouchers/{voucherId}/restore without secret -> 403 Forbidden
        v_dummy = "601"
        res_v1_restore_no_sec = await l_client.post(
            f"/api/v1/vouchers/{v_dummy}/restore",
            json=restore_payload,
            headers={"X-Internal-Service": "booking-service"},
        )
        assert res_v1_restore_no_sec.status_code == 403


@pytest.mark.asyncio
async def test_voucher_restore_contract_and_reusable_after_compensation():
    """Verify voucher restore with APIs.md contract schema {voucherId, sagaId, reason} decrements usage and allows reuse."""
    v_uuid = 601
    b_id1 = 701
    b_id2 = 702

    voucher = VoucherModel(
        id=v_uuid,
        code="SAVE50K",
        discount_type="FIXED",
        discount_value=50000,
        min_spend=500000,
        status="ACTIVE",
        expires_at=datetime.now(timezone.utc) + timedelta(days=10),
        max_usage=1,
        usage_count=0,
    )

    service = VoucherService(db=AsyncMock())
    service.repo.get_by_code_for_update = AsyncMock(return_value=voucher)
    service.repo.get_by_id_for_update = AsyncMock(return_value=voucher)
    service.repo.update_voucher = AsyncMock(return_value=voucher)

    # 1. First apply -> usage_count increments to 1
    req1 = InternalApplyVoucherRequest(voucherCode="SAVE50K", bookingId=b_id1, amount=600000)
    res1 = await service.apply_voucher(req1)
    assert res1.discount_applied == 50000
    assert voucher.usage_count == 1
    assert voucher.used_by_booking_id == b_id1

    # 2. Second apply before restore -> max_usage=1 exceeded -> raises 409 CONFLICT
    req2 = InternalApplyVoucherRequest(voucherCode="SAVE50K", bookingId=b_id2, amount=600000)
    with pytest.raises(AppException) as exc_max:
        await service.apply_voucher(req2)
    assert exc_max.value.status_code == 409
    assert exc_max.value.code == ErrorCode.CONFLICT.value

    # 3. Restore voucher with the booking owner required by the internal contract.
    restored = await service.restore_voucher(
        voucher_id=str(v_uuid),
        booking_id_str=str(b_id1),
        saga_id=str(uuid.uuid4()),
        reason="Payment failed during checkout",
    )
    assert restored.usage_count == 0
    assert restored.status == "AVAILABLE"
    assert restored.used_by_booking_id is None

    # 4. Third apply after restore -> now succeeds because usage_count was restored!
    res3 = await service.apply_voucher(req2)
    assert res3.discount_applied == 50000
    assert voucher.usage_count == 1
    assert voucher.used_by_booking_id == b_id2


@pytest.mark.asyncio
async def test_booking_create_rolls_back_on_voucher_failure():
    """Verify create_booking sets booking status CANCELLED and tickets VOIDED when voucher application fails."""
    import json

    from src.backend.booking_seat.app.core.redis_lock import get_redis_client

    service = BookingService(session=AsyncMock())
    b_id = 701
    u_id = 101
    f_id = 201
    lock_id = str(uuid.uuid4())

    r = get_redis_client()
    await r.set(
        f"lock_info:{lock_id}",
        json.dumps({"userId": str(u_id), "flightId": str(f_id), "seatNumbers": ["12A"]}),
    )

    mock_booking = BookingModel(
        id=b_id,
        user_id=u_id,
        flight_id=f_id,
        status="PENDING_PAYMENT",
        total_amount=1500000.0,
    )
    service.booking_repo.create_booking = AsyncMock(return_value=mock_booking)
    service.booking_repo.get_by_id = AsyncMock(return_value=None)
    service.booking_repo.update_status = AsyncMock()

    mock_seat = MagicMock(id=301, seat_number="12A")
    service.seat_repo.get_or_create_seat = AsyncMock(return_value=mock_seat)
    service.seat_repo.get_by_flight_and_number = AsyncMock(return_value=mock_seat)
    mock_ticket = MagicMock(id=401, booking_id=b_id, status="ISSUED")
    service.ticket_repo.create_ticket = AsyncMock(return_value=mock_ticket)
    service.ticket_repo.get_active_by_seat_id = AsyncMock(return_value=mock_ticket)
    service.ticket_repo.update_ticket = AsyncMock()

    service.flight_client.verify_flight = AsyncMock(
        return_value={
            "flightId": str(f_id),
            "status": "SCHEDULED",
            "economyPrice": 1500000.0,
            "businessPrice": 3000000.0,
        }
    )
    service.flight_client.get_seats_source = AsyncMock(
        return_value={
            "flightId": str(f_id),
            "cabinLayout": {
                "rows": [{"row": 12, "seats": [{"number": "12A", "cabinClass": "ECONOMY"}]}]
            },
        }
    )

    service.loyalty_client.validate_voucher = AsyncMock(
        return_value={
            "voucherCode": "INVALID_OR_EXHAUSTED",
            "discountAmount": 100000.0,
            "finalAmount": 1400000.0,
        }
    )

    # Simulate Loyalty Service rejecting the voucher
    service.loyalty_client.apply_voucher = AsyncMock(
        side_effect=AppException(
            code=ErrorCode.CONFLICT,
            message="Voucher usage limit reached.",
            status_code=409,
        )
    )

    req = BookingCreateRequest(
        flightId=str(f_id),
        seatLockId=lock_id,
        passengers=[
            PassengerInfoData(
                fullName="Tran Van B", identityDocument="079200001234", seatNumber="12A"
            )
        ],
        voucherCode="INVALID_OR_EXHAUSTED",
    )

    with pytest.raises(AppException) as exc:
        await service.create_booking(req, user_id=str(u_id))

    assert exc.value.status_code == 409
    assert service.booking_repo.update_status.called
    assert service.booking_repo.update_status.call_args[0][1] == "CANCELLED"
    assert service.ticket_repo.update_ticket.called
    assert mock_ticket.status == "VOIDED"


@pytest.mark.asyncio
async def test_cabin_layout_sections_and_rows_parsing():
    """Verify shared cabin layout parser handles sections and rows, detects invalid seats and cabin classes."""
    # 1. Valid sections layout
    sections_layout = {
        "sections": [
            {"cabinClass": "BUSINESS", "rows": [1, 2], "seatsPerRow": ["A", "B"]},
            {"cabinClass": "ECONOMY", "rows": [3, 4], "seatsPerRow": ["A", "B", "C", "D"]},
        ]
    }
    seat_map_sec = parse_cabin_layout(sections_layout)
    unique_seats = {s.lstrip("0") for s in seat_map_sec}
    assert len(unique_seats) == 2 * 2 + 2 * 4
    assert get_seat_cabin_class("1A", sections_layout) == "BUSINESS"
    assert get_seat_cabin_class("01A", sections_layout) == "BUSINESS"
    assert get_seat_cabin_class("3C", sections_layout) == "ECONOMY"

    # Unknown seat raises 400 SEAT_NOT_IN_LAYOUT
    with pytest.raises(AppException) as exc_sn:
        get_seat_cabin_class("99Z", sections_layout)
    assert exc_sn.value.status_code == 400
    assert exc_sn.value.code == ErrorCode.SEAT_NOT_IN_LAYOUT.value

    # 2. Valid rows layout
    rows_layout = {
        "rows": [
            {
                "row": 1,
                "cabinClass": "BUSINESS",
                "seats": [
                    {"number": "1A", "cabinClass": "BUSINESS"},
                    {"number": "1B", "cabinClass": "BUSINESS"},
                ],
            },
            {
                "row": 2,
                "cabinClass": "ECONOMY",
                "seats": [
                    {"number": "2A", "cabinClass": "ECONOMY"},
                    {"number": "2B", "cabinClass": "ECONOMY"},
                ],
            },
        ]
    }
    seat_map_rows = parse_cabin_layout(rows_layout)
    unique_seats_rows = {s.lstrip("0") for s in seat_map_rows}
    assert len(unique_seats_rows) == 4
    assert get_seat_cabin_class("1A", rows_layout) == "BUSINESS"
    assert get_seat_cabin_class("2B", rows_layout) == "ECONOMY"

    # 3. Invalid layout (empty) -> raises CABIN_LAYOUT_INVALID
    with pytest.raises(AppException) as exc_empty:
        parse_cabin_layout({})
    assert exc_empty.value.status_code == 400
    assert exc_empty.value.code == ErrorCode.CABIN_LAYOUT_INVALID.value

    # 4. Duplicate seat codes in rows -> raises CABIN_LAYOUT_INVALID
    dup_layout = {"rows": [{"row": 1, "seats": [{"number": "1A"}, {"number": "1A"}]}]}
    with pytest.raises(AppException) as exc_dup:
        parse_cabin_layout(dup_layout)
    assert exc_dup.value.status_code == 400
    assert exc_dup.value.code == ErrorCode.CABIN_LAYOUT_INVALID.value


@pytest.mark.asyncio
async def test_plane_update_seat_count_consistency(monkeypatch):
    """Verify PATCH /planes/{planeId} enforces seat count consistency against effective cabin layout."""
    plane_id = 401
    plane = PlaneModel(
        id=plane_id,
        airline_id=301,
        registration_code="VN-TEST1",
        max_seats=4,
        cabin_layout={
            "sections": [
                {"cabinClass": "BUSINESS", "rows": [1], "seatsPerRow": ["A", "B"]},
                {"cabinClass": "ECONOMY", "rows": [2], "seatsPerRow": ["A", "B"]},
            ]
        },
    )

    monkeypatch.setattr(PlaneRepository, "get_by_id", AsyncMock(return_value=plane))

    transport = ASGITransport(app=flight_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Update totalSeats to 10 without changing cabin_layout (4 seats) -> 400 CABIN_LAYOUT_INVALID
        res_mismatch = await client.patch(
            f"/api/v1/planes/PLN-{plane_id:04d}", json={"totalSeats": 10}
        )
        assert res_mismatch.status_code == 400
        assert res_mismatch.json()["error"]["code"] == "CABIN_LAYOUT_INVALID"

        # Update cabinLayout with 6 seats while max_seats is 4 -> 400 CABIN_LAYOUT_INVALID
        res_mismatch_layout = await client.patch(
            f"/api/v1/planes/PLN-{plane_id:04d}",
            json={
                "cabinLayout": {
                    "sections": [
                        {"cabinClass": "BUSINESS", "rows": [1], "seatsPerRow": ["A", "B", "C"]},
                        {"cabinClass": "ECONOMY", "rows": [2], "seatsPerRow": ["A", "B", "C"]},
                    ]
                }
            },
        )
        assert res_mismatch_layout.status_code == 400
        assert res_mismatch_layout.json()["error"]["code"] == "CABIN_LAYOUT_INVALID"

        # Valid update: totalSeats=6 matching new layout with 6 seats -> 200 OK
        res_valid = await client.patch(
            f"/api/v1/planes/PLN-{plane_id:04d}",
            json={
                "totalSeats": 6,
                "cabinLayout": {
                    "sections": [
                        {"cabinClass": "BUSINESS", "rows": [1], "seatsPerRow": ["A", "B", "C"]},
                        {"cabinClass": "ECONOMY", "rows": [2], "seatsPerRow": ["A", "B", "C"]},
                    ]
                },
            },
        )
        assert res_valid.status_code == 200
        assert res_valid.json()["data"]["totalSeats"] == 6


@pytest.mark.asyncio
async def test_analytics_date_range_and_group_by():
    """Verify ReportService respects date filtering without fallback and aggregates from Mongo."""
    from src.backend.analytics_reporting.app.services.report_service import ReportService

    mock_db = MagicMock()
    mock_cursor_empty = MagicMock()
    mock_cursor_empty.sort = MagicMock(return_value=mock_cursor_empty)
    mock_cursor_empty.to_list = AsyncMock(return_value=[])

    mock_daily_col = MagicMock()
    mock_daily_col.find = MagicMock(return_value=mock_cursor_empty)
    mock_daily_col.aggregate = MagicMock(return_value=mock_cursor_empty)
    mock_db.daily_revenue = mock_daily_col

    mock_occ_col = MagicMock()
    mock_occ_col.find = MagicMock(return_value=mock_cursor_empty)
    mock_db.flight_occupancy = mock_occ_col

    mock_route_col = MagicMock()
    mock_route_col.find = MagicMock(return_value=mock_cursor_empty)
    mock_db.route_popularity = mock_route_col

    mock_airline_col = MagicMock()
    mock_airline_col.find = MagicMock(return_value=mock_cursor_empty)
    mock_db.airline_revenue = mock_airline_col

    service = ReportService(db=mock_db)

    # 1. Out of range date window -> 0 metrics
    dash_metrics = await service.get_dashboard_metrics(
        "2020-01-01T00:00:00Z", "2020-01-02T00:00:00Z"
    )
    assert dash_metrics.metrics.successful_bookings == 0
    assert dash_metrics.metrics.total_revenue == "0.00"
    assert dash_metrics.metrics.sold_seats == 0

    # 2. Revenue report with no records -> empty items
    rev_report = await service.get_revenue_report(
        "day", "2020-01-01T00:00:00Z", "2020-01-02T00:00:00Z"
    )
    assert len(rev_report.items) == 0

    # 3. Load factor report with no records -> 0 load factor
    lf_report = await service.get_load_factor_report("2020-01-01T00:00:00Z", "2020-01-02T00:00:00Z")
    assert lf_report.sold_seats == 0
    assert lf_report.load_factor == 0.0


def test_frontend_no_account_mock_data_in_sprint3_components():
    """Verify that frontend web-client Sprint 3 components contain 0 references to accountMockData."""
    client_src = os.path.join("src", "frontend", "web-client", "src")
    components_dir = os.path.join(client_src, "components", "profile")
    pages_dir = os.path.join(client_src, "pages")

    checked_files = []
    for directory in [components_dir, pages_dir]:
        if os.path.exists(directory):
            for root, _, files in os.walk(directory):
                for f in files:
                    if f.endswith((".jsx", ".js")):
                        full_path = os.path.join(root, f)
                        checked_files.append(full_path)
                        with open(full_path, "r", encoding="utf-8") as file:
                            content = file.read()
                            assert "accountMockData" not in content, (
                                f"Forbidden accountMockData found in {full_path}"
                            )

    assert len(checked_files) > 0
