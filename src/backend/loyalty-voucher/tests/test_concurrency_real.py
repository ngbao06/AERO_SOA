import pytest
import asyncio
import uuid
import os
import pytest_asyncio
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from fastapi import HTTPException

from sqlalchemy.pool import NullPool
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.core.config import settings
from app.models.postgres_models import Voucher, VoucherStatusEnum, DiscountTypeEnum, LoyaltyMember, LoyaltyCommandReceipt
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from sqlalchemy import select, delete
from sqlalchemy.exc import DBAPIError
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.services.voucher_service import VoucherService
from app.schemas.voucher import ApplyVoucherRequest
from app.core import database
from app.messaging import saga_handlers
from app.messaging.connection import RabbitMQManager, rabbitmq_manager

test_engine = create_async_engine(settings.postgres_uri, poolclass=NullPool)
TestSessionLocal = async_sessionmaker(bind=test_engine, class_=AsyncSession, expire_on_commit=False)

pytestmark = pytest.mark.integration


@pytest.mark.asyncio
async def test_award_audit_verifier_recovers_missing_audit_without_changing_balance(saga_mongo):
    from app.services.loyalty_service import verify_points as verify
    user_id, ticket_id, flight_id, command_id = [uuid.uuid4() for _ in range(4)]
    audit = {"user_id": str(user_id), "transaction_type": "EARN", "points_change": 42,
             "balance_after": 142, "description": "Sprint 8 award audit check",
             "metadata": {"ticket_id": str(ticket_id), "flight_id": str(flight_id)},
             "identity": f"award:{command_id}"}
    result = saga_handlers.build_event_envelope(
        "PointsAwarded", {"userId": str(user_id), "flightId": str(flight_id), "ticketId": str(ticket_id),
                          "points": 42, "balanceAfter": 142}, uuid.uuid4(), uuid.uuid4(), command_id)
    try:
        async with TestSessionLocal() as session:
            session.add(LoyaltyMember(user_id=user_id, points_balance=142))
            session.add(LoyaltyCommandReceipt(command_id=command_id, operation_key=f"AWARD:{ticket_id}",
                                            request_hash="0" * 64, result_event=result, audit_payload=audit))
            await session.commit()
        async with TestSessionLocal() as session:
            assert not (await verify(session, saga_mongo))["consistent"]
            assert (await verify(session, saga_mongo, repair_audit=True))["consistent"]
            assert (await verify(session, saga_mongo, repair_audit=True))["consistent"]
            assert (await verify(session, saga_mongo))["complete"]
            member = await LoyaltyMemberRepository(session).get_by_user_id(user_id)
            assert member.points_balance == 142
            assert await saga_mongo.loyalty_transaction_history.count_documents({"_id": audit["identity"]}) == 1
    finally:
        async with TestSessionLocal() as session:
            await session.execute(delete(LoyaltyCommandReceipt).where(LoyaltyCommandReceipt.command_id == command_id))
            await session.execute(delete(LoyaltyMember).where(LoyaltyMember.user_id == user_id))
            await session.commit()


@pytest_asyncio.fixture
async def saga_mongo():
    """Requires local test-admin Mongo credentials; never touches loyalty_db."""
    if os.getenv("LOYALTY_REAL_INTEGRATION") != "1":
        pytest.skip("Set LOYALTY_REAL_INTEGRATION=1 with local Mongo/RabbitMQ test credentials")
    name = f"loyalty_integration_{uuid.uuid4().hex}"
    previous_name = settings.MONGO_DB
    previous_client, previous_db = database.mongo_db_client.client, database.mongo_db_client.db
    settings.MONGO_DB = name
    try:
        await database.connect_to_mongo()
        yield database.get_mongo_db()
    finally:
        client = database.mongo_db_client.client
        if client is not None:
            assert name.startswith("loyalty_integration_")
            await client.drop_database(name)
            client.close()
        settings.MONGO_DB = previous_name
        database.mongo_db_client.client, database.mongo_db_client.db = previous_client, previous_db


