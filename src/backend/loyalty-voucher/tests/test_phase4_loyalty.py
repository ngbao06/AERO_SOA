import asyncio
import json
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.messaging import consumer, saga_handlers
from app.models.postgres_models import (
    DiscountTypeEnum,
    LoyaltyTierEnum,
    VoucherMember,
    VoucherStatusEnum,
)
from app.services.voucher_service import VoucherService


@pytest.mark.asyncio
async def test_user_registered_event_creates_member_and_welcome_voucher_idempotently():
    user_id = uuid.uuid4()
    welcome_voucher = SimpleNamespace(
        id=uuid.uuid4(),
        code="WELCOME10",
        discount_type=DiscountTypeEnum.PERCENT,
        discount_value=Decimal("10.00"),
        expires_at=datetime.now(timezone.utc) + timedelta(days=30),
    )
    members_by_user = {}
    welcome_granted = set()

    member_repo = MagicMock()
    member_repo.session = MagicMock()
    member_repo.session.commit = AsyncMock()

    async def get_by_user_id(uid):
        return members_by_user.get(uid)

    async def create_member(uid):
        member = SimpleNamespace(
            id=uuid.uuid4(),
            user_id=uid,
            tier=LoyaltyTierEnum.SILVER,
            points_balance=0,
            flight_miles=0,
        )
        members_by_user[uid] = member
        return member

    member_repo.get_by_user_id = AsyncMock(side_effect=get_by_user_id)
    member_repo.create = AsyncMock(side_effect=create_member)

    voucher_repo = MagicMock()
    voucher_repo.get_by_code = AsyncMock(return_value=welcome_voucher)

    async def grant_once(uid, voucher):
        if uid in welcome_granted:
            return None
        welcome_granted.add(uid)
        return uuid.uuid4()

    voucher_repo.grant_welcome_voucher_if_missing = AsyncMock(side_effect=grant_once)

    envelope = {
        "eventId": str(uuid.uuid4()),
        "eventType": "UserRegistered",
        "eventVersion": 1,
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        "producer": "identity-notification-service",
        "correlationId": str(uuid.uuid4()),
        "causationId": str(uuid.uuid4()),
        "payload": {"userId": str(user_id)},
    }
    message = SimpleNamespace(
        body=json.dumps(envelope).encode(),
        routing_key="identity.user.registered",
        ack=AsyncMock(),
        reject=AsyncMock(),
    )

    session_ctx = AsyncMock()
    session_ctx.__aenter__.return_value = AsyncMock()

    with (
        patch.object(consumer, "AsyncSessionLocal", return_value=session_ctx),
        patch.object(saga_handlers, "LoyaltyMemberRepository", return_value=member_repo),
        patch.object(saga_handlers, "TierRuleRepository", return_value=MagicMock()),
        patch.object(saga_handlers, "VoucherRepository", return_value=voucher_repo),
        patch.object(saga_handlers, "LoyaltyHistoryRepository", return_value=MagicMock()),
    ):
        await consumer.process_event_message(message)
        await consumer.process_event_message(message)

    assert len(members_by_user) == 1
    assert len(welcome_granted) == 1
    voucher_repo.grant_welcome_voucher_if_missing.assert_awaited_once()
    assert message.ack.await_count == 2
    message.reject.assert_not_awaited()


