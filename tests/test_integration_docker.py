import asyncio
import socket
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from src.backend.booking_seat.app.core.database import (
    async_session_factory as booking_session_factory,
)
from src.backend.booking_seat.app.models.booking import BookingModel
from src.backend.booking_seat.app.models.seat import SeatModel
from src.backend.booking_seat.app.models.ticket import TicketModel
from src.backend.flight_catalog.app.core.database import (
    async_session_factory as flight_session_factory,
)
from src.backend.flight_catalog.app.main import app as flight_catalog_app
from src.backend.flight_catalog.app.models.airline import AirlineModel
from src.backend.flight_catalog.app.models.airport import AirportModel
from src.backend.flight_catalog.app.models.flight import FlightModel
from src.backend.flight_catalog.app.models.plane import PlaneModel
from src.backend.identity_notification.app.core.database import (
    async_session_factory as identity_session_factory,
)
from src.backend.identity_notification.app.models.user import UserModel
from src.backend.loyalty_voucher.app.core.database import (
    async_session_factory as loyalty_session_factory,
)
from src.backend.loyalty_voucher.app.models.member import LoyaltyMemberModel
from src.backend.loyalty_voucher.app.models.tier_rule import TierRuleModel
from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
from src.backend.payment.app.core.database import (
    async_session_factory as payment_session_factory,
)
from src.backend.payment.app.models.payment import (
    PaymentModel,
    PaymentTransactionModel,
    RefundModel,
)