@pytest.mark.asyncio
async def test_real_saga_cache_and_append_only_audit_match_documented_schema(saga_mongo):
    command_id, saga_id, booking_id, voucher_id = [str(uuid.uuid4()) for _ in range(4)]
    operation_key = f"{saga_id}:{voucher_id}:APPLY"
    event = saga_handlers.build_event_envelope(
        "VoucherApplied", {"bookingId": booking_id, "voucherId": voucher_id,
                           "discountAmount": "10.00", "finalAmount": "90.00"},
        saga_id, str(uuid.uuid4()), command_id,
    )
    results = await asyncio.gather(*[
        saga_handlers.save_processed_command(command_id, operation_key, "VoucherApplied", event)
        for _ in range(5)
    ])
    assert results == [event] * 5
    assert await saga_mongo.processed_commands.count_documents({}) == 1
    saved = await saga_mongo.processed_commands.find_one({"_id": command_id})
    assert set(saved) == {"_id", "commandId", "operationKey", "eventType", "cachedEvent", "processedAt"}
    assert saved["cachedEvent"] == event
    assert isinstance(saved["processedAt"], datetime)
    assert await saga_handlers.check_command_idempotency(command_id, None) == event
    assert await saga_handlers.check_command_idempotency(str(uuid.uuid4()), operation_key) == event
    changed = {**event, "payload": {**event["payload"], "finalAmount": "99.00"}}
    with pytest.raises(ValueError, match="different result"):
        await saga_handlers.save_processed_command(command_id, operation_key, "VoucherApplied", changed)

    for detail in ("original", "replayed"):
        await saga_handlers.log_voucher_audit(
            voucher_id, booking_id, "APPLIED", "USED", saga_id, operation_key, {"source": detail},
        )
    assert await saga_mongo.voucher_audit_trail.count_documents({}) == 1
    audit = await saga_mongo.voucher_audit_trail.find_one({})
    expected_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"{saga_id}:{voucher_id}:{booking_id}:APPLIED"))
    assert audit["_id"] == expected_id
    assert set(audit) == {"_id", "voucherId", "bookingId", "action", "status", "sagaId",
                          "operationKey", "details", "timestamp"}
    assert audit["details"] == {"source": "original"}
    assert audit["operationKey"] == operation_key
    for collection, names in (
        (saga_mongo.processed_commands, {"idx_processed_command_id", "idx_processed_operation_key"}),
        (saga_mongo.voucher_audit_trail, {"idx_voucher_audit_history", "idx_voucher_audit_saga"}),
    ):
        indexes = await collection.index_information()
        assert names <= indexes.keys()
        assert all("expireAfterSeconds" not in index for index in indexes.values())


@pytest.mark.asyncio
async def test_real_loyalty_connects_to_canonical_saga_exchanges():
    if os.getenv("LOYALTY_REAL_INTEGRATION") != "1":
        pytest.skip("Set LOYALTY_REAL_INTEGRATION=1 for real RabbitMQ integration")
    manager = RabbitMQManager()
    try:
        await manager.connect()
        assert manager._is_connected
        assert manager.commands_exchange.name == "aero.saga.commands"
        assert manager.events_exchange.name == "aero.saga.events"
    finally:
        await manager.close()
    assert not manager._is_connected
    assert manager.connection is manager.channel is None


@pytest.mark.asyncio
async def test_first_member_creation_preserves_existing_voucher_lock(saga_mongo):
    voucher_id, user_id = uuid.uuid4(), uuid.uuid4()
    async with TestSessionLocal() as session:
        await VoucherRepository(session).create(Voucher(
            id=voucher_id, code=f"LOCK_{uuid.uuid4().hex[:12]}",
            discount_type=DiscountTypeEnum.FIXED, discount_value=Decimal("10.00"),
            status=VoucherStatusEnum.AVAILABLE, expires_at=datetime.now(timezone.utc)+timedelta(days=1),
        ))
    try:
        async with TestSessionLocal() as first:
            await VoucherRepository(first).get_by_id_for_update(voucher_id)
            await LoyaltyMemberRepository(first).create(user_id)
            async with TestSessionLocal() as second:
                with pytest.raises(DBAPIError):
                    await second.execute(select(Voucher).where(Voucher.id==voucher_id).with_for_update(nowait=True))
                await second.rollback()
            await first.rollback()
        async with TestSessionLocal() as session:
            assert await LoyaltyMemberRepository(session).get_by_user_id(user_id) is None
    finally:
        async with TestSessionLocal() as session:
            await session.execute(delete(Voucher).where(Voucher.id==voucher_id))
            await session.commit()


