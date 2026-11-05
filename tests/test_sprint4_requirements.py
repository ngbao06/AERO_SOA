import asyncio
import base64
import hashlib
import hmac
import io
import json
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
import zxingcpp
from httpx import ASGITransport
from PIL import Image
from pymongo.errors import DuplicateKeyError
from sqlalchemy.exc import IntegrityError

from src.backend.booking_seat.app.clients.flight_client import FlightCatalogClient
from src.backend.booking_seat.app.core.config import settings as booking_settings
from src.backend.booking_seat.app.models.seat import SeatModel
from src.backend.booking_seat.app.schemas.booking import BookingCreateRequest, PassengerInfoData
from src.backend.booking_seat.app.services.booking_service import BookingService
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.flight_catalog.app.models.flight import FlightModel
from src.backend.flight_catalog.app.models.plane import PlaneModel
from src.backend.loyalty_voucher.app.core.config import settings as loyalty_settings
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
from src.backend.loyalty_voucher.app.schemas.voucher import InternalApplyVoucherRequest
from src.backend.loyalty_voucher.app.services.voucher_service import VoucherService
from src.backend.payment.app.core.config import settings as payment_settings
from src.backend.payment.app.gateways.momo_gateway import MoMoGateway
from src.backend.payment.app.gateways.vnpay_gateway import VNPayGateway
from src.backend.payment.app.main import app as payment_app
from src.backend.payment.app.models.payment import PaymentModel
from src.backend.payment.app.services.payment_service import PaymentService
from src.backend.shared.exceptions.base import AppException, ErrorCode


# =====================================================================
# 1. Booking gọi Flight verify đúng URL và header nội bộ
# =====================================================================
@pytest.mark.asyncio
async def test_booking_calls_flight_verify_with_correct_url_and_headers():
    captured_request = {}

    def mock_handler(request: httpx.Request):
        captured_request["url"] = str(request.url)
        captured_request["headers"] = dict(request.headers)
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "flightId": 1,
                    "flightNumber": "VN123",
                    "status": "SCHEDULED",
                    "departureTime": "2026-11-10T08:00:00Z",
                    "economyPrice": 1500000.0,
                    "businessPrice": 3500000.0,
                },
            },
        )

    transport = httpx.MockTransport(mock_handler)
    http_client = httpx.AsyncClient(transport=transport)
    client = FlightCatalogClient(base_url="http://testserver:8081", http_client=http_client)
    data = await client.verify_flight(1)
    await http_client.aclose()

    assert captured_request["url"] == "http://testserver:8081/internal/flights/1/verify"
    assert captured_request["headers"].get("x-internal-service") == "booking-service"
    assert (
        captured_request["headers"].get("x-internal-secret")
        == booking_settings.INTERNAL_SERVICE_SECRET
    )
    assert data["status"] == "SCHEDULED"


# =====================================================================
# 2. Booking timeout sau 3 giây và trả upstream error chuẩn
# =====================================================================
@pytest.mark.asyncio
async def test_booking_timeout_after_3_seconds_returns_gateway_error():
    def mock_timeout_handler(request: httpx.Request):
        raise httpx.TimeoutException("Read timed out after 3.0s")

    transport = httpx.MockTransport(mock_timeout_handler)
    http_client = httpx.AsyncClient(transport=transport)
    client = FlightCatalogClient(base_url="http://testserver:8081", http_client=http_client)
    with pytest.raises(AppException) as exc_info:
        await client.verify_flight(1)
    await http_client.aclose()

    assert exc_info.value.status_code in (503, 504)
    assert exc_info.value.code in (
        ErrorCode.GATEWAY_TIMEOUT.value,
        ErrorCode.SERVICE_UNAVAILABLE.value,
    )


@pytest.mark.asyncio
async def test_flight_catalog_client_reuses_one_shared_http_client(monkeypatch):
    monkeypatch.setattr(FlightCatalogClient, "_shared_client", None)

    first = FlightCatalogClient.shared_client()
    second = FlightCatalogClient.shared_client()

    assert first is second
    await FlightCatalogClient.close_shared_client()
    assert first.is_closed