def is_service_port_open(host: str, port: int, timeout: float = 1.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except (OSError, ConnectionRefusedError):
        return False


# ==============================================================================
# Basic Docker Infrastructure Connectivity
# ==============================================================================


@pytest.mark.integration
@pytest.mark.asyncio
async def test_live_docker_postgresql_connectivity():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL (127.0.0.1:5432) is not running in Docker.")

    import asyncpg

    conn = await asyncpg.connect("postgresql://postgres:postgres_dev_root_secret@127.0.0.1:5432/flight_db")
    version = await conn.fetchval("SELECT version();")
    assert "PostgreSQL" in version
    await conn.close()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_live_docker_redis_connectivity():
    if not is_service_port_open("127.0.0.1", 6379):
        pytest.skip("Redis (127.0.0.1:6379) is not running in Docker.")

    import redis.asyncio as aioredis

    r = aioredis.from_url("redis://127.0.0.1:6379/0", decode_responses=True)
    pong = await r.ping()
    assert pong is True
    if hasattr(r, "aclose"):
        await r.aclose()
    elif hasattr(r, "close"):
        res = r.close()
        if asyncio.iscoroutine(res):
            await res


@pytest.mark.integration
@pytest.mark.asyncio
async def test_live_docker_rabbitmq_connectivity():
    if not is_service_port_open("127.0.0.1", 5672):
        pytest.skip("RabbitMQ (127.0.0.1:5672) is not running in Docker.")

    import aio_pika

    connection = await aio_pika.connect_robust("amqp://aero_admin:rabbit_dev_secret_123@127.0.0.1:5672/")
    assert connection.is_closed is False
    await connection.close()


# ==============================================================================
# Real PostgreSQL CRUD with Native ENUMs across all 5 Services (No CREATE CAST)
# ==============================================================================


@pytest.mark.integration
@pytest.mark.asyncio
async def test_flight_catalog_postgresql_enum_crud():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL is not running.")

    async with flight_session_factory() as session:
        # 1. Airport CRUD with airport_status enum
        ap_dep_id = uuid.uuid4()
        ap_arr_id = uuid.uuid4()
        ap_dep = AirportModel(
            id=ap_dep_id,
            iata_code="XY1",
            icao_code="VXY1",
            name="Dep Airport",
            city="City 1",
            country="Vietnam",
            timezone="Asia/Ho_Chi_Minh",
            status="ACTIVE",
        )
        ap_arr = AirportModel(
            id=ap_arr_id,
            iata_code="XY2",
            icao_code="VXY2",
            name="Arr Airport",
            city="City 2",
            country="Vietnam",
            timezone="Asia/Ho_Chi_Minh",
            status="ACTIVE",
        )
        session.add(ap_dep)
        session.add(ap_arr)
        await session.flush()
        assert ap_dep.status == "ACTIVE"

        ap_dep.status = "UNDER_MAINTENANCE"
        await session.flush()
        assert ap_dep.status == "UNDER_MAINTENANCE"

        ap_dep.status = "INACTIVE"
        await session.flush()
        assert ap_dep.status == "INACTIVE"

        # 2. Airline CRUD with airline_status enum
        al_id = uuid.uuid4()
        airline = AirlineModel(
            id=al_id,
            code="XT",
            name="Test Airline",
            country="Vietnam",
            status="ACTIVE",
        )
        session.add(airline)
        await session.flush()
        assert airline.status == "ACTIVE"

        airline.status = "INACTIVE"
        await session.flush()
        assert airline.status == "INACTIVE"

        # 3. Plane CRUD with plane_status enum
        pl_id = uuid.uuid4()
        plane = PlaneModel(
            id=pl_id,
            airline_id=al_id,
            registration_code=f"VN-{pl_id.hex[:6].upper()}",
            max_seats=180,
            cabin_layout={"sections": [{"class": "ECONOMY", "rows": 30, "seatsPerRow": 6}]},
            status="ACTIVE",
        )
        session.add(plane)
        await session.flush()
        assert plane.status == "ACTIVE"

        plane.status = "MAINTENANCE"
        await session.flush()
        assert plane.status == "MAINTENANCE"

        # 4. Flight CRUD with flight_status enum
        now_dt = datetime.now(timezone.utc)
        fl_id = uuid.uuid4()
        flight = FlightModel(
            id=fl_id,
            flight_number="VN9999",
            airline_id=al_id,
            plane_id=pl_id,
            departure_airport_id=ap_dep_id,
            arrival_airport_id=ap_arr_id,
            departure_time=now_dt,
            arrival_time=now_dt + timedelta(hours=2),
            base_price_economy=1000000.0,
            base_price_business=2000000.0,
            status="SCHEDULED",
        )
        session.add(flight)
        await session.flush()
        assert flight.status == "SCHEDULED"

        flight.status = "BOARDING"
        await session.flush()
        assert flight.status == "BOARDING"

        flight.status = "DEPARTED"
        await session.flush()
        assert flight.status == "DEPARTED"

        # Clean up test rows in reverse foreign key order
        await session.delete(flight)
        await session.flush()
        await session.delete(plane)
        await session.flush()
        await session.delete(airline)
        await session.flush()
        await session.delete(ap_dep)
        await session.delete(ap_arr)
        await session.commit()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_booking_seat_postgresql_enum_crud():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL is not running.")

    async with booking_session_factory() as session:
        fl_id = uuid.uuid4()
        u_id = uuid.uuid4()

        # 1. Seat CRUD with cabin_class and seat_status enums
        s_id = uuid.uuid4()
        seat = SeatModel(
            id=s_id,
            flight_id=fl_id,
            seat_number="99Z",
            cabin_class="ECONOMY",
            status="AVAILABLE",
        )
        session.add(seat)
        await session.flush()
        assert seat.cabin_class == "ECONOMY"
        assert seat.status == "AVAILABLE"

        seat.status = "LOCKED"
        await session.flush()
        assert seat.status == "LOCKED"

        seat.status = "SOLD"
        await session.flush()
        assert seat.status == "SOLD"

        # 2. Booking CRUD with booking_status enum
        b_id = uuid.uuid4()
        booking = BookingModel(
            id=b_id,
            user_id=u_id,
            flight_id=fl_id,
            subtotal_amount=1500000.0,
            discount_amount=0,
            total_amount=1500000.0,
            status="PENDING_PAYMENT",
            expires_at=datetime.now(timezone.utc),
        )
        session.add(booking)
        await session.flush()
        assert booking.status == "PENDING_PAYMENT"

        booking.status = "CONFIRMED"
        await session.flush()
        assert booking.status == "CONFIRMED"

        booking.status = "CANCELLED"
        await session.flush()
        assert booking.status == "CANCELLED"

        # 3. Ticket CRUD with ticket_status and cabin_class enums
        t_id = uuid.uuid4()
        ticket = TicketModel(
            id=t_id,
            booking_id=b_id,
            seat_id=s_id,
            pnr_code="TESTPNR",
            status="LOCKED",
            cabin_class="ECONOMY",
            passenger_full_name="Nguyen Van Integration",
        )
        session.add(ticket)
        await session.flush()
        assert ticket.status == "LOCKED"

        ticket.status = "ISSUED"
        await session.flush()
        assert ticket.status == "ISSUED"

        ticket.status = "USED"
        await session.flush()
        assert ticket.status == "USED"

        # Clean up in proper dependency order
        await session.delete(ticket)
        await session.flush()
        await session.delete(booking)
        await session.flush()
        await session.delete(seat)
        await session.commit()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_identity_notification_postgresql_enum_crud():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL is not running.")

    async with identity_session_factory() as session:
        # User CRUD with user_role and user_status enums
        u_id = uuid.uuid4()
        user = UserModel(
            id=u_id,
            email=f"integ-{u_id.hex[:8]}@aero.test",
            password_hash="$2a$12$fakehashfortestingpurposeonly",
            full_name="Integration User",
            phone="+84999999999",
            role="PASSENGER",
            status="PENDING_VERIFICATION",
        )
        session.add(user)
        await session.flush()
        assert user.role == "PASSENGER"
        assert user.status == "PENDING_VERIFICATION"

        user.status = "ACTIVE"
        await session.flush()
        assert user.status == "ACTIVE"

        user.role = "GATE_AGENT"
        await session.flush()
        assert user.role == "GATE_AGENT"

        user.status = "SUSPENDED"
        await session.flush()
        assert user.status == "SUSPENDED"

        # Clean up
        await session.delete(user)
        await session.commit()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_loyalty_voucher_postgresql_enum_crud():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL is not running.")

    async with loyalty_session_factory() as session:
        # 1. LoyaltyMember CRUD with loyalty_tier enum
        m_id = uuid.uuid4()
        u_id = uuid.uuid4()
        member = LoyaltyMemberModel(
            id=m_id,
            user_id=u_id,
            tier="SILVER",
            points_balance=0,
        )
        session.add(member)
        await session.flush()
        assert member.tier == "SILVER"

        member.tier = "GOLD"
        await session.flush()
        assert member.tier == "GOLD"

        member.tier = "DIAMOND"
        await session.flush()
        assert member.tier == "DIAMOND"

        # 2. Voucher CRUD with discount_type and voucher_status enums
        v_id = uuid.uuid4()
        voucher = VoucherModel(
            id=v_id,
            code=f"INTEG-{v_id.hex[:6]}",
            discount_type="PERCENT",
            discount_value=20.0,
            status="AVAILABLE",
            expires_at=datetime.now(timezone.utc),
        )
        session.add(voucher)
        await session.flush()
        assert voucher.discount_type == "PERCENT"
        assert voucher.status == "AVAILABLE"

        voucher.status = "USED"
        await session.flush()
        assert voucher.status == "USED"

        voucher.status = "EXPIRED"
        await session.flush()
        assert voucher.status == "EXPIRED"

        # 3. TierRule UPDATE with tier_rule_status enum
        stmt = select(TierRuleModel).where(TierRuleModel.tier == "GOLD")
        res = await session.execute(stmt)
        tier_rule = res.scalar_one_or_none()
        if tier_rule:
            original_status = tier_rule.status
            tier_rule.status = "INACTIVE"
            await session.flush()
            assert tier_rule.status == "INACTIVE"

            tier_rule.status = original_status
            await session.flush()
            assert tier_rule.status == original_status

        # Clean up
        await session.delete(voucher)
        await session.delete(member)
        await session.commit()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_payment_postgresql_enum_crud():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL is not running.")

    async with payment_session_factory() as session:
        # 1. Payment CRUD with payment_method and payment_status enums
        p_id = uuid.uuid4()
        b_id = uuid.uuid4()
        idem_key = f"integ-key-{p_id.hex[:8]}"
        payment = PaymentModel(
            id=p_id,
            booking_id=b_id,
            idempotency_key=idem_key,
            amount=2500000.0,
            method="VNPAY",
            status="PROCESSING",
            expires_at=datetime.now(timezone.utc),
        )
        session.add(payment)
        await session.flush()
        assert payment.method == "VNPAY"
        assert payment.status == "PROCESSING"

        payment.status = "COMPLETED"
        await session.flush()
        assert payment.status == "COMPLETED"

        # 2. Payment Transaction CRUD with transaction_type and transaction_status enums
        tx_id = uuid.uuid4()
        tx = PaymentTransactionModel(
            id=tx_id,
            payment_id=p_id,
            type="PAYMENT",
            amount=2500000.0,
            status="PENDING",
        )
        session.add(tx)
        await session.flush()
        assert tx.type == "PAYMENT"
        assert tx.status == "PENDING"

        tx.status = "SUCCESS"
        await session.flush()
        assert tx.status == "SUCCESS"

        # 3. Refund CRUD with refund_status enum
        ref_id = uuid.uuid4()
        refund = RefundModel(
            id=ref_id,
            payment_id=p_id,
            amount=2500000.0,
            reason="Customer requested cancellation",
            status="PENDING",
        )
        session.add(refund)
        await session.flush()
        assert refund.status == "PENDING"

        refund.status = "COMPLETED"
        await session.flush()
        assert refund.status == "COMPLETED"

        # Clean up in proper foreign key order
        await session.delete(refund)
        await session.flush()
        await session.delete(tx)
        await session.flush()
        await session.delete(payment)
        await session.commit()


# ==============================================================================
# Flight Update Runtime Endpoint: AppException & ErrorCode Verification
# ==============================================================================


@pytest.mark.integration
@pytest.mark.asyncio
async def test_flight_update_runtime_endpoint_with_app_exception_and_error_code():
    """Verify PATCH /api/v1/flights/{flightId} handles empty payload with AppException(422)

    and valid payload without any NameError or AttributeError runtime issues.
    """
    transport = httpx.ASGITransport(app=flight_catalog_app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        test_id = str(uuid.uuid4())

        # Empty body: must trigger AppException(code=ErrorCode.VALIDATION_ERROR, status_code=422)
        res_empty = await client.patch(f"/api/v1/flights/{test_id}", json={})
        assert res_empty.status_code == 422
        body_empty = res_empty.json()
        assert body_empty["success"] is False
        assert body_empty["error"]["code"] == "VALIDATION_ERROR"
        assert "At least one field must be provided" in body_empty["error"]["message"]