@pytest.mark.asyncio
@pytest.mark.parametrize("points", [0, 25])
async def test_award_receipt_survives_post_commit_mongo_failure_and_concurrent_replay(saga_mongo, points):
    import json
    user_id, ticket_id, flight_id, command_id, saga_id = [uuid.uuid4() for _ in range(5)]
    command = {
        "eventId": str(command_id), "commandId": str(command_id), "eventType": "AwardPointsCommand",
        "eventVersion": 1, "occurredAt": datetime.now(timezone.utc).isoformat(),
        "producer": "booking-seat-service", "sagaId": str(saga_id), "correlationId": str(uuid.uuid4()),
        "payload": {"flightId": str(flight_id), "ticketId": str(ticket_id), "userId": str(user_id),
                    "points": points, "referenceEventId": str(uuid.uuid4())},
    }
    exchange = None
    try:
        database.mongo_db_client.db = None
        try:
            async with TestSessionLocal() as session:
                with pytest.raises(RuntimeError, match="MongoDB connection"):
                    await saga_handlers.handle_award_points(command, session)
        finally:
            database.mongo_db_client.db = saga_mongo
        async with TestSessionLocal() as session:
            assert (await LoyaltyMemberRepository(session).get_by_user_id(user_id)).points_balance == points
            assert (await session.get(LoyaltyCommandReceipt, command_id)).result_event["eventType"] == "PointsAwarded"
        await rabbitmq_manager.connect()
        exchange = await rabbitmq_manager.channel.declare_exchange(
            f"loyalty.integration.{uuid.uuid4().hex}", type="topic", auto_delete=True)
        queue = await rabbitmq_manager.channel.declare_queue(exclusive=True, auto_delete=True)
        await queue.bind(exchange, routing_key="loyalty.points_awarded")
        rabbitmq_manager.events_exchange = exchange

        async def replay():
            async with TestSessionLocal() as session:
                await saga_handlers.handle_award_points(command, session)
        await asyncio.gather(*[replay() for _ in range(5)])
        results=[]
        for _ in range(5):
            message=await queue.get(timeout=5)
            results.append(json.loads(message.body))
            await message.ack()
        assert all(result==results[0] for result in results)
        assert results[0]["payload"]["balanceAfter"]==points
        assert await saga_mongo.loyalty_transaction_history.count_documents({"user_id":str(user_id)})==1
        assert await saga_mongo.processed_commands.count_documents({"commandId":str(command_id)})==1
        async with TestSessionLocal() as session:
            assert (await LoyaltyMemberRepository(session).get_by_user_id(user_id)).points_balance==points
        changed={**command,"payload":{**command["payload"],"points":100}}
        async with TestSessionLocal() as session:
            with pytest.raises(ValueError,match="different data"):
                await saga_handlers.handle_award_points(changed,session)
    finally:
        database.mongo_db_client.db=saga_mongo
        if exchange is not None:
            await exchange.delete(if_unused=False)
        await rabbitmq_manager.close()
        async with TestSessionLocal() as session:
            await session.execute(delete(LoyaltyCommandReceipt).where(LoyaltyCommandReceipt.command_id==command_id))
            await session.execute(delete(LoyaltyMember).where(LoyaltyMember.user_id==user_id))
            await session.commit()


@pytest.mark.asyncio
async def test_flight_completed_is_stored_once_waiting_for_ticket_data(saga_mongo):
    event_id=uuid.uuid4()
    event={"eventId":str(event_id),"eventType":"FlightCompleted","eventVersion":1,
           "occurredAt":datetime.now(timezone.utc).isoformat(),"producer":"flight-catalog-service",
           "sagaId":str(uuid.uuid4()),"correlationId":str(uuid.uuid4()),
           "payload":{"flightId":str(uuid.uuid4()),"completedAt":datetime.now(timezone.utc).isoformat()}}
    await saga_handlers.handle_flight_completed(event,None)
    await saga_handlers.handle_flight_completed(event,None)
    assert await saga_mongo.loyalty_flight_events.count_documents({})==1
    assert (await saga_mongo.loyalty_flight_events.find_one({"_id":str(event_id)}))["state"]=="AWAITING_TICKET_DATA"