# =====================================================================
# 3. Booking từ chối flight không phải SCHEDULED/DELAYED
# =====================================================================
@pytest.mark.asyncio
async def test_booking_rejects_flight_not_scheduled_or_delayed():
    service = BookingService(db=AsyncMock())
    service.booking_repo = AsyncMock()
    service.seat_repo = AsyncMock()
    service.ticket_repo = AsyncMock()
    service.flight_client = AsyncMock()

    user_id = "101"
    flight_id = "201"

    # Flight is CANCELLED
    service.flight_client.verify_flight = AsyncMock(
        return_value={
            "flightId": flight_id,
            "status": "CANCELLED",
            "economyPrice": 1200000.0,
            "businessPrice": 3000000.0,
        }
    )

    # Mock valid seat lock in Redis
    lock_id = str(uuid.uuid4())
    mock_redis = AsyncMock()
    mock_redis.get = AsyncMock(
        return_value=json.dumps(
            {
                "userId": user_id,
                "flightId": flight_id,
                "seatNumbers": ["12A"],
            }
        )
    )

    req = BookingCreateRequest(
        flightId=flight_id,
        seatLockId=lock_id,
        passengers=[
            PassengerInfoData(fullName="Nguyen Van A", seatNumber="12A", passengerType="ADULT")
        ],
    )

    with patch(
        "src.backend.booking_seat.app.services.booking_service.get_redis_client",
        return_value=mock_redis,
    ):
        with pytest.raises(AppException) as exc_info:
            await service.create_booking(req=req, user_id=user_id)

    assert exc_info.value.status_code in (400, 409)


@pytest.mark.asyncio
async def test_booking_rejects_flight_response_without_status():
    service = BookingService(db=AsyncMock())
    service.flight_client = AsyncMock()
    service.flight_client.verify_flight = AsyncMock(
        return_value={"economyPrice": 1200000, "businessPrice": 3000000}
    )
    req = BookingCreateRequest(
        flightId=201,
        seatLockId=str(uuid.uuid4()),
        passengers=[
            PassengerInfoData(fullName="Nguyen Van A", seatNumber="12A", passengerType="ADULT")
        ],
    )
    redis = AsyncMock()
    user_id = "101"
    redis.get.return_value = json.dumps(
        {
            "userId": user_id,
            "flightId": req.flight_id,
            "seatNumbers": ["12A"],
        }
    )

    with patch(
        "src.backend.booking_seat.app.services.booking_service.get_redis_client",
        return_value=redis,
    ):
        with pytest.raises(AppException) as exc_info:
            await service.create_booking(req=req, user_id=user_id)

    assert exc_info.value.status_code == 502


# =====================================================================
# 4. Booking dùng giá authoritative từ Flight, không dùng giá client
# =====================================================================
@pytest.mark.asyncio
async def test_booking_uses_authoritative_price_from_flight():
    service = BookingService(db=AsyncMock())
    service.booking_repo = AsyncMock()
    service.seat_repo = AsyncMock()
    service.ticket_repo = AsyncMock()
    service.flight_client = AsyncMock()

    flight_id = "201"
    service.flight_client.verify_flight = AsyncMock(
        return_value={
            "flightId": flight_id,
            "status": "SCHEDULED",
            "economyPrice": 2500000.0,  # Authoritative catalog price
            "businessPrice": 5000000.0,
        }
    )
    service.flight_client.get_seats_source = AsyncMock(
        return_value={
            "flightId": flight_id,
            "cabinLayout": {
                "rows": [{"row": 12, "seats": [{"number": "12A", "cabinClass": "ECONOMY"}]}]
            },
        }
    )

    service.seat_repo.get_or_create_seat = AsyncMock(
        return_value=SeatModel(
            id=301,
            flight_id=int(flight_id),
            seat_number="12A",
            cabin_class="ECONOMY",
            status="LOCKED",
        )
    )
    service.seat_repo.get_by_flight_and_number = AsyncMock(return_value=None)
    service.ticket_repo.get_active_by_seat_id = AsyncMock(return_value=None)
    service.booking_repo.create_booking = AsyncMock(
        side_effect=lambda booking: setattr(booking, "id", 401) or booking
    )

    user_id = "101"
    lock_id = str(uuid.uuid4())
    mock_redis = AsyncMock()
    mock_redis.get = AsyncMock(
        return_value=json.dumps(
            {
                "userId": user_id,
                "flightId": flight_id,
                "seatNumbers": ["12A"],
            }
        )
    )

    req = BookingCreateRequest(
        flightId=flight_id,
        seatLockId=lock_id,
        passengers=[
            PassengerInfoData(fullName="Nguyen Van A", seatNumber="12A", passengerType="ADULT")
        ],
    )

    with patch(
        "src.backend.booking_seat.app.services.booking_service.get_redis_client",
        return_value=mock_redis,
    ):
        res = await service.create_booking(req=req, user_id=user_id)

    # Authoritative economy price is 2,500,000 VND
    assert res.total_amount == 2500000.0
    assert res.subtotal_amount == 2500000.0


