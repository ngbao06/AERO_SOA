import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from fastapi import HTTPException

import pytest
from pymongo.errors import DuplicateKeyError, AutoReconnect
from app.messaging import saga_handlers, consumer
from app.messaging.connection import RabbitMQManager
from app.core.config import settings
from app.models.postgres_models import Voucher, VoucherMember, VoucherStatusEnum, DiscountTypeEnum
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.schemas.envelope import EventEnvelope
from app.schemas.voucher import ApplyVoucherCommandPayload
from app.services.voucher_service import VoucherService, VoucherApplicationError

from unittest.mock import patch
from fastapi.testclient import TestClient
import uuid


def _restore_command(apply, voucher):
    return {**apply, "commandId": str(uuid.uuid4()), "eventType": "RestoreVoucherCommand",
            "causationId": str(uuid.uuid4()),
            "payload": {"bookingId": apply["payload"]["bookingId"], "voucherId": str(voucher.id),
                        "operationKey": f"{apply['sagaId']}:{voucher.id}:RESTORE"}}


@pytest.mark.asyncio
@pytest.mark.parametrize("expired", [False, True])
async def test_payment_failure_compensation_audit_and_replay(expired):
    apply = _saga_command()
    voucher = _voucher_for(apply)
    restore = _restore_command(apply, voucher)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = repo.get_member_voucher_by_id_for_update.return_value = voucher
    repo.update_member_voucher.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        await saga_handlers.handle_apply_voucher(apply, AsyncMock())
        assert voucher.status == VoucherStatusEnum.USED
        if expired:
            voucher.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        await saga_handlers.handle_restore_voucher(restore, AsyncMock())
        assert voucher.status.value == ("EXPIRED" if expired else "AVAILABLE")
        assert voucher.used_by_booking_id is voucher.used_at is None
        # Replaying the old result cannot unlock a subsequent booking.
        voucher.status = VoucherStatusEnum.USED
        voucher.used_by_booking_id = uuid.uuid4()
        await saga_handlers.handle_restore_voucher(restore, AsyncMock())
        assert voucher.status == VoucherStatusEnum.USED
    assert repo.update_member_voucher.await_count == 2
    assert [d["action"] for d in db["voucher_audit_trail"].docs] == ["APPLIED", "RESTORED"]
    assert len(db["processed_commands"].docs) == 2
    assert publish.await_args_list[-2].args == publish.await_args_list[-1].args
    route, result = publish.await_args.args
    assert route == "loyalty.voucher_restored"
    assert result["payload"] == {"bookingId": restore["payload"]["bookingId"],
                                 "voucherId": str(voucher.id),
                                 "status": "EXPIRED" if expired else "AVAILABLE"}
    assert result["sagaId"] == restore["sagaId"]
    assert result["correlationId"] == restore["correlationId"]
    assert result["causationId"] == restore["commandId"]


@pytest.mark.asyncio
@pytest.mark.parametrize("failure_at", ["audit", "cache", "publish"])
async def test_restore_repairs_post_commit_failure(failure_at):
    apply = _saga_command()
    voucher = _voucher_for(apply)
    voucher.status = VoucherStatusEnum.USED
    voucher.used_by_booking_id = uuid.UUID(apply["payload"]["bookingId"])
    command = _restore_command(apply, voucher)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_id_for_update.return_value = repo.update_member_voucher.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        if failure_at == "publish":
            publish.side_effect = [ConnectionError("Broker unavailable"), None]
        else:
            collection = db["voucher_audit_trail" if failure_at == "audit" else "processed_commands"]
            insert = collection.insert_one.side_effect

            async def fail_once(doc):
                collection.insert_one.side_effect = insert
                raise AutoReconnect("Mongo unavailable after PostgreSQL commit")

            collection.insert_one.side_effect = fail_once
        with pytest.raises((AutoReconnect, ConnectionError)):
            await saga_handlers.handle_restore_voucher(command, AsyncMock())
        assert voucher.status == VoucherStatusEnum.AVAILABLE
        session = AsyncMock()
        await saga_handlers.handle_restore_voucher(command, session)
        if failure_at != "publish":
            session.commit.assert_awaited_once()
    repo.update_member_voucher.assert_awaited_once()
    assert len(db["voucher_audit_trail"].docs) == len(db["processed_commands"].docs) == 1
    assert db["voucher_audit_trail"].docs[0]["action"] == "RESTORED"
    assert publish.await_args.args[1] == db["processed_commands"].docs[0]["cachedEvent"]
    if failure_at == "publish":
        assert publish.await_args_list[0].args == publish.await_args_list[1].args