@pytest.mark.asyncio
@pytest.mark.parametrize("expired", [False, True])
async def test_real_apply_restore_persist_audit_and_replay_identical_events(saga_mongo, expired):
    import json
    voucher_id, booking_id, user_id, saga_id, command_id = [uuid.uuid4() for _ in range(5)]
    code = f"SAGA_{uuid.uuid4().hex[:12].upper()}"
    async with TestSessionLocal() as session:
        await VoucherRepository(session).create(Voucher(
            id=voucher_id, code=code, discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("15.00"), status=VoucherStatusEnum.AVAILABLE,
            expires_at=datetime.now(timezone.utc) + timedelta(days=1), owner_user_id=user_id,
        ))
        await session.commit()
    exchange = None
    try:
        await rabbitmq_manager.connect()
        # Real isolated transport prevents integration results reaching Booking.
        exchange = await rabbitmq_manager.channel.declare_exchange(
            f"loyalty.integration.{uuid.uuid4().hex}", type="topic", auto_delete=True,
        )
        queue = await rabbitmq_manager.channel.declare_queue(exclusive=True, auto_delete=True)
        await queue.bind(exchange, routing_key="loyalty.voucher_applied")
        rabbitmq_manager.events_exchange = exchange
        command = {
            "eventId": str(command_id), "commandId": str(command_id),
            "eventType": "ApplyVoucherCommand", "eventVersion": 1,
            "occurredAt": datetime.now(timezone.utc).isoformat(), "producer": "booking-seat-service",
            "sagaId": str(saga_id), "correlationId": str(uuid.uuid4()),
            "payload": {"bookingId": str(booking_id), "userId": str(user_id),
                        "voucherId": str(voucher_id), "voucherCode": code, "amountSnapshot": "100.00"},
        }
        received = []
        for _ in range(2):
            async with TestSessionLocal() as session:
                await saga_handlers.handle_apply_voucher(command, session)
            message = await queue.get(timeout=5)
            received.append(json.loads(message.body))
            await message.ack()
        assert received[0] == received[1]
        assert received[0]["payload"] == {"bookingId": str(booking_id), "voucherId": str(voucher_id),
                                          "discountAmount": "15.00", "finalAmount": "85.00"}
        assert await saga_mongo.processed_commands.count_documents({}) == 1
        assert await saga_mongo.voucher_audit_trail.count_documents({}) == 1
        async with TestSessionLocal() as session:
            voucher = await VoucherRepository(session).get_by_id(voucher_id)
            assert voucher.status == VoucherStatusEnum.USED
            assert voucher.used_by_booking_id == booking_id
            if expired:
                voucher.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
                await session.commit()
        await queue.bind(exchange, routing_key="loyalty.voucher_restored")
        restore = {
            **command, "commandId": str(uuid.uuid4()), "eventType": "RestoreVoucherCommand",
            "causationId": str(uuid.uuid4()),
            "payload": {"bookingId": str(booking_id), "voucherId": str(voucher_id),
                        "operationKey": f"{saga_id}:{voucher_id}:RESTORE"},
        }
        received = []
        for _ in range(2):
            async with TestSessionLocal() as session:
                await saga_handlers.handle_restore_voucher(restore, session)
            message = await queue.get(timeout=5)
            received.append(json.loads(message.body))
            await message.ack()
        assert received[0] == received[1]
        assert received[0]["payload"]["status"] == ("EXPIRED" if expired else "AVAILABLE")
        assert await saga_mongo.processed_commands.count_documents({}) == 2
        assert await saga_mongo.voucher_audit_trail.count_documents({"action": "APPLIED"}) == 1
        assert await saga_mongo.voucher_audit_trail.count_documents({"action": "RESTORED"}) == 1
        async with TestSessionLocal() as session:
            voucher = await VoucherRepository(session).get_by_id(voucher_id)
            assert voucher.status.value == received[0]["payload"]["status"]
            assert voucher.used_by_booking_id is voucher.used_at is None
    finally:
        if exchange is not None:
            await exchange.delete(if_unused=False)
        await rabbitmq_manager.close()
        async with TestSessionLocal() as session:
            voucher = await VoucherRepository(session).get_by_id(voucher_id)
            if voucher is not None:
                await session.delete(voucher)
                await session.commit()