# =====================================================================
# 5. Flight internal endpoint từ chối secret thiếu hoặc sai
# =====================================================================
@pytest.mark.asyncio
async def test_flight_internal_endpoints_reject_missing_or_invalid_secret():
    async with httpx.AsyncClient(
        transport=ASGITransport(app=flight_app), base_url="http://testserver"
    ) as client:
        # 1. Missing headers entirely -> 401/403
        resp_missing = await client.get("/internal/flights/1/verify")
        assert resp_missing.status_code in (401, 403)

        # 2. Invalid secret -> 403
        headers_invalid = {
            "X-Internal-Service": "booking-service",
            "X-Internal-Secret": "wrong-secret-value",
        }
        resp_invalid = await client.get(
            "/internal/flights/1/verify",
            headers=headers_invalid,
        )
        assert resp_invalid.status_code == 403


# =====================================================================
# 6. seats-source lấy đúng planes.cabin_layout
# =====================================================================
@pytest.mark.asyncio
async def test_flight_internal_seats_source_returns_plane_cabin_layout():
    from src.backend.flight_catalog.app.services.flight_service import FlightService

    expected_layout = {
        "sections": [
            {"cabinClass": "BUSINESS", "rows": [1, 2], "seatsPerRow": ["A", "C", "D", "G"]},
            {
                "cabinClass": "ECONOMY",
                "rows": [10, 11, 12],
                "seatsPerRow": ["A", "B", "C", "D", "E", "F"],
            },
        ]
    }
    flight_id = 201
    plane_id = 301

    mock_flight = FlightModel(
        id=flight_id,
        flight_number="VN123",
        plane_id=plane_id,
        status="SCHEDULED",
        departure_time=datetime.now(timezone.utc) + timedelta(days=2),
        base_price_economy=1500000,
        base_price_business=3500000,
        deleted_at=None,
    )
    mock_plane = PlaneModel(
        id=plane_id,
        registration_code="VN-A890",
        max_seats=180,
        cabin_layout=expected_layout,
        status="ACTIVE",
    )

    service = FlightService(db=AsyncMock())
    service.flight_repo.get_by_id = AsyncMock(return_value=mock_flight)
    service.plane_repo.get_by_id = AsyncMock(return_value=mock_plane)

    res = await service.get_seats_source_internal(str(flight_id))
    assert res.cabin_layout == expected_layout
    assert res.total_seats == 180


# =====================================================================
# 7. VNPay signature đúng/sai bằng vector cố định
# =====================================================================
def test_vnpay_signature_fixed_vector():
    gateway = VNPayGateway()
    gateway.secret_key = "DEMOSECRETKEYVNPAY1234567890"

    # Known fixed test vector
    params = {
        "vnp_Amount": "10000000",
        "vnp_Command": "pay",
        "vnp_CreateDate": "20261105120000",
        "vnp_CurrCode": "VND",
        "vnp_IpAddr": "127.0.0.1",
        "vnp_Locale": "vn",
        "vnp_OrderInfo": "Test Order",
        "vnp_OrderType": "other",
        "vnp_ReturnUrl": "http://localhost:3000/callback",
        "vnp_TmnCode": "TESTTMN",
        "vnp_TxnRef": "payment-1234",
        "vnp_Version": "2.1.0",
    }

    # Compute expected signature manually
    import urllib.parse

    sorted_items = sorted(params.items())
    query = urllib.parse.urlencode(sorted_items)
    expected_sig = hmac.new(
        "DEMOSECRETKEYVNPAY1234567890".encode("utf-8"),
        query.encode("utf-8"),
        hashlib.sha512,
    ).hexdigest()

    params_with_valid_hash = {**params, "vnp_SecureHash": expected_sig}
    params_with_invalid_hash = {**params, "vnp_SecureHash": "invalidhashdeadbeef"}

    assert gateway.verify_response(params_with_valid_hash) is True
    assert gateway.verify_response(params_with_invalid_hash) is False