@pytest.mark.asyncio
@pytest.mark.parametrize("problem", ["missing", "cancelled", "wrong_booking", "unowned_use"])
async def test_restore_failure_preserves_voucher_and_replays_failure(problem):
    apply = _saga_command()
    voucher = _voucher_for(apply)
    command = _restore_command(apply, voucher)
    voucher.status = VoucherStatusEnum.USED
    voucher.used_by_booking_id = uuid.UUID(apply["payload"]["bookingId"])
    if problem == "cancelled":
        voucher.status = VoucherStatusEnum.CANCELLED
    elif problem == "wrong_booking":
        voucher.used_by_booking_id = uuid.uuid4()
    elif problem == "unowned_use":
        voucher.used_by_booking_id = None
    original = voucher.status, voucher.used_by_booking_id
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_id_for_update.return_value = None if problem == "missing" else voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    session = AsyncMock()
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        await saga_handlers.handle_restore_voucher(command, session)
        await saga_handlers.handle_restore_voucher(command, session)
    repo.update_member_voucher.assert_not_awaited()
    session.rollback.assert_awaited_once()
    assert (voucher.status, voucher.used_by_booking_id) == original
    assert db["voucher_audit_trail"].docs == []
    assert publish.await_args_list[0].args == publish.await_args_list[1].args
    route, event = publish.await_args.args
    assert route == "loyalty.voucher_restore_failed"
    assert event["payload"]["code"] == ("VOUCHER_NOT_FOUND" if problem == "missing" else "VOUCHER_NOT_ELIGIBLE")


@pytest.mark.asyncio
async def test_restore_event_keeps_transaction_result_when_voucher_is_reused():
    apply = _saga_command()
    voucher = _voucher_for(apply)
    voucher.status = VoucherStatusEnum.USED
    voucher.used_by_booking_id = uuid.UUID(apply["payload"]["bookingId"])
    command = _restore_command(apply, voucher)
    session = AsyncMock()
    session.execute.return_value = SimpleNamespace(
        scalars=lambda: SimpleNamespace(first=lambda: voucher),
    )

    async def refresh_after_another_booking_reuses_voucher(instance):
        # A refresh after commit can see a different transaction's result.
        instance.status = VoucherStatusEnum.USED
        instance.used_by_booking_id = uuid.uuid4()

    session.refresh.side_effect = refresh_after_another_booking_reuses_voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        # Exercise the real service and repository with the transaction race.
        await saga_handlers.handle_restore_voucher(command, session)
    event = publish.await_args.args[1]
    assert event["payload"]["status"] == "AVAILABLE"
    assert db["voucher_audit_trail"].docs[0]["status"] == "AVAILABLE"
    assert db["processed_commands"].docs[0]["cachedEvent"] == event