@pytest.mark.asyncio
async def test_real_concurrency_two_concurrent_bookings_on_same_voucher():
    """
    BLOCKER-04: Non-mocked Concurrency Test on real PostgreSQL.
    Two concurrent transactions attempt to apply the exact same voucher to two different bookings.
    Expected: Exactly one succeeds (status=USED) and exactly one is rejected with 422.
    """
    voucher_code = f"RACE_{uuid.uuid4().hex[:8].upper()}"
    booking_a = uuid.uuid4()
    booking_b = uuid.uuid4()

    # Step 1: Insert clean test voucher into PostgreSQL
    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=uuid.uuid4(),
            code=voucher_code,
            discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("15.00"),
            status=VoucherStatusEnum.AVAILABLE,
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    # Step 2: Define concurrent apply coroutines using two separate DB sessions/transactions
    async def try_apply(booking_id: uuid.UUID):
        async with TestSessionLocal() as sess:
            repo = VoucherRepository(sess)
            service = VoucherService(repo)
            dto = ApplyVoucherRequest(
                code=voucher_code,
                bookingId=booking_id
            )
            return await service.apply_voucher(dto, current_user_id=None)

    # Step 3: Run both concurrently with asyncio.gather
    results = await asyncio.gather(
        try_apply(booking_a),
        try_apply(booking_b),
        return_exceptions=True
    )

    successes = [r for r in results if isinstance(r, dict) and r.get("status") == "USED"]
    failures = [r for r in results if isinstance(r, HTTPException) and r.status_code == 422]

    # Verify acceptance criteria: Exactly one success and exactly one rejection
    assert len(successes) == 1, f"Expected exactly 1 success, got {len(successes)}"
    assert len(failures) == 1, f"Expected exactly 1 failure, got {len(failures)}"

    winning_booking = successes[0]["booking_id"]
    assert winning_booking in (booking_a, booking_b)

    # Verify persistent state in PostgreSQL and cleanup
    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        saved = await repo.get_by_code(voucher_code)
        assert saved.status == VoucherStatusEnum.USED
        assert saved.used_by_booking_id == winning_booking
        await session.delete(saved)
        await session.commit()

@pytest.mark.asyncio
async def test_real_idempotent_apply():
    """
    BLOCKER-06: Idempotent apply test.
    When the same booking retries applying an already USED voucher, it must return 200 OK
    with identical discount details instead of failing.
    """
    voucher_code = f"IDEM_{uuid.uuid4().hex[:8].upper()}"
    booking_id = uuid.uuid4()

    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=uuid.uuid4(),
            code=voucher_code,
            discount_type=DiscountTypeEnum.FIXED,
            discount_value=Decimal("50000.00"),
            status=VoucherStatusEnum.AVAILABLE,
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        dto = ApplyVoucherRequest(
            code=voucher_code,
            bookingId=booking_id
        )
        # First call: applies voucher
        res1 = await service.apply_voucher(dto, current_user_id=None)
        assert res1["status"] == "USED"
        assert res1["discount_value"] == Decimal("50000.00")
        assert res1["discount_type"] == "FIXED"

    # Second call (retry with same booking ID): must succeed idempotently
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        dto = ApplyVoucherRequest(
            code=voucher_code,
            bookingId=booking_id
        )
        res2 = await service.apply_voucher(dto, current_user_id=None)
        assert res2["status"] == "USED"
        assert res2["discount_value"] == Decimal("50000.00")
        assert res2["discount_type"] == "FIXED"

        # Cleanup
        repo = VoucherRepository(session)
        v = await repo.get_by_code(voucher_code)
        if v:
            await session.delete(v)
            await session.commit()

