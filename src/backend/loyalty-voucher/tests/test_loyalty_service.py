import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.messaging.connection import rabbitmq_manager
from app.models.postgres_models import LoyaltyTierEnum
from app.schemas.loyalty import AdjustmentTypeEnum, LoyaltyAdjustmentRequest
from app.services.loyalty_service import LoyaltyService


def _make_member(user_id, *, tier=LoyaltyTierEnum.SILVER, points=0, flight_miles=0):
    return SimpleNamespace(
        id=uuid.uuid4(),
        user_id=user_id,
        tier=tier,
        points_balance=points,
        flight_miles=flight_miles,
        updated_at=datetime.now(timezone.utc),
    )


def _make_service(member, rules, existing_refund=None):
    member_repo = MagicMock()
    member_repo.session = MagicMock()
    member_repo.session.commit = AsyncMock()
    member_repo.get_by_user_id_for_update = AsyncMock(return_value=member)
    member_repo.update = AsyncMock(side_effect=lambda m, auto_commit=True: m)

    tier_rule_repo = MagicMock()
    tier_rule_repo.get_all_active = AsyncMock(return_value=rules)

    voucher_repo = MagicMock()

    history_repo = MagicMock()
    history_repo.find_by_identity = AsyncMock(return_value=existing_refund)
    history_repo.log_transaction = AsyncMock(return_value={"_id": "log-1"})

    service = LoyaltyService(member_repo, tier_rule_repo, voucher_repo, history_repo)
    return service, member_repo, history_repo


@pytest.mark.asyncio
async def test_record_flight_accumulates_flight_miles_and_emits_tier_upgraded(monkeypatch):
    user_id = uuid.uuid4()
    member = _make_member(user_id, tier=LoyaltyTierEnum.SILVER, points=9500, flight_miles=4500)
    rules = [
        SimpleNamespace(tier=LoyaltyTierEnum.SILVER, minimum_points=0, minimum_flight_miles=0),
        SimpleNamespace(tier=LoyaltyTierEnum.GOLD, minimum_points=10000, minimum_flight_miles=5000),
        SimpleNamespace(tier=LoyaltyTierEnum.DIAMOND, minimum_points=25000, minimum_flight_miles=15000),
    ]
    service, _, history_repo = _make_service(member, rules)

    published = []

    async def fake_publish(routing_key, payload):
        published.append((routing_key, payload))

    monkeypatch.setattr(rabbitmq_manager, "_is_connected", True)
    monkeypatch.setattr(rabbitmq_manager, "events_exchange", object())
    monkeypatch.setattr(rabbitmq_manager, "publish_event", fake_publish)

    updated = await service.record_flight(user_id, miles=800, seat_class="ECONOMY", flight_id=str(uuid.uuid4()))

    assert updated.points_balance == 10300
    assert updated.flight_miles == 5300
    assert updated.tier == LoyaltyTierEnum.GOLD

    assert history_repo.log_transaction.await_count == 2
    tier_log = history_repo.log_transaction.await_args_list[1].kwargs
    assert tier_log["transaction_type"] == "TIER_UPGRADED"
    assert tier_log["metadata"]["previous_tier"] == "SILVER"
    assert tier_log["metadata"]["new_tier"] == "GOLD"
    assert tier_log["metadata"]["flight_miles"] == 5300

    assert len(published) == 1
    routing_key, event = published[0]
    assert routing_key == "loyalty.tier_upgraded"
    assert event["eventType"] == "TierUpgraded"
    assert event["payload"] == {
        "userId": str(user_id),
        "previousTier": "SILVER",
        "newTier": "GOLD",
        "pointsBalance": 10300,
        "flightMiles": 5300,
    }


@pytest.mark.asyncio
async def test_adjust_points_supports_refund_and_idempotency(monkeypatch):
    user_id = uuid.uuid4()
    ref_id = uuid.uuid4()
    member = _make_member(user_id, tier=LoyaltyTierEnum.SILVER, points=500, flight_miles=0)
    rules = [
        SimpleNamespace(tier=LoyaltyTierEnum.SILVER, minimum_points=0, minimum_flight_miles=0),
        SimpleNamespace(tier=LoyaltyTierEnum.GOLD, minimum_points=10000, minimum_flight_miles=0),
    ]
    service, member_repo, history_repo = _make_service(member, rules, existing_refund=None)
    monkeypatch.setattr(rabbitmq_manager, "_is_connected", False)

    dto = LoyaltyAdjustmentRequest(
        type=AdjustmentTypeEnum.REFUND,
        points=250,
        reason="Refund points after failed booking",
        referenceId=ref_id,
    )
    updated = await service.adjust_points(user_id, dto)
    assert updated.points_balance == 750
    log_kwargs = history_repo.log_transaction.await_args.kwargs
    assert log_kwargs["transaction_type"] == "REFUND"
    assert log_kwargs["points_change"] == 250
    assert log_kwargs["identity"] == f"refund:{user_id}:{ref_id}"

    # Replay with the same referenceId and points must not credit again
    history_repo.find_by_identity = AsyncMock(return_value={"points_change": 250})
    member_repo.update.reset_mock()
    replayed = await service.adjust_points(user_id, dto)
    assert replayed.points_balance == 750
    member_repo.update.assert_not_awaited()

    # Different points for the same referenceId raises 409 CONFLICT
    with pytest.raises(HTTPException) as exc_info:
        await service.adjust_points(
            user_id,
            LoyaltyAdjustmentRequest(
                type=AdjustmentTypeEnum.REFUND,
                points=300,
                reason="Conflicting refund",
                referenceId=ref_id,
            ),
        )
    assert exc_info.value.status_code == 409


def test_adjust_user_loyalty_endpoint_accepts_refund_type(client: TestClient):
    user_id = uuid.uuid4()
    ref_id = uuid.uuid4()
    returned_member = _make_member(user_id, tier=LoyaltyTierEnum.SILVER, points=1250, flight_miles=400)

    with patch("app.services.loyalty_service.LoyaltyService.adjust_points", new=AsyncMock(return_value=returned_member)):
        response = client.post(
            f"/api/v1/loyalty/users/{user_id}/adjustments",
            json={
                "type": "REFUND",
                "points": 250,
                "reason": "Booking payment failed compensation",
                "referenceId": str(ref_id),
            },
        )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["success"] is True
    assert body["data"]["type"] == "REFUND"
    assert body["data"]["points"] == 250
    assert body["data"]["balanceAfter"] == 1250
    assert body["data"]["referenceId"] == str(ref_id)