# =====================================================================
# 8. MoMo signature đúng/sai bằng vector cố định
# =====================================================================
def test_momo_signature_fixed_vector():
    gateway = MoMoGateway()
    gateway.access_key = "MOMOACCESSKEY"
    gateway.secret_key = "MOMOSECRETKEY"

    params = {
        "accessKey": "MOMOACCESSKEY",
        "amount": "1500000",
        "extraData": "",
        "message": "Successful.",
        "orderId": "order-1234",
        "orderInfo": "Flight Ticket",
        "orderType": "momo_wallet",
        "partnerCode": "MOMOPARTNER",
        "payType": "qr",
        "requestId": "req-1234",
        "responseTime": "1672531199000",
        "resultCode": "0",
        "transId": "23456789",
    }

    raw_sig = (
        f"accessKey={params['accessKey']}&amount={params['amount']}"
        f"&extraData={params['extraData']}&message={params['message']}"
        f"&orderId={params['orderId']}&orderInfo={params['orderInfo']}"
        f"&orderType={params['orderType']}&partnerCode={params['partnerCode']}"
        f"&payType={params['payType']}&requestId={params['requestId']}"
        f"&responseTime={params['responseTime']}&resultCode={params['resultCode']}"
        f"&transId={params['transId']}"
    )
    expected_sig = hmac.new(
        "MOMOSECRETKEY".encode("utf-8"),
        raw_sig.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    params_valid = {**params, "signature": expected_sig}
    params_invalid = {**params, "signature": "badsignature1234"}

    assert gateway.verify_response(params_valid) is True
    assert gateway.verify_response(params_invalid) is False


# =====================================================================
# 9. Callback sai signature trả 401
# =====================================================================
@pytest.mark.asyncio
async def test_callback_invalid_signature_returns_401():
    async with httpx.AsyncClient(
        transport=ASGITransport(app=payment_app), base_url="http://testserver"
    ) as client:
        # Invalid VNPay signature
        bad_vnpay_payload = {
            "vnp_TxnRef": "401",
            "vnp_Amount": "150000000",
            "vnp_ResponseCode": "00",
            "vnp_SecureHash": "invalidhash512",
        }
        res = await client.post(
            "/api/v1/payments/providers/vnpay/callback",
            json=bad_vnpay_payload,
        )
        assert res.status_code == 401


@pytest.mark.asyncio
async def test_form_encoded_callback_reaches_signature_validation():
    async with httpx.AsyncClient(
        transport=ASGITransport(app=payment_app), base_url="http://testserver"
    ) as client:
        response = await client.post(
            "/api/v1/payments/providers/vnpay/callback",
            data={
                "vnp_TxnRef": "401",
                "vnp_Amount": "150000000",
                "vnp_ResponseCode": "00",
                "vnp_SecureHash": "invalidhash512",
            },
        )

    assert response.status_code == 401


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ["bank_transfer", "mock"])
async def test_unsigned_local_provider_callback_is_rejected_before_database_lookup(provider):
    service = PaymentService(db=AsyncMock())
    service.payment_repo.get_by_id_for_update = AsyncMock()

    with pytest.raises(AppException) as exc_info:
        await service.process_provider_callback(
            provider,
            {
                "paymentId": "401",
                "amount": "1500000.00",
                "status": "SUCCESS",
                "transactionReference": "LOCAL-TXN-1",
            },
        )

    assert exc_info.value.status_code == 401
    service.payment_repo.get_by_id_for_update.assert_not_awaited()