@pytest.mark.asyncio
async def test_real_restore_validation_and_idempotency():
    """
    BLOCKER-05 & BLOCKER-06: Restore validation:
    - Wrong booking ID rejected with 422.
    - Correct booking ID restores voucher to AVAILABLE.
    - Retry restore is idempotent (succeeds without error).
    """
    voucher_id = uuid.uuid4()
    correct_booking = uuid.uuid4()
    wrong_booking = uuid.uuid4()

    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=voucher_id,
            code=f"REST_{uuid.uuid4().hex[:8].upper()}",
            discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("20.00"),
            status=VoucherStatusEnum.USED,
            used_by_booking_id=correct_booking,
            used_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=5),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    # 1. Attempt restore with wrong booking ID -> must be rejected with 422
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        with pytest.raises(HTTPException) as exc:
            await service.restore_voucher_internal(voucher_id, booking_id=wrong_booking)
        assert exc.value.status_code == 422

    # 2. Restore with correct booking ID -> succeeds, status becomes AVAILABLE
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        restored = await service.restore_voucher_internal(voucher_id, booking_id=correct_booking)
        assert restored.status == VoucherStatusEnum.AVAILABLE
        assert restored.used_by_booking_id is None

    # 3. Retry restore with same booking ID -> idempotent success
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        retried = await service.restore_voucher_internal(voucher_id, booking_id=correct_booking)
        assert retried.status == VoucherStatusEnum.AVAILABLE
        await session.delete(retried)
        await session.commit()

@pytest.mark.asyncio
async def test_real_restore_expired_voucher_transitions_to_expired():
    """
    BLOCKER-05: Saga compensation rule:
    If a voucher has expired, restore MUST transition it to EXPIRED, never AVAILABLE.
    (Database_Design.md:941 & Saga_Transaction_Flow.md:174)
    """
    voucher_id = uuid.uuid4()
    booking_id = uuid.uuid4()

    # Insert a voucher that expired 2 hours ago but was marked USED
    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=voucher_id,
            code=f"EXP_{uuid.uuid4().hex[:8].upper()}",
            discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("10.00"),
            status=VoucherStatusEnum.USED,
            used_by_booking_id=booking_id,
            used_at=datetime.now(timezone.utc) - timedelta(hours=3),
            expires_at=datetime.now(timezone.utc) - timedelta(hours=2),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        restored = await service.restore_voucher_internal(voucher_id, booking_id=booking_id)
        # Must transition to EXPIRED, NOT AVAILABLE
        assert restored.status == VoucherStatusEnum.EXPIRED
        assert restored.used_by_booking_id is None
        await session.delete(restored)
        await session.commit()

def test_restore_auth_protection(internal_secret):
    """
    BLOCKER-01: Verify internal authentication requirement on restore endpoint.
    - External caller is rejected with 403 Forbidden.
    - Caller with ONLY X-Internal-Service: true (without credentials) is rejected with 403.
    - Internal caller with the configured test secret is allowed through.
    """
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    fake_id = str(uuid.uuid4())

    # 1. External request (no internal header) -> 403 FORBIDDEN
    res_unauthorized = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"User-Agent": "ExternalBrowser/1.0"}
    )
    assert res_unauthorized.status_code == 403
    data = res_unauthorized.json()
    assert data["success"] is False
    assert data["error"]["code"] == "FORBIDDEN"

    # 2. Reject caller with ONLY X-Internal-Service: true marker without valid credentials -> 403 FORBIDDEN
    res_marker_only = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"X-Internal-Service": "true", "User-Agent": "ExternalBrowser/1.0"}
    )
    assert res_marker_only.status_code == 403
    data_marker = res_marker_only.json()
    assert data_marker["success"] is False
    assert data_marker["error"]["code"] == "FORBIDDEN"

    # 3. Internal request with valid shared key -> allowed through, returns 404 for non-existent voucher
    res_internal = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"X-Internal-Service": "booking-seat-service", "X-Internal-Secret": internal_secret}
    )
    assert res_internal.status_code == 404
    data_int = res_internal.json()
    assert data_int["success"] is False
    assert data_int["error"]["code"] == "RESOURCE_NOT_FOUND"