@pytest.mark.asyncio
@pytest.mark.parametrize("changed", ["sagaId", "bookingId", "voucherId", "eventType"])
async def test_restore_rejects_reused_identity(changed):
    apply = _saga_command()
    voucher = _voucher_for(apply)
    command = _restore_command(apply, voucher)
    cached = saga_handlers.build_event_envelope(
        "VoucherRestored", {"bookingId": command["payload"]["bookingId"],
                            "voucherId": str(voucher.id), "status": "AVAILABLE"},
        command["sagaId"], command["correlationId"], command["commandId"],
    )
    if changed == "eventType":
        cached[changed] = "VoucherApplied"
    elif changed == "sagaId":
        cached[changed] = str(uuid.uuid4())
    else:
        cached["payload"][changed] = str(uuid.uuid4())
    with (patch.object(saga_handlers, "check_command_idempotency", new_callable=AsyncMock, return_value=cached),
          patch.object(saga_handlers, "VoucherRepository") as repository,
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        with pytest.raises(ValueError, match="another compensation"):
            await saga_handlers.handle_restore_voucher(command, AsyncMock())
    repository.assert_not_called()
    publish.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid", ["bookingId", "voucherId", "operationKey", "eventType", "causationId"])
async def test_restore_rejects_invalid_command_before_repository(invalid):
    apply = _saga_command()
    command = _restore_command(apply, _voucher_for(apply))
    if invalid == "eventType":
        command[invalid] = "ApplyVoucherCommand"
    elif invalid == "causationId":
        del command[invalid]
    else:
        del command["payload"][invalid]
    with patch.object(saga_handlers, "VoucherRepository") as repository:
        with pytest.raises(ValueError):
            await saga_handlers.handle_restore_voucher(command, AsyncMock())
    repository.assert_not_called()


@pytest.mark.asyncio
async def test_http_restore_requires_booking_for_used_voucher():
    voucher = _voucher_for(_saga_command())
    voucher.status = VoucherStatusEnum.USED
    voucher.used_by_booking_id = uuid.uuid4()
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_id_for_update.return_value = voucher
    with pytest.raises(VoucherApplicationError) as error:
        await VoucherService(repo).restore_voucher_internal(voucher.id)
    assert error.value.code == "VOUCHER_NOT_ELIGIBLE"
    repo.update_member_voucher.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("initial,expires_in,expected", [
    ("AVAILABLE", -1, "EXPIRED"), ("EXPIRED", 1, "EXPIRED"),
    ("USED", -1, "EXPIRED"), ("USED", 1, "AVAILABLE"),
])
async def test_restore_respects_expiry_and_clears_booking(initial, expires_in, expected):
    voucher = _voucher_for(_saga_command())
    booking_id = uuid.uuid4()
    voucher.status = VoucherStatusEnum(initial)
    voucher.used_by_booking_id = booking_id
    voucher.used_at = datetime.now(timezone.utc)
    voucher.expires_at = datetime.now(timezone.utc) + timedelta(days=expires_in)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_id_for_update.return_value = repo.update_member_voucher.return_value = voucher
    result = await VoucherService(repo).restore_voucher_internal(voucher.id, booking_id)
    assert result.status.value == expected
    assert result.used_by_booking_id is result.used_at is None
    repo.get_member_voucher_by_id_for_update.assert_awaited_once_with(voucher.id)


@pytest.mark.asyncio
@pytest.mark.parametrize("succeeds", [True, False])
async def test_restore_consumer_retries_before_ack_or_dead_letter(succeeds):
    import json
    apply = _saga_command()
    command = _restore_command(apply, _voucher_for(apply))
    message = SimpleNamespace(body=json.dumps(command).encode(), routing_key="loyalty.command.restore_voucher",
                              ack=AsyncMock(), reject=AsyncMock())
    with (patch.object(consumer, "AsyncSessionLocal", return_value=AsyncMock()),
          patch.object(consumer, "handle_restore_voucher", new_callable=AsyncMock) as handle,
          patch.object(consumer.asyncio, "sleep", new_callable=AsyncMock)):
        handle.side_effect = [ConnectionError("Transient failure"), None] if succeeds else ConnectionError("Unavailable")
        await consumer.process_command_message(message)
    if succeeds:
        assert handle.await_count == 2
        message.ack.assert_awaited_once()
        message.reject.assert_not_awaited()
    else:
        assert handle.await_count == consumer.settings.RABBITMQ_COMMAND_ATTEMPTS
        message.ack.assert_not_awaited()
        message.reject.assert_awaited_once_with(requeue=False)

def test_get_vouchers_empty(client: TestClient):
    with patch("app.services.voucher_service.VoucherService.get_catalog_vouchers") as mock_get_all:
        mock_get_all.return_value = ([], 0)
        
        response = client.get("/api/v1/vouchers")
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["items"] == []

def test_create_voucher(client: TestClient):
    with patch("app.services.voucher_service.VoucherService.create_voucher") as mock_create:
        from datetime import datetime
        test_id = str(uuid.uuid4())
        import unittest.mock as mock
        mock_voucher = mock.MagicMock()
        mock_voucher.id = test_id
        mock_voucher.code = "TEST100"
        mock_voucher.discount_type.value = "PERCENT"
        mock_voucher.discount_value = 10.0
        mock_voucher.points_cost = 0
        mock_voucher.owner_user_id = None
        mock_voucher.expires_at = datetime.utcnow()
        mock_voucher.status.value = "AVAILABLE"
        mock_create.return_value = mock_voucher
        
        payload = {
            "code": "TEST100",
            "discountType": "PERCENT",
            "discountValue": 10.0,
            "expiresAt": "2030-12-31T23:59:59Z"
        }
        
        response = client.post("/api/v1/vouchers", json=payload)
        
        assert response.status_code == 201
        data = response.json()
        assert data["success"] is True
        assert data["data"]["code"] == "TEST100"
        assert data["data"]["discountType"] == "PERCENT"

def test_apply_voucher_public_caller_rejected(client: TestClient):
    payload = {
        "code": "APPLY10",
        "bookingId": str(uuid.uuid4())
    }
    response = client.post(
        "/api/v1/vouchers/apply",
        json=payload,
        headers={"Authorization": "Bearer test-passenger"}
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"

def test_apply_voucher_success(client: TestClient):
    with patch("app.services.voucher_service.VoucherService.apply_voucher") as mock_apply:
        test_voucher_id = str(uuid.uuid4())
        test_booking_id = str(uuid.uuid4())
        mock_apply.return_value = {
            "voucher_id": test_voucher_id,
            "code": "APPLY10",
            "discount_type": "PERCENT",
            "discount_value": 10.0,
            "discount_amount": None,
            "final_amount": None,
            "status": "USED",
            "booking_id": test_booking_id
        }
        
        payload = {
            "code": "APPLY10",
            "bookingId": test_booking_id,
            "userId": str(uuid.uuid4()),
        }
        
        response = client.post(
            "/api/v1/vouchers/apply",
            json=payload,
            headers={
                "X-Internal-Service": "booking-seat-service",
                "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET.get_secret_value(),
            },
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["voucherId"] == test_voucher_id
        assert data["data"]["status"] == "USED"

def test_apply_voucher_already_used_rejected(client: TestClient):
    from fastapi import HTTPException
    with patch("app.services.voucher_service.VoucherService.apply_voucher") as mock_apply:
        mock_apply.side_effect = HTTPException(
            status_code=422,
            detail="Voucher is not available. Status: USED"
        )
        
        payload = {
            "code": "APPLY10",
            "bookingId": str(uuid.uuid4()),
            "userId": str(uuid.uuid4()),
        }
        
        response = client.post(
            "/api/v1/vouchers/apply",
            json=payload,
            headers={
                "X-Internal-Service": "booking-seat-service",
                "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET.get_secret_value(),
            },
        )
        assert response.status_code == 422
        data = response.json()
        assert data["success"] is False
        assert data["error"]["code"] == "BUSINESS_RULE_VIOLATION"

def test_restore_voucher_without_internal_credentials_rejected(client: TestClient):
    fake_id = str(uuid.uuid4())
    # 1. No internal headers -> 403
    res_no_header = client.post(f"/api/v1/vouchers/{fake_id}/restore")
    assert res_no_header.status_code == 403
    data = res_no_header.json()
    assert data["success"] is False
    assert data["error"]["code"] == "FORBIDDEN"

    # 2. X-Internal-Service: true without admin role or secret -> 403
    res_marker_only = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"X-Internal-Service": "true", "Authorization": "Bearer test-passenger"}
    )
    assert res_marker_only.status_code == 403
    assert res_marker_only.json()["error"]["code"] == "FORBIDDEN"

def test_restore_voucher_with_internal_secret_success(client: TestClient):
    fake_id = str(uuid.uuid4())
    with patch("app.services.voucher_service.VoucherService.restore_voucher_internal") as mock_restore:
        import unittest.mock as mock
        mock_voucher = mock.MagicMock()
        mock_voucher.id = uuid.UUID(fake_id)
        mock_voucher.code = "RESTORED1"
        mock_voucher.status.value = "AVAILABLE"
        mock_restore.return_value = mock_voucher

        res = client.post(
            f"/api/v1/vouchers/{fake_id}/restore",
            headers={
                "X-Internal-Service": "booking-seat-service",
                "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET.get_secret_value(),
            }
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["data"] is None

def test_restore_voucher_with_spoofed_admin_marker_rejected(client: TestClient):
    fake_id = str(uuid.uuid4())
    with patch("app.services.voucher_service.VoucherService.restore_voucher_internal") as mock_restore:
        import unittest.mock as mock
        mock_voucher = mock.MagicMock()
        mock_voucher.id = uuid.UUID(fake_id)
        mock_voucher.code = "RESTORED2"
        mock_voucher.status.value = "AVAILABLE"
        mock_restore.return_value = mock_voucher

        res = client.post(
            f"/api/v1/vouchers/{fake_id}/restore",
            headers={
                "X-Internal-Service": "true",
                "X-User-Roles": "ADMIN"
            }
        )
        assert res.status_code == 403
        data = res.json()
        assert data["success"] is False



# Sprint 5 messaging regression checks; no live database/broker required.

def _saga_command():
    return {
        "commandId": str(uuid.uuid4()), "eventType": "ApplyVoucherCommand",
        "eventVersion": 1, "occurredAt": datetime.now(timezone.utc).isoformat(),
        "producer": "booking-seat-service", "sagaId": str(uuid.uuid4()),
        "correlationId": str(uuid.uuid4()),
        "payload": {"bookingId": str(uuid.uuid4()), "userId": str(uuid.uuid4()),
                    "voucherCode": "SAGA20", "amountSnapshot": "1000000.00"},
    }


def _audit_collection():
    docs = []

    async def find_one(query):
        alternatives = query.get("$or", [query])
        return next((d for d in docs if any(all(d.get(k) == v for k, v in q.items()) for q in alternatives)), None)

    async def insert_one(doc):
        if any(d["_id"] == doc["_id"] for d in docs):
            raise DuplicateKeyError("Duplicate operation")
        docs.append(dict(doc))

    return SimpleNamespace(docs=docs, find_one=AsyncMock(side_effect=find_one), insert_one=AsyncMock(side_effect=insert_one))


def _voucher_for(command):
    return VoucherMember(
        id=uuid.uuid4(), voucher_id=uuid.uuid4(), code="SAGA20", discount_type=DiscountTypeEnum.PERCENT,
        discount_value=Decimal("20.00"), status=VoucherStatusEnum.AVAILABLE,
        owner_user_id=uuid.UUID(command["payload"]["userId"]),
        expires_at=datetime.now(timezone.utc) + timedelta(days=1),
    )


@pytest.mark.parametrize("amount, discount_type, value, expected", [
    ("1000000.00", "PERCENT", "20.00", ("200000.00", "800000.00")),
    ("0.00", "PERCENT", "20.00", ("0.00", "0.00")),
    ("0.00", "FIXED", "50000.00", ("0.00", "0.00")),
    ("100.00", "FIXED", "50000.00", ("100.00", "0.00")),
    ("1.01", "PERCENT", "50.00", ("0.50", "0.51")),
])
def test_saga_discount_boundaries(amount, discount_type, value, expected):
    voucher = _voucher_for(_saga_command())
    voucher.discount_type = DiscountTypeEnum(discount_type)
    voucher.discount_value = Decimal(value)
    result = VoucherService.calculate_discount(voucher, Decimal(amount))
    assert tuple(f"{v:.2f}" for v in result) == expected
    assert sum(result) == Decimal(amount)


@pytest.mark.parametrize("change", [
    {"eventVersion": 2}, {"eventVersion": True}, {"sagaId": "bad-uuid"},
    {"sagaId": None}, {"correlationId": None}, {"commandId": None},
    {"occurredAt": "2026-10-19T10:00:00"}, {"extra": "unexpected"},
])
def test_saga_rejects_invalid_envelopes(change):
    body = _saga_command()
    body.update(change)
    with pytest.raises(ValueError):
        EventEnvelope.model_validate(body)


@pytest.mark.parametrize("change", [
    {"userId": None}, {"bookingId": "bad-uuid"}, {"amountSnapshot": "-1.00"},
    {"amountSnapshot": "NaN"}, {"amountSnapshot": "10.001"},
    {"amountSnapshot": 100.0}, {"orderAmount": "100.00"}, {"voucherId": None},
])
def test_saga_rejects_invalid_payloads(change):
    payload = _saga_command()["payload"]
    payload.update(change)
    with pytest.raises(ValueError):
        ApplyVoucherCommandPayload.model_validate(payload)


@pytest.mark.asyncio
async def test_saga_apply_and_replay_keep_one_update_and_same_event():
    command = _saga_command()
    voucher = _voucher_for(command)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = voucher
    repo.update_member_voucher.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
    repo.update_member_voucher.assert_awaited_once()
    assert len(db["processed_commands"].docs) == len(db["voucher_audit_trail"].docs) == 1
    first, second = (call.args for call in publish.await_args_list)
    assert first == second
    assert first[0] == "loyalty.voucher_applied"
    event = first[1]
    assert event["payload"]["discountAmount"] == "200000.00"
    assert event["payload"]["finalAmount"] == "800000.00"
    assert event["sagaId"] == command["sagaId"]
    assert event["correlationId"] == command["correlationId"]
    assert event["causationId"] == command["commandId"]
    EventEnvelope.model_validate(event)


@pytest.mark.asyncio
async def test_saga_failed_replay_uses_failure_route_and_omits_null_voucher():
    command = _saga_command()
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = None
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
    for call in publish.await_args_list:
        route, event = call.args
        assert route == "loyalty.voucher_apply_failed"
        assert event["eventType"] == "VoucherApplyFailed"
        assert event["payload"]["code"] == "VOUCHER_NOT_FOUND"
        assert "voucherId" not in event["payload"]
    repo.update_member_voucher.assert_not_awaited()


@pytest.mark.asyncio
async def test_saga_publish_failure_is_recoverable_without_applying_twice():
    command = _saga_command()
    voucher = _voucher_for(command)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = voucher
    repo.update_member_voucher.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        publish.side_effect = [ConnectionError("Broker unavailable"), None]
        with pytest.raises(ConnectionError):
            await saga_handlers.handle_apply_voucher(command, AsyncMock())
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
    repo.update_member_voucher.assert_awaited_once()
    assert publish.await_args_list[0].args == publish.await_args_list[1].args


@pytest.mark.asyncio
async def test_saga_mongo_unavailable_does_not_apply_voucher():
    with (patch.object(saga_handlers, "get_mongo_db", return_value=None),
          patch.object(saga_handlers, "VoucherRepository") as repository):
        with pytest.raises(ConnectionError):
            await saga_handlers.handle_apply_voucher(_saga_command(), AsyncMock())
        repository.assert_not_called()


@pytest.mark.asyncio
async def test_saga_retry_rejects_changed_amount_snapshot():
    command = _saga_command()
    voucher = _voucher_for(command)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = voucher
    repo.update_member_voucher.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
        command["payload"]["amountSnapshot"] = "2000000.00"
        with pytest.raises(ValueError, match="amountSnapshot"):
            await saga_handlers.handle_apply_voucher(command, AsyncMock())
    publish.assert_awaited_once()
    repo.update_member_voucher.assert_awaited_once()


@pytest.mark.asyncio
async def test_apply_rejects_another_booking_and_checks_owner_on_retry():
    command = _saga_command()
    voucher = _voucher_for(command)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = voucher
    repo.update_member_voucher.return_value = voucher
    service = VoucherService(repo)
    booking_id = uuid.UUID(command["payload"]["bookingId"])
    user_id = uuid.UUID(command["payload"]["userId"])
    await service.apply_voucher_for_booking(booking_id, user_id, voucher_code=voucher.code)
    assert await service.apply_voucher_for_booking(booking_id, user_id, voucher_code=voucher.code) is voucher
    with pytest.raises(VoucherApplicationError) as wrong_booking:
        await service.apply_voucher_for_booking(uuid.uuid4(), user_id, voucher_code=voucher.code)
    assert wrong_booking.value.code == "VOUCHER_ALREADY_USED"
    with pytest.raises(VoucherApplicationError) as wrong_owner:
        await service.apply_voucher_for_booking(booking_id, uuid.uuid4(), voucher_code=voucher.code)
    assert wrong_owner.value.code == "VOUCHER_NOT_ELIGIBLE"
    repo.update_member_voucher.assert_awaited_once()


@pytest.mark.asyncio
async def test_publisher_never_swallows_failure():
    manager = RabbitMQManager()
    with pytest.raises(ConnectionError):
        await manager.publish_event("loyalty.voucher_applied", {})
    manager._is_connected = True
    manager.events_exchange = AsyncMock()
    manager.events_exchange.publish.side_effect = ConnectionError("Simulated publish failure")
    with pytest.raises(ConnectionError):
        await manager.publish_event("loyalty.voucher_applied", {"eventId": str(uuid.uuid4())})
    assert manager.events_exchange.publish.await_args.kwargs["mandatory"] is True
    manager.events_exchange.publish.side_effect = None
    manager.events_exchange.publish.return_value = False
    with pytest.raises(ConnectionError):
        await manager.publish_event("loyalty.voucher_applied", {})


@pytest.mark.asyncio
@pytest.mark.parametrize("succeeds", [True, False])
async def test_command_ack_only_after_successful_handler(succeeds):
    import json
    message = SimpleNamespace(body=json.dumps(_saga_command()).encode(),
                              routing_key="loyalty.command.apply_voucher", ack=AsyncMock(), reject=AsyncMock())
    session_context = AsyncMock()
    with (patch.object(consumer, "AsyncSessionLocal", return_value=session_context),
          patch.object(consumer, "handle_apply_voucher", new_callable=AsyncMock) as handle,
          patch.object(consumer.asyncio, "sleep", new_callable=AsyncMock)):
        handle.side_effect = [ConnectionError("Transient error"), None] if succeeds else ConnectionError("Unavailable")
        await consumer.process_command_message(message)
    if succeeds:
        assert handle.await_count == 2
        message.ack.assert_awaited_once()
        message.reject.assert_not_awaited()
    else:
        assert handle.await_count == consumer.settings.RABBITMQ_COMMAND_ATTEMPTS
        message.ack.assert_not_awaited()
        message.reject.assert_awaited_once_with(requeue=False)


@pytest.mark.asyncio
async def test_invalid_command_never_opens_database_session():
    import json
    body = _saga_command()
    del body["payload"]["userId"]
    message = SimpleNamespace(body=json.dumps(body).encode(), routing_key="loyalty.command.apply_voucher",
                              ack=AsyncMock(), reject=AsyncMock())
    with patch.object(consumer, "AsyncSessionLocal") as session:
        await consumer.process_command_message(message)
        session.assert_not_called()
    message.ack.assert_not_awaited()
    message.reject.assert_awaited_once_with(requeue=False)


@pytest.mark.asyncio
async def test_consumer_registers_existing_queues_and_can_be_cancelled():
    channel = AsyncMock()
    queue = AsyncMock()
    channel.declare_queue.return_value = queue
    with (patch.object(consumer.rabbitmq_manager, "_is_connected", True),
          patch.object(consumer.rabbitmq_manager, "channel", channel)):
        task = asyncio.create_task(consumer.start_consumers())
        await asyncio.sleep(0)
        assert [call.args[0] for call in channel.declare_queue.await_args_list] == ["loyalty.commands.queue", "loyalty.events.queue"]
        assert queue.consume.await_count == 2
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task


@pytest.mark.asyncio
@pytest.mark.parametrize("problem", ["expired", "cancelled", "wrong_owner"])
async def test_saga_business_failure_never_updates_voucher(problem):
    command = _saga_command()
    voucher = _voucher_for(command)
    if problem == "expired":
        voucher.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    elif problem == "cancelled":
        voucher.status = VoucherStatusEnum.CANCELLED
    else:
        voucher.owner_user_id = uuid.uuid4()
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
    repo.update_member_voucher.assert_not_awaited()
    assert publish.await_args.args[0] == "loyalty.voucher_apply_failed"
    assert not db["voucher_audit_trail"].docs


@pytest.mark.asyncio
async def test_loyalty_shutdown_cancels_consumer_before_closing_connections():
    from app import main
    started, stopped = asyncio.Event(), asyncio.Event()

    async def worker():
        started.set()
        try:
            await asyncio.Future()
        finally:
            stopped.set()

    with (patch.object(main, "connect_to_mongo", new_callable=AsyncMock),
          patch.object(main.rabbitmq_manager, "connect", new_callable=AsyncMock),
          patch.object(main, "start_consumers", side_effect=worker),
          patch.object(main.rabbitmq_manager, "close", new_callable=AsyncMock) as close_broker,
          patch.object(main, "close_mongo_connection", new_callable=AsyncMock) as close_mongo):
        async with main.lifespan(main.app):
            await started.wait()
        assert stopped.is_set()
        close_broker.assert_awaited_once()
        close_mongo.assert_awaited_once()


@pytest.mark.asyncio
async def test_saga_audit_retry_after_commit_does_not_update_voucher_twice():
    command = _saga_command()
    voucher = _voucher_for(command)
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.return_value = voucher
    repo.update_member_voucher.return_value = voucher
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    real_insert = db["voucher_audit_trail"].insert_one.side_effect
    calls = 0

    async def transient_insert(doc):
        nonlocal calls
        calls += 1
        if calls == 1:
            raise AutoReconnect("Simulated audit outage after PostgreSQL commit")
        return await real_insert(doc)

    db["voucher_audit_trail"].insert_one.side_effect = transient_insert
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        with pytest.raises(AutoReconnect):
            await saga_handlers.handle_apply_voucher(command, AsyncMock())
        publish.assert_not_awaited()
        await saga_handlers.handle_apply_voucher(command, AsyncMock())
    repo.update_member_voucher.assert_awaited_once()
    publish.assert_awaited_once()
    assert len(db["voucher_audit_trail"].docs) == 1


@pytest.mark.asyncio
async def test_saga_database_error_never_publishes_success():
    command = _saga_command()
    repo = AsyncMock(spec=VoucherRepository)
    repo.get_member_voucher_by_code_for_update.side_effect = ConnectionError("PostgreSQL unavailable")
    db = {"processed_commands": _audit_collection(), "voucher_audit_trail": _audit_collection()}
    with (patch.object(saga_handlers, "VoucherRepository", return_value=repo),
          patch.object(saga_handlers, "get_mongo_db", return_value=db),
          patch.object(saga_handlers.rabbitmq_manager, "publish_event", new_callable=AsyncMock) as publish):
        with pytest.raises(ConnectionError):
            await saga_handlers.handle_apply_voucher(command, AsyncMock())
    repo.update_member_voucher.assert_not_awaited()
    publish.assert_not_awaited()
    assert not db["processed_commands"].docs


@pytest.mark.asyncio
async def test_command_cache_prioritizes_exact_command_over_operation_key():
    collection = _audit_collection()
    collection.docs.extend([
        {"_id": "other", "commandId": "other", "operationKey": "same-operation",
         "cachedEvent": {"eventType": "VoucherApplyFailed"}},
        {"_id": "original", "commandId": "original", "operationKey": "same-operation",
         "cachedEvent": {"eventType": "VoucherApplied"}},
    ])
    with patch.object(saga_handlers, "get_mongo_db", return_value={"processed_commands": collection}):
        event = await saga_handlers.check_command_idempotency("original", "same-operation")
    assert event["eventType"] == "VoucherApplied"


@pytest.mark.asyncio
async def test_rabbitmq_connection_failure_is_propagated_and_state_is_cleared():
    manager = RabbitMQManager()
    with patch("app.messaging.connection.aio_pika.connect_robust", new_callable=AsyncMock,
               side_effect=OSError("broker unavailable")):
        with pytest.raises(ConnectionError, match="Cannot initialize Loyalty Saga") as error:
            await manager.connect()
    assert isinstance(error.value.__cause__, OSError)
    assert not manager._is_connected
    assert manager.connection is manager.channel is manager.events_exchange is manager.commands_exchange is None


@pytest.mark.asyncio
async def test_partial_rabbitmq_initialization_failure_closes_connection():
    manager = RabbitMQManager()
    connection, channel = AsyncMock(), AsyncMock()
    connection.is_closed = False
    connection.channel.return_value = channel
    channel.declare_exchange.side_effect = RuntimeError("topology mismatch")
    with patch("app.messaging.connection.aio_pika.connect_robust", return_value=connection):
        with pytest.raises(ConnectionError):
            await manager.connect()
    connection.close.assert_awaited_once()
    assert not manager._is_connected
    assert manager.connection is manager.channel is None


@pytest.mark.asyncio
async def test_loyalty_startup_failure_closes_mongo_without_starting_consumer():
    from app import main
    with (patch.object(main, "connect_to_mongo", new_callable=AsyncMock),
          patch.object(main.rabbitmq_manager, "connect", new_callable=AsyncMock,
                       side_effect=ConnectionError("broker unavailable")),
          patch.object(main, "start_consumers", new_callable=AsyncMock) as start,
          patch.object(main.rabbitmq_manager, "close", new_callable=AsyncMock) as close_broker,
          patch.object(main, "close_mongo_connection", new_callable=AsyncMock) as close_mongo):
        with pytest.raises(ConnectionError):
            async with main.lifespan(main.app):
                pytest.fail("Application must not start after RabbitMQ connection failure")
    start.assert_not_called()
    close_broker.assert_awaited_once()
    close_mongo.assert_awaited_once()


def test_anonymous_redeem_and_forged_admin_headers_are_rejected():
    from app.main import app
    api=TestClient(app)
    response=api.post(f"/api/v1/vouchers/{uuid.uuid4()}/redeem",json={"points":1},
                      headers={"X-User-Id":str(uuid.uuid4()),"X-User-Roles":"ADMIN"})
    assert response.status_code==401
    assert response.json()["error"]["code"]=="AUTHENTICATION_REQUIRED"


@pytest.mark.asyncio
@pytest.mark.parametrize("caller",[None,uuid.uuid4()])
async def test_personalized_voucher_validation_requires_matching_owner(caller):
    voucher=SimpleNamespace(id=uuid.uuid4(),code="PRIVATE",status=VoucherStatusEnum.AVAILABLE,
                            owner_user_id=uuid.uuid4(),expires_at=datetime.now(timezone.utc)+timedelta(days=1))
    repository = AsyncMock(spec=VoucherRepository)
    repository.get_member_voucher_by_code.return_value = voucher
    with pytest.raises(HTTPException) as error:
        await VoucherService(repository).validate_voucher(SimpleNamespace(code="PRIVATE"), caller)
    assert error.value.status_code == 422


@pytest.mark.asyncio
async def test_expired_voucher_with_positive_timezone_offset_is_rejected():
    voucher = SimpleNamespace(status=VoucherStatusEnum.AVAILABLE, owner_user_id=None,
                              expires_at=(datetime.now(timezone.utc) - timedelta(hours=1)).astimezone(timezone(timedelta(hours=7))))
    repository = AsyncMock(spec=VoucherRepository)
    repository.get_member_voucher_by_code.return_value = voucher
    from fastapi import HTTPException
    with pytest.raises(HTTPException, match="expired"):
        await VoucherService(repository).validate_voucher(SimpleNamespace(code="OLD"), None)


@pytest.mark.asyncio
async def test_validate_voucher_previews_discount_for_order_amount():
    owner_id = uuid.uuid4()
    voucher = SimpleNamespace(
        id=uuid.uuid4(), code="WELCOME10", status=VoucherStatusEnum.AVAILABLE,
        owner_user_id=owner_id, expires_at=datetime.now(timezone.utc) + timedelta(days=1),
        discount_type=DiscountTypeEnum.PERCENT, discount_value=Decimal("10.00"),
    )
    repository = AsyncMock(spec=VoucherRepository)
    repository.get_member_voucher_by_code.return_value = voucher

    preview = await VoucherService(repository).validate_voucher(
        SimpleNamespace(code="WELCOME10", order_amount=Decimal("1000000.00")), owner_id
    )

    assert preview.discount_amount == Decimal("100000.00")
    assert preview.final_estimated_amount == Decimal("900000.00")
    repository.get_member_voucher_by_code.assert_awaited_once_with("WELCOME10", owner_id)


@pytest.mark.parametrize("method,path,body", [
    ("POST", "/api/v1/vouchers/validate", {"code": "WELCOME10", "bookingId": str(uuid.uuid4()), "orderAmount": "1000000.00"}),
    ("GET", "/api/v1/vouchers", None),
    ("GET", f"/api/v1/vouchers/{uuid.uuid4()}", None),
])
def test_voucher_endpoints_require_bearer_and_reject_forged_headers(method, path, body):
    from app.main import app
    api = TestClient(app)
    forged_headers = {"X-User-Id": str(uuid.uuid4()), "X-User-Roles": "ADMIN"}
    response = api.request(method, path, json=body, headers=forged_headers)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "AUTHENTICATION_REQUIRED"


@pytest.mark.asyncio
async def test_voucher_detail_enforces_owner_or_admin_when_owned():
    owner_id = uuid.uuid4()
    other_id = uuid.uuid4()
    owned_voucher = SimpleNamespace(id=uuid.uuid4(), owner_user_id=owner_id)
    repository = AsyncMock(spec=VoucherRepository)
    repository.get_member_voucher_by_id.return_value = owned_voucher
    repository.get_by_id.return_value = None
    service = VoucherService(repository)

    assert await service.get_voucher_by_id(owned_voucher.id, current_user_id=owner_id, is_admin=False) is owned_voucher
    assert await service.get_voucher_by_id(owned_voucher.id, current_user_id=other_id, is_admin=True) is owned_voucher
    with pytest.raises(HTTPException) as err:
        await service.get_voucher_by_id(owned_voucher.id, current_user_id=other_id, is_admin=False)
    assert err.value.status_code == 403