@pytest.mark.asyncio
async def test_flight_completed_awards_points_and_miles_once_and_upgrades_tier(monkeypatch):
    flight_id = uuid.uuid4()
    user_id = uuid.uuid4()
    ticket_eco = uuid.uuid4()
    ticket_biz = uuid.uuid4()

    member = SimpleNamespace(
        id=uuid.uuid4(),
        user_id=user_id,
        tier=LoyaltyTierEnum.SILVER,
        points_balance=0,
        flight_miles=4400,
        updated_at=datetime.now(timezone.utc),
    )
    rules = [
        SimpleNamespace(tier=LoyaltyTierEnum.SILVER, minimum_points=0, minimum_flight_miles=0),
        SimpleNamespace(tier=LoyaltyTierEnum.GOLD, minimum_points=1000, minimum_flight_miles=5000),
        SimpleNamespace(tier=LoyaltyTierEnum.DIAMOND, minimum_points=5000, minimum_flight_miles=25000),
    ]
    receipts = {}
    flight_events = {}
    mongo_history = []

    class FakeCollection:
        def __init__(self, store):
            self.store = store

        async def insert_one(self, doc):
            from pymongo.errors import DuplicateKeyError

            if doc["_id"] in self.store:
                raise DuplicateKeyError("dup")
            self.store[doc["_id"]] = dict(doc)

        async def find_one(self, query):
            return self.store.get(query.get("_id"))

        async def update_one(self, query, update):
            doc = self.store.get(query.get("_id"))
            if doc and "$set" in update:
                doc.update(update["$set"])

    member_repo = MagicMock()

    async def reserve_receipt(command_id, operation_key, request_hash):
        key = str(operation_key)
        if key in receipts:
            return receipts[key], False
        receipt = SimpleNamespace(
            command_id=command_id,
            operation_key=operation_key,
            request_hash=request_hash,
            result_event={},
            audit_payload={},
        )
        receipts[key] = receipt
        return receipt, True

    member_repo.reserve_command_receipt = AsyncMock(side_effect=reserve_receipt)
    member_repo.get_by_user_id_for_update = AsyncMock(return_value=member)
    member_repo.update = AsyncMock(side_effect=lambda m, auto_commit=True: m)

    tier_rule_repo = MagicMock()
    tier_rule_repo.get_all_active = AsyncMock(return_value=rules)

    history_repo = MagicMock()

    async def log_tx(**kwargs):
        mongo_history.append(kwargs)
        return kwargs

    history_repo.log_transaction = AsyncMock(side_effect=log_tx)

    published = []

    async def fake_publish(routing_key, payload):
        published.append((routing_key, payload))

    monkeypatch.setattr(saga_handlers.rabbitmq_manager, "_is_connected", True)
    monkeypatch.setattr(saga_handlers.rabbitmq_manager, "events_exchange", object())
    monkeypatch.setattr(saga_handlers.rabbitmq_manager, "publish_event", fake_publish)

    used_tickets = [
        {"ticketId": str(ticket_eco), "bookingId": str(uuid.uuid4()), "userId": str(user_id), "cabinClass": "ECONOMY", "status": "USED"},
        {"ticketId": str(ticket_biz), "bookingId": str(uuid.uuid4()), "userId": str(user_id), "cabinClass": "BUSINESS", "status": "USED"},
    ]

    db = {
        "loyalty_flight_events": FakeCollection(flight_events),
        "processed_commands": FakeCollection({}),
    }
    session = AsyncMock()
    envelope = {
        "eventId": str(uuid.uuid4()),
        "eventType": "FlightCompleted",
        "eventVersion": 1,
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        "producer": "flight-catalog-service",
        "sagaId": str(uuid.uuid4()),
        "correlationId": str(uuid.uuid4()),
        "causationId": str(uuid.uuid4()),
        "payload": {
            "flightId": str(flight_id),
            "completedAt": datetime.now(timezone.utc).isoformat(),
        },
    }

    with (
        patch.object(saga_handlers, "get_mongo_db", return_value=db),
        patch.object(saga_handlers, "_fetch_used_tickets_for_flight", new_callable=AsyncMock, return_value=used_tickets),
        patch.object(saga_handlers, "_resolve_flight_miles", new_callable=AsyncMock, return_value=600),
        patch.object(saga_handlers, "LoyaltyMemberRepository", return_value=member_repo),
        patch.object(saga_handlers, "TierRuleRepository", return_value=tier_rule_repo),
        patch.object(saga_handlers, "VoucherRepository", return_value=MagicMock()),
        patch.object(saga_handlers, "LoyaltyHistoryRepository", return_value=history_repo),
    ):
        await saga_handlers.handle_flight_completed(envelope, session)
        # Duplicate delivery must be an idempotent no-op
        await saga_handlers.handle_flight_completed(envelope, session)

    # Eco: +600 pts / +600 miles (5000 miles, 600 pts -> still SILVER)
    # Biz: +1200 pts / +600 miles (5600 miles, 1800 pts -> upgraded to GOLD)
    assert member.points_balance == 1800
    assert member.flight_miles == 5600
    assert member.tier == LoyaltyTierEnum.GOLD
    assert len(receipts) == 2
    assert flight_events[envelope["eventId"]]["state"] == "PROCESSED"
    routes = [r for r, _ in published]
    assert routes.count("loyalty.points_awarded") == 2
    assert routes.count("loyalty.tier_upgraded") == 1