@pytest.mark.asyncio
async def test_momo_checkout_creation_posts_fixed_server_ipn_url():
    captured = {}

    def handler(request: httpx.Request):
        captured["method"] = request.method
        captured["payload"] = json.loads(request.content)
        return httpx.Response(200, json={"resultCode": 0, "payUrl": "https://momo.test/pay/123"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
        gateway = MoMoGateway(http_client=http_client)
        payment_url = await gateway.create_payment_url(
            payment_id="1",
            amount=1500000,
            redirect_url="https://client.example/payment-result",
            ipn_url="https://api.example/api/v1/payments/momo-ipn",
        )

    assert payment_url == "https://momo.test/pay/123"
    assert captured["method"] == "POST"
    assert captured["payload"]["redirectUrl"] == "https://client.example/payment-result"
    assert captured["payload"]["ipnUrl"] == "https://api.example/api/v1/payments/momo-ipn"


# =====================================================================
# 10. Callback amount mismatch không hoàn tất payment
# =====================================================================
@pytest.mark.asyncio
async def test_callback_amount_mismatch_does_not_complete_payment():
    p_id = 401
    payment = PaymentModel(
        id=p_id,
        booking_id=501,
        idempotency_key="key-test-1",
        amount=1500000,  # 1,500,000 VND
        method="VNPAY",
        status="PROCESSING",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )

    service = PaymentService(db=AsyncMock())
    service.payment_repo.get_by_id = AsyncMock(return_value=payment)
    service.payment_repo.get_by_id_for_update = AsyncMock(return_value=payment)
    service.vnpay_gateway.verify_response = MagicMock(return_value=True)

    # Callback sends 1,000,000 VND (100,000,000 in VNPay cents) instead of 1,500,000 VND
    callback_params = {
        "vnp_TxnRef": str(p_id),
        "vnp_Amount": "100000000",  # Mismatch!
        "vnp_ResponseCode": "00",
        "vnp_TransactionNo": "TXN_MISMATCH_999",
        "vnp_SecureHash": "validhash",
    }

    with pytest.raises(AppException) as exc_info:
        await service.process_provider_callback("vnpay", callback_params)

    assert exc_info.value.status_code in (400, 422)
    assert payment.status != "COMPLETED"


# =====================================================================
# 11. Hai callback cùng provider transaction ID chỉ cập nhật một lần (idempotent)
# =====================================================================
@pytest.mark.asyncio
async def test_callback_duplicate_transaction_is_idempotent():
    p_id = 401
    payment = PaymentModel(
        id=p_id,
        booking_id=501,
        idempotency_key="key-test-2",
        amount=1500000,
        method="VNPAY",
        status="PROCESSING",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )

    service = PaymentService(db=AsyncMock())
    service.payment_repo.get_by_id = AsyncMock(return_value=payment)
    service.payment_repo.get_by_id_for_update = AsyncMock(return_value=payment)
    service.payment_repo.update_payment = AsyncMock(return_value=payment)
    service.payment_repo.record_transaction = AsyncMock()
    service.vnpay_gateway.verify_response = MagicMock(return_value=True)

    callback_params = {
        "vnp_TxnRef": str(p_id),
        "vnp_Amount": "150000000",
        "vnp_ResponseCode": "00",
        "vnp_TransactionNo": "TXN_IDEMPOTENT_111",
        "vnp_SecureHash": "validhash",
    }

    # 1. First callback -> Transitions to COMPLETED, duplicate=False
    res1 = await service.process_provider_callback("vnpay", callback_params)
    assert res1["accepted"] is True
    assert res1["duplicate"] is False
    assert payment.status == "COMPLETED"
    assert payment.provider_transaction_id == "TXN_IDEMPOTENT_111"

    # 2. Second callback with identical transaction ID -> idempotent, duplicate=True
    res2 = await service.process_provider_callback("vnpay", callback_params)
    assert res2["accepted"] is True
    assert res2["duplicate"] is True


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("stored_method", "callback_provider", "stored_transaction", "callback_transaction"),
    [
        ("MOMO", "vnpay", "TXN-1", "TXN-1"),
        ("VNPAY", "vnpay", "TXN-1", "TXN-2"),
    ],
)
async def test_completed_callback_rejects_provider_or_transaction_mismatch(
    stored_method, callback_provider, stored_transaction, callback_transaction
):
    payment = PaymentModel(
        id=401,
        booking_id=501,
        idempotency_key=str(uuid.uuid4()),
        amount=1500000,
        method=stored_method,
        status="COMPLETED",
        provider_transaction_id=stored_transaction,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )
    service = PaymentService(db=AsyncMock())
    service.payment_repo.get_by_id = AsyncMock(return_value=payment)
    service.payment_repo.get_by_id_for_update = AsyncMock(return_value=payment)
    service.vnpay_gateway.verify_response = MagicMock(return_value=True)
    params = {
        "vnp_TxnRef": str(payment.id),
        "vnp_Amount": "150000000",
        "vnp_ResponseCode": "00",
        "vnp_TransactionNo": callback_transaction,
        "vnp_SecureHash": "valid",
    }

    with pytest.raises(AppException) as exc_info:
        await service.process_provider_callback(callback_provider, params)

    assert exc_info.value.status_code == 422


@pytest.mark.asyncio
async def test_callback_provider_transaction_conflict_returns_409():
    payment = PaymentModel(
        id=401,
        booking_id=501,
        idempotency_key=str(uuid.uuid4()),
        amount=1500000,
        method="VNPAY",
        status="PROCESSING",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )
    service = PaymentService(db=AsyncMock())
    service.payment_repo.get_by_id_for_update = AsyncMock(return_value=payment)
    service.payment_repo.update_payment = AsyncMock(return_value=payment)
    service.payment_repo.record_transaction = AsyncMock(
        side_effect=IntegrityError("duplicate provider transaction", {}, Exception())
    )
    service.vnpay_gateway.verify_response = MagicMock(return_value=True)

    with pytest.raises(AppException) as exc_info:
        await service.process_provider_callback(
            "vnpay",
            {
                "vnp_TxnRef": str(payment.id),
                "vnp_Amount": "150000000",
                "vnp_ResponseCode": "00",
                "vnp_TransactionNo": "ALREADY-USED",
                "vnp_SecureHash": "valid",
            },
        )

    assert exc_info.value.status_code == 409


# =====================================================================
# 12. Mock provider success and failure simulation
# =====================================================================
@pytest.mark.asyncio
async def test_mock_provider_success_and_failure():
    p_id = 401
    payment = PaymentModel(
        id=p_id,
        booking_id=501,
        idempotency_key="key-test-mock",
        amount=1000000,
        method="BANK_TRANSFER",
        status="PROCESSING",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )

    service = PaymentService(db=AsyncMock())
    service.payment_repo.get_by_id = AsyncMock(return_value=payment)
    service.payment_repo.get_by_id_for_update = AsyncMock(return_value=payment)
    service.payment_repo.update_payment = AsyncMock(return_value=payment)
    service.payment_repo.record_transaction = AsyncMock()

    # Success scenario
    mock_success = {
        "paymentId": str(p_id),
        "amount": 1000000,
        "status": "SUCCESS",
        "transactionId": "MOCK_TXN_OK",
        "_providerSignature": payment_settings.MOCK_PROVIDER_SIGNATURE,
    }
    res_ok = await service.process_provider_callback("mock", mock_success)
    assert res_ok["accepted"] is True
    assert payment.status == "COMPLETED"

    # Reset payment to PROCESSING
    payment.status = "PROCESSING"
    payment.provider_transaction_id = None

    # Failure scenario
    mock_fail = {
        "paymentId": str(p_id),
        "amount": 1000000,
        "status": "FAILED",
        "transactionId": "MOCK_TXN_FAIL",
        "_providerSignature": payment_settings.MOCK_PROVIDER_SIGNATURE,
    }
    res_fail = await service.process_provider_callback("mock", mock_fail)
    assert res_fail["accepted"] is True
    assert payment.status == "FAILED"


# =====================================================================
# 13. Mailpit nhận email HTML e-ticket có PNR và QR
# =====================================================================
@pytest.mark.asyncio
async def test_email_service_sends_html_eticket_with_pnr_and_qr():
    from src.backend.identity_notification.app.services.email_service import EmailService

    email_service = EmailService()
    mock_smtp = MagicMock()
    sent_messages = []

    mock_smtp.__enter__.return_value = mock_smtp
    mock_smtp.send_message = MagicMock(side_effect=lambda msg: sent_messages.append(msg))

    with patch("smtplib.SMTP", return_value=mock_smtp):
        success = await email_service.send_eticket_email(
            to_email="passenger@example.com",
            passenger_name="Nguyen Van A",
            pnr="ABCDEF",
            flight_number="VN123",
            origin="SGN",
            destination="HAN",
            departure_time="2026-11-10T08:00:00Z",
            seat_number="12A",
        )

    assert success is True
    assert len(sent_messages) == 1
    email_body = (
        sent_messages[0].get_payload(decode=True) or sent_messages[0].get_payload()[0].get_payload()
    )
    email_str = str(email_body)
    assert "ABCDEF" in email_str
    assert "VN123" in email_str
    assert "12A" in email_str
    match = re.search(r"data:image/png;base64,([A-Za-z0-9+/=]+)", email_str)
    assert match, "E-ticket must embed a standard PNG QR code"
    qr_image = Image.open(io.BytesIO(base64.b64decode(match.group(1))))
    decoded = zxingcpp.read_barcode(qr_image)
    assert decoded is not None
    assert decoded.text == "AERO|PNR:ABCDEF|FLIGHT:VN123|SEAT:12A|NAME:Nguyen Van A"


@pytest.mark.asyncio
async def test_smtp_delivery_does_not_block_event_loop():
    from src.backend.identity_notification.app.services.email_service import EmailService

    service = EmailService()
    smtp = MagicMock()
    smtp.__enter__.return_value = smtp
    smtp.send_message.side_effect = lambda _message: time.sleep(0.15)

    with patch("smtplib.SMTP", return_value=smtp):
        send_task = asyncio.create_task(
            service.send_eticket_email(
                to_email="passenger@example.com",
                passenger_name="Nguyen Van A",
                pnr="ASYNC1",
                flight_number="VN123",
                origin="SGN",
                destination="HAN",
                departure_time="2026-11-10T08:00:00Z",
                seat_number="12A",
            )
        )
        started = time.perf_counter()
        await asyncio.sleep(0.02)
        elapsed = time.perf_counter() - started
        await send_task

    assert elapsed < 0.08


@pytest.mark.asyncio
async def test_internal_notification_queues_delivery_without_awaiting_smtp():
    from fastapi import BackgroundTasks

    from src.backend.identity_notification.app.api.internal import (
        TicketNotificationRequest,
        send_ticket_notification_internal,
    )

    delivery = AsyncMock(return_value=True)
    background_tasks = BackgroundTasks()
    request = TicketNotificationRequest(
        toEmail="passenger@example.com",
        passengerName="Nguyen Van A",
        pnr="QUEUE1",
        flightNumber="VN123",
        origin="SGN",
        destination="HAN",
        departureTime="2026-11-10T08:00:00Z",
        seatNumber="12A",
        eventId=uuid.uuid4(),
        userId=101,
    )

    with patch(
        "src.backend.identity_notification.app.api.internal.EmailService.send_eticket_email",
        new=delivery,
    ):
        response = await send_ticket_notification_internal(request, background_tasks)

    delivery.assert_not_awaited()
    assert response.data.accepted is True
    assert response.data.event_id == str(request.event_id)
    assert len(background_tasks.tasks) == 1


# =====================================================================
# 14. SMTP unavailable không làm process crash và ghi trạng thái thất bại đúng
# =====================================================================
@pytest.mark.asyncio
async def test_smtp_unavailable_does_not_crash_and_records_failed_status():
    from src.backend.identity_notification.app.services.email_service import EmailService

    email_service = EmailService()
    mock_mongo = AsyncMock()
    mock_mongo.notification_logs = AsyncMock()
    mock_mongo.notification_logs.insert_one = AsyncMock()
    mock_mongo.notification_logs.update_one = AsyncMock()

    # Simulate SMTP connection failure
    with patch("smtplib.SMTP", side_effect=OSError("Connection refused to 127.0.0.1:1025")):
        success = await email_service.send_eticket_email(
            to_email="passenger@example.com",
            passenger_name="Nguyen Van A",
            pnr="FAILED_PNR",
            flight_number="VN123",
            origin="SGN",
            destination="HAN",
            departure_time="2026-11-10T08:00:00Z",
            seat_number="12A",
            event_id="event-fail-1",
            mongo_db=mock_mongo,
        )

    assert success is False
    # The atomic claim is updated to FAILED after SMTP rejects delivery.
    mock_mongo.notification_logs.insert_one.assert_called_once()
    update = mock_mongo.notification_logs.update_one.call_args[0][1]
    assert update["$set"]["status"] == "FAILED"


@pytest.mark.asyncio
async def test_notification_log_update_failure_does_not_raise_after_email_sent():
    from src.backend.identity_notification.app.services.email_service import EmailService

    mongo = AsyncMock()
    mongo.notification_logs.insert_one = AsyncMock()
    mongo.notification_logs.update_one = AsyncMock(side_effect=OSError("Mongo unavailable"))
    smtp = MagicMock()
    smtp.__enter__.return_value = smtp

    with patch("smtplib.SMTP", return_value=smtp):
        result = await EmailService().send_eticket_email(
            to_email="passenger@example.com",
            passenger_name="Nguyen Van A",
            pnr="LOGFAIL",
            flight_number="VN123",
            origin="SGN",
            destination="HAN",
            departure_time="2026-11-10T08:00:00Z",
            seat_number="12A",
            event_id=str(uuid.uuid4()),
            user_id=str(uuid.uuid4()),
            mongo_db=mongo,
        )

    assert result is False


# =====================================================================
# 15. Notification gửi trùng được xử lý idempotent (không gửi 2 email)
# =====================================================================
@pytest.mark.asyncio
async def test_notification_duplicate_event_is_idempotent():
    from src.backend.identity_notification.app.services.email_service import EmailService

    email_service = EmailService()
    mock_mongo = AsyncMock()
    mock_mongo.notification_logs.insert_one = AsyncMock(
        side_effect=DuplicateKeyError("event_id/channel already claimed")
    )

    with patch("smtplib.SMTP") as mock_smtp:
        res = await email_service.send_eticket_email(
            to_email="passenger@example.com",
            passenger_name="Nguyen Van A",
            pnr="DUP123",
            flight_number="VN123",
            origin="SGN",
            destination="HAN",
            departure_time="2026-11-10T08:00:00Z",
            seat_number="12A",
            event_id="event-duplicate-123",
            mongo_db=mock_mongo,
        )

    # Email SMTP should not be triggered again!
    mock_smtp.assert_not_called()
    assert res is True


# =====================================================================
# 16. Hai request apply cùng voucher: chỉ 1 request thành công khi max_usage=1
# =====================================================================
@pytest.mark.asyncio
async def test_concurrent_voucher_apply_atomicity():
    v_id = 601
    voucher = VoucherModel(
        id=v_id,
        code="LIMITED1",
        discount_type="FIXED",
        discount_value=100000,
        min_spend=500000,
        status="ACTIVE",
        expires_at=datetime.now(timezone.utc) + timedelta(days=5),
        max_usage=1,
        usage_count=0,
    )

    service = VoucherService(db=AsyncMock())
    service.repo.get_by_code_for_update = AsyncMock(return_value=voucher)
    service.repo.update_voucher = AsyncMock(return_value=voucher)

    # 1. First apply succeeds
    req1 = InternalApplyVoucherRequest(voucherCode="LIMITED1", bookingId=701, amount=600000)
    res1 = await service.apply_voucher(req1)
    assert res1.code == "LIMITED1"
    assert voucher.usage_count == 1
    assert voucher.status == "USED"

    # 2. Second apply must fail with 409 CONFLICT because limit is reached
    req2 = InternalApplyVoucherRequest(voucherCode="LIMITED1", bookingId=702, amount=600000)
    with pytest.raises(AppException) as exc_info:
        await service.apply_voucher(req2)

    assert exc_info.value.status_code == 409
    assert exc_info.value.code == ErrorCode.CONFLICT.value


# =====================================================================
# 17. Restore sai ownership không thay đổi voucher
# =====================================================================
@pytest.mark.asyncio
async def test_voucher_restore_wrong_ownership_rejected():
    v_id = 601
    booking_owner_id = 701
    wrong_booking_id = 702

    voucher = VoucherModel(
        id=v_id,
        code="OWNER50",
        discount_type="FIXED",
        discount_value=50000,
        status="USED",
        expires_at=datetime.now(timezone.utc) + timedelta(days=5),
        max_usage=1,
        usage_count=1,
        used_by_booking_id=booking_owner_id,
    )

    service = VoucherService(db=AsyncMock())
    service.repo.get_by_id_for_update = AsyncMock(return_value=voucher)

    # Attempt to restore using WRONG booking ID
    with pytest.raises(AppException) as exc_info:
        await service.restore_voucher(
            voucher_id=str(v_id),
            booking_id_str=str(wrong_booking_id),
            reason="Wrong caller trying to steal compensation",
        )

    assert exc_info.value.status_code in (400, 403)
    # Voucher usage & status MUST NOT change
    assert voucher.status == "USED"
    assert voucher.usage_count == 1
    assert voucher.used_by_booking_id == booking_owner_id


@pytest.mark.asyncio
async def test_internal_voucher_restore_passes_required_booking_owner(monkeypatch):
    voucher_id = 601
    booking_id = 701
    restored = VoucherModel(
        id=voucher_id,
        code="RESTORE1",
        discount_type="FIXED",
        discount_value=50000,
        status="AVAILABLE",
        expires_at=datetime.now(timezone.utc) + timedelta(days=5),
    )
    restore = AsyncMock(return_value=restored)
    monkeypatch.setattr(VoucherService, "restore_voucher", restore)

    async with httpx.AsyncClient(
        transport=ASGITransport(app=loyalty_app), base_url="http://testserver"
    ) as client:
        response = await client.post(
            "/internal/vouchers/restore",
            headers={
                "X-Internal-Service": "booking-service",
                "X-Internal-Secret": loyalty_settings.INTERNAL_SERVICE_SECRET,
            },
            json={
                "voucherId": str(voucher_id),
                "bookingId": str(booking_id),
                "sagaId": str(uuid.uuid4()),
                "reason": "Payment failed",
            },
        )

    assert response.status_code == 200
    assert restore.await_args.kwargs["booking_id_str"] == booking_id


@pytest.mark.asyncio
async def test_internal_voucher_restore_rejects_missing_booking_owner(monkeypatch):
    restore = AsyncMock()
    monkeypatch.setattr(VoucherService, "restore_voucher", restore)

    async with httpx.AsyncClient(
        transport=ASGITransport(app=loyalty_app), base_url="http://testserver"
    ) as client:
        response = await client.post(
            "/internal/vouchers/restore",
            headers={
                "X-Internal-Service": "booking-service",
                "X-Internal-Secret": loyalty_settings.INTERNAL_SERVICE_SECRET,
            },
            json={
                "voucherId": str(uuid.uuid4()),
                "sagaId": str(uuid.uuid4()),
                "reason": "Payment failed",
            },
        )

    assert response.status_code == 422
    restore.assert_not_awaited()