@pytest.mark.asyncio
async def test_validate_voucher_uses_order_amount_and_enforces_ownership():
    owner_id = uuid.uuid4()
    other_id = uuid.uuid4()
    voucher = VoucherMember(
        id=uuid.uuid4(),
        voucher_id=uuid.uuid4(),
        code="PCT20",
        discount_type=DiscountTypeEnum.PERCENT,
        discount_value=Decimal("20.00"),
        status=VoucherStatusEnum.AVAILABLE,
        owner_user_id=owner_id,
        expires_at=datetime.now(timezone.utc) + timedelta(days=2),
    )
    repo = AsyncMock()
    repo.get_member_voucher_by_code.return_value = voucher
    service = VoucherService(repo)

    valid = await service.validate_voucher(
        SimpleNamespace(code="PCT20", order_amount=Decimal("500000.00")),
        owner_id,
    )
    assert valid.discount_amount == Decimal("100000.00")
    assert valid.final_estimated_amount == Decimal("400000.00")

    repo.get_member_voucher_by_code.return_value = None
    with pytest.raises(Exception) as missing:
        await service.validate_voucher(
            SimpleNamespace(code="PCT20", order_amount=Decimal("500000.00")),
            other_id,
        )
    assert missing.value.status_code == 404


def test_members_by_tiers_internal_endpoint_and_ready_and_cors(monkeypatch):
    from app.main import app as loyalty_app
    from app.core.database import get_db_session

    uid = uuid.uuid4()
    mock_session = AsyncMock()
    mock_session.execute = AsyncMock(return_value=SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: [uid])))
    loyalty_app.dependency_overrides[get_db_session] = lambda: mock_session
    monkeypatch.setattr(settings, "INTERNAL_SERVICE_SECRET", pytest.importorskip("pydantic").SecretStr("top-secret-key"))

    try:
        api = TestClient(loyalty_app)
        forbidden = api.get("/api/v1/loyalty/internal/members/by-tiers?tiers=GOLD")
        assert forbidden.status_code == 403

        ok = api.get(
            "/api/v1/loyalty/internal/members/by-tiers?tiers=GOLD&tiers=DIAMOND",
            headers={"X-Internal-Service": "identity-notification-service", "X-Internal-Secret": "top-secret-key"},
        )
        assert ok.status_code == 200
        assert ok.json()["data"]["userIds"] == [str(uid)]

        assert "*" not in settings.cors_origins

        with patch("app.main.AsyncSessionLocal") as sess_cls, patch("app.main.get_mongo_db") as mongo_fn:
            sess = AsyncMock()
            sess.execute = AsyncMock()
            sess_cls.return_value.__aenter__.return_value = sess
            mongo_db = MagicMock()
            mongo_db.command = AsyncMock(return_value={"ok": 1})
            mongo_fn.return_value = mongo_db
            monkeypatch.setattr("app.main.rabbitmq_manager._is_connected", False)
            unready = api.get("/ready")
            assert unready.status_code == 503
            assert unready.json()["data"]["checks"]["rabbitmq"] == "DOWN"

            monkeypatch.setattr("app.main.rabbitmq_manager._is_connected", True)
            monkeypatch.setattr("app.main.rabbitmq_manager.connection", SimpleNamespace(is_closed=False))
            ready = api.get("/ready")
            assert ready.status_code == 200
            assert ready.json()["data"]["status"] == "READY"

        metrics_res = api.get("/metrics")
        assert metrics_res.status_code == 200
        assert "http_request_duration_seconds" in metrics_res.text or "http_requests_total" in metrics_res.text
    finally:
        loyalty_app.dependency_overrides.clear()
