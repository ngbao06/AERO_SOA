import uuid
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.models.postgres_models import VoucherStatusEnum
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.repositories.mongo.loyalty_history_repository import LoyaltyHistoryRepository
from app.services.loyalty_service import LoyaltyService
from app.schemas.loyalty import LoyaltyAdjustmentRequest, AdjustmentTypeEnum
from app.messaging.connection import rabbitmq_manager
from app.core.database import get_mongo_db
from pymongo.errors import DuplicateKeyError
from app.schemas.envelope import EventEnvelope
from app.schemas.voucher import ApplyVoucherCommandPayload
from app.services.voucher_service import VoucherApplicationError, VoucherService

logger = logging.getLogger("loyalty.saga_handlers")

def build_event_envelope(
    event_type: str, payload: Dict[str, Any], saga_id=None,
    correlation_id=None, causation_id=None,
) -> Dict[str, Any]:
    if not saga_id or not correlation_id or not causation_id:
        raise ValueError("Saga events require sagaId, correlationId and causationId")
    envelope = {
        "eventId": str(uuid.uuid5(UUID(str(causation_id)), event_type)),
        "eventType": event_type,
        "eventVersion": 1,
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        "producer": "loyalty-voucher-service",
        "sagaId": str(saga_id),
        "correlationId": str(correlation_id),
        "causationId": str(causation_id),
        "payload": payload,
    }
    return EventEnvelope.model_validate(envelope).model_dump(mode="json", exclude_none=True)


async def publish_result(event: Dict[str, Any]) -> None:
    routes = {
        "VoucherApplied": "loyalty.voucher_applied",
        "VoucherApplyFailed": "loyalty.voucher_apply_failed",
        "VoucherRestored": "loyalty.voucher_restored",
        "VoucherRestoreFailed": "loyalty.voucher_restore_failed",
    }
    await rabbitmq_manager.publish_event(routes[event["eventType"]], event)


async def check_command_idempotency(command_id, operation_key):
    if not command_id and not operation_key:
        return None
    db = get_mongo_db()
    if db is None:
        raise ConnectionError("MongoDB is unavailable for command idempotency")
    if command_id:
        existing = await db["processed_commands"].find_one({"commandId": str(command_id)})
        if existing:
            return existing.get("cachedEvent")
    existing = await db["processed_commands"].find_one({"operationKey": str(operation_key)}) if operation_key else None
    return existing.get("cachedEvent") if existing else None


async def save_processed_command(command_id, operation_key, event_type, cached_event):
    db = get_mongo_db()
    if db is None:
        raise ConnectionError("MongoDB is unavailable for command idempotency")
    identity = str(command_id or operation_key)
    doc = {
        "_id": identity,
        "eventType": event_type,
        "cachedEvent": cached_event,
        "processedAt": datetime.now(timezone.utc),
    }
    if command_id:
        doc["commandId"] = str(command_id)
    if operation_key:
        doc["operationKey"] = str(operation_key)
    try:
        await db["processed_commands"].insert_one(doc)
    except DuplicateKeyError:
        previous = await db["processed_commands"].find_one({"_id": identity})
        previous_event = previous["cachedEvent"]
        for key in ("eventType", "sagaId", "payload"):
            if previous_event.get(key) != cached_event.get(key):
                raise ValueError("Command identity was reused with a different result")
        return previous_event
    return cached_event


async def log_voucher_audit(
    voucher_id, booking_id, action, status, saga_id=None,
    operation_key=None, details=None,
):
    db = get_mongo_db()
    if db is None:
        raise ConnectionError("MongoDB is unavailable for voucher audit")
    identity = str(uuid.uuid5(
        uuid.NAMESPACE_URL, f"{saga_id}:{voucher_id}:{booking_id}:{action}"
    ))
    doc = {
        "_id": identity,
        "voucherId": str(voucher_id) if voucher_id else None,
        "bookingId": str(booking_id) if booking_id else None,
        "action": action,
        "status": status,
        "sagaId": str(saga_id) if saga_id else None,
        "operationKey": operation_key,
        "details": details or {},
        "timestamp": datetime.now(timezone.utc),
    }
    try:
        await db["voucher_audit_trail"].insert_one(doc)
    except DuplicateKeyError:
        pass  # Existing immutable audit for this Saga operation.


async def handle_apply_voucher(envelope: Dict[str, Any], session: AsyncSession) -> None:
    message = EventEnvelope.model_validate(envelope)
    if message.eventType != "ApplyVoucherCommand":
        raise ValueError("Expected ApplyVoucherCommand")
    payload = ApplyVoucherCommandPayload.model_validate(message.payload)
    command_id = message.commandId or message.eventId
    operation_key = f"{message.sagaId}:{payload.voucherId}:APPLY" if payload.voucherId else None
    cached = await check_command_idempotency(command_id, operation_key)
    if cached:
        cached_payload = cached["payload"]
        if cached["sagaId"] != str(message.sagaId) or cached_payload["bookingId"] != str(payload.bookingId):
            raise ValueError("Command identity was reused for another Saga or booking")
        if payload.voucherId and cached_payload.get("voucherId") != str(payload.voucherId):
            raise ValueError("Command identity was reused for another voucher")
        if cached["eventType"] == "VoucherApplied":
            original_amount = Decimal(cached_payload["discountAmount"]) + Decimal(cached_payload["finalAmount"])
            if original_amount != Decimal(payload.amountSnapshot):
                raise ValueError("Command identity was reused with another amountSnapshot")
        elif cached["eventType"] != "VoucherApplyFailed":
            raise ValueError("Cached result does not belong to ApplyVoucherCommand")
        await publish_result(cached)
        return

    service = VoucherService(VoucherRepository(session))
    try:
        voucher = await service.apply_voucher_for_booking(
            payload.bookingId, payload.userId,
            voucher_code=payload.voucherCode, voucher_id=payload.voucherId,
        )
    except VoucherApplicationError as error:
        await session.rollback()
        failed_payload = {
            "bookingId": str(payload.bookingId),
            "code": error.code,
            "reason": str(error.detail),
        }
        if error.voucher_id or payload.voucherId:
            failed_payload["voucherId"] = str(error.voucher_id or payload.voucherId)
        event = build_event_envelope(
            "VoucherApplyFailed", failed_payload,
            message.sagaId, message.correlationId, command_id,
        )
    else:
        discount, final_amount = service.calculate_discount(voucher, Decimal(payload.amountSnapshot))
        await session.commit()  # Release the row lock on an idempotent retry too.
        operation_key = f"{message.sagaId}:{voucher.id}:APPLY"
        await log_voucher_audit(
            voucher.id, payload.bookingId, "APPLIED", "USED",
            saga_id=message.sagaId, operation_key=operation_key,
            details={"discountAmount": f"{discount:.2f}", "finalAmount": f"{final_amount:.2f}"},
        )
        event = build_event_envelope(
            "VoucherApplied",
            {"bookingId": str(payload.bookingId), "voucherId": str(voucher.id),
             "discountAmount": f"{discount:.2f}", "finalAmount": f"{final_amount:.2f}"},
            message.sagaId, message.correlationId, command_id,
        )
    # ponytail: PostgreSQL and MongoDB are separate commits. A transactional
    # Inbox/Outbox is still required for crash-safe delivery; failed commands
    # remain unacknowledged until retry or are retained in the configured DLQ.
    event = await save_processed_command(command_id, operation_key, event["eventType"], event)
    await publish_result(event)


async def handle_restore_voucher(envelope: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Compensation: RestoreVoucherCommand
    Requires bookingId, voucherId, operationKey per saga-messages.json.
    Applies row-level lock, verifies booking ownership, adheres to Database_Design.md:941
    (USED -> AVAILABLE only if still valid; if expired -> EXPIRED), and publishes response event.
    """
    command_id = envelope.get("commandId") or envelope.get("eventId")
    saga_id = envelope.get("sagaId")
    correlation_id = envelope.get("correlationId")
    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope

    booking_id_raw = payload.get("bookingId")
    voucher_id_raw = payload.get("voucherId")
    operation_key = payload.get("operationKey")

    if not voucher_id_raw:
        logger.warning("RestoreVoucherCommand missing voucherId.")
        return

    voucher_id = UUID(voucher_id_raw)
    booking_id = UUID(booking_id_raw) if booking_id_raw else None

    # Check MongoDB command identity idempotency
    cached = await check_command_idempotency(command_id, operation_key)
    if cached:
        logger.info(f"Restore command {command_id} / operation {operation_key} already processed. Re-publishing cached event.")
        await publish_result(cached)
        return

    voucher_repo = VoucherRepository(session)

    # Row-level lock
    voucher = await voucher_repo.get_by_id_for_update(voucher_id)
    if not voucher:
        logger.warning(f"Voucher {voucher_id} not found for restoration.")
        failed_event = build_event_envelope(
            event_type="VoucherRestoreFailed",
            payload={
                "bookingId": str(booking_id) if booking_id else None,
                "voucherId": str(voucher_id),
                "code": "VOUCHER_NOT_FOUND",
                "reason": f"Voucher {voucher_id} not found"
            },
            saga_id=saga_id,
            correlation_id=correlation_id,
            causation_id=command_id
        )
        await save_processed_command(command_id, operation_key, "VoucherRestoreFailed", failed_event)
        await rabbitmq_manager.publish_event("loyalty.voucher_restore_failed", failed_event)
        return

    # Idempotent: if already restored
    if voucher.status in (VoucherStatusEnum.AVAILABLE, VoucherStatusEnum.EXPIRED):
        if booking_id is None or voucher.used_by_booking_id is None or voucher.used_by_booking_id == booking_id:
            logger.info(f"Voucher {voucher_id} already restored, skipping (idempotent).")
            restored_event = build_event_envelope(
                event_type="VoucherRestored",
                payload={
                    "bookingId": str(booking_id) if booking_id else None,
                    "voucherId": str(voucher.id),
                    "status": voucher.status.value
                },
                saga_id=saga_id,
                correlation_id=correlation_id,
                causation_id=command_id
            )
            await save_processed_command(command_id, operation_key, "VoucherRestored", restored_event)
            await rabbitmq_manager.publish_event("loyalty.voucher_restored", restored_event)
            return

    # Verify lock ownership
    if booking_id and voucher.used_by_booking_id and voucher.used_by_booking_id != booking_id:
        logger.warning(f"Voucher {voucher_id} is locked by {voucher.used_by_booking_id}, mismatch with restore booking {booking_id}.")
        failed_event = build_event_envelope(
            event_type="VoucherRestoreFailed",
            payload={
                "bookingId": str(booking_id) if booking_id else None,
                "voucherId": str(voucher.id),
                "code": "VOUCHER_NOT_ELIGIBLE",
                "reason": f"Voucher is locked by booking {voucher.used_by_booking_id}"
            },
            saga_id=saga_id,
            correlation_id=correlation_id,
            causation_id=command_id
        )
        await save_processed_command(command_id, operation_key, "VoucherRestoreFailed", failed_event)
        await rabbitmq_manager.publish_event("loyalty.voucher_restore_failed", failed_event)
        return

    now = datetime.now(timezone.utc)
    expires_at = voucher.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    # Compensation Transition: ONLY AVAILABLE if still valid; if expired -> EXPIRED
    if expires_at > now:
        voucher.status = VoucherStatusEnum.AVAILABLE
        voucher.used_by_booking_id = None
        voucher.used_at = None
    else:
        voucher.status = VoucherStatusEnum.EXPIRED
        voucher.used_by_booking_id = None
        voucher.used_at = None

    await voucher_repo.update(voucher)
    await session.commit()
    logger.info(f"Voucher {voucher_id} restored to {voucher.status.value} for saga {saga_id}")

    # Log to MongoDB audit trail
    await log_voucher_audit(
        voucher_id=voucher.id,
        booking_id=booking_id,
        action="RESTORED",
        status=voucher.status.value,
        saga_id=saga_id,
        operation_key=operation_key
    )

    restored_event = build_event_envelope(
        event_type="VoucherRestored",
        payload={
            "bookingId": str(booking_id) if booking_id else None,
            "voucherId": str(voucher.id),
            "status": voucher.status.value
        },
        saga_id=saga_id,
        correlation_id=correlation_id,
        causation_id=command_id
    )
    await save_processed_command(command_id, operation_key, "VoucherRestored", restored_event)
    await rabbitmq_manager.publish_event("loyalty.voucher_restored", restored_event)

async def handle_award_points(envelope: Dict[str, Any], session: AsyncSession) -> None:
    from hashlib import sha256
    import json
    from app.schemas.loyalty import AwardPointsCommandPayload

    message = EventEnvelope.model_validate(envelope)
    payload = AwardPointsCommandPayload.model_validate(message.payload)
    command_id = message.commandId or message.eventId
    operation_key = f"AWARD:{payload.ticketId}"
    fingerprint = sha256(json.dumps({"sagaId": str(message.sagaId),
                                    "payload": payload.model_dump(mode="json")},
                                   sort_keys=True).encode()).hexdigest()
    member_repo = LoyaltyMemberRepository(session)
    receipt, created = await member_repo.reserve_command_receipt(command_id, operation_key, fingerprint)
    if created:
        service = LoyaltyService(member_repo, TierRuleRepository(session), VoucherRepository(session),
                                 LoyaltyHistoryRepository())
        if payload.points:
            request = LoyaltyAdjustmentRequest(type=AdjustmentTypeEnum.EARN, points=payload.points,
                                               reason=f"Points awarded for ticket {payload.ticketId}",
                                               referenceId=payload.flightId)
            member = await service.adjust_points(payload.userId, request, auto_commit=False)
        else:
            member = await service.get_or_create_member_for_update(payload.userId)
        receipt.result_event = build_event_envelope(
            "PointsAwarded", {"flightId": str(payload.flightId), "ticketId": str(payload.ticketId),
                              "userId": str(payload.userId), "points": payload.points,
                              "balanceAfter": member.points_balance},
            message.sagaId, message.correlationId, command_id,
        )
        receipt.audit_payload = {
            "user_id": str(payload.userId), "transaction_type": "EARN",
            "points_change": payload.points, "balance_after": member.points_balance,
            "description": f"Points awarded for ticket {payload.ticketId}",
            "metadata": {"flight_id": str(payload.flightId), "ticket_id": str(payload.ticketId),
                         "reference_event_id": str(payload.referenceEventId)},
            "identity": f"award:{receipt.command_id}",
        }
        await session.commit()  # Receipt and balance commit in the same transaction.
    else:
        await session.commit()  # Release the replay lock before external I/O.
    await LoyaltyHistoryRepository().log_transaction(**receipt.audit_payload)
    event = await save_processed_command(receipt.command_id, operation_key, "PointsAwarded", receipt.result_event)
    await rabbitmq_manager.publish_event("loyalty.points_awarded", event)

async def handle_flight_completed(envelope: Dict[str, Any], session: AsyncSession) -> None:
    from app.schemas.loyalty import FlightCompletedPayload

    message = EventEnvelope.model_validate(envelope)
    payload = FlightCompletedPayload.model_validate(message.payload)
    if message.eventType != "FlightCompleted" or message.eventId is None:
        raise ValueError("Expected a FlightCompleted event with eventId")
    db = get_mongo_db()
    if db is None:
        raise ConnectionError("MongoDB is unavailable for pending flight events")
    doc = {
        "_id": str(message.eventId), "flight_id": str(payload.flightId),
        "completed_at": payload.completedAt, "state": "AWAITING_TICKET_DATA",
        "envelope": message.model_dump(mode="json", exclude_none=True),
        "received_at": datetime.now(timezone.utc),
    }
    try:
        await db["loyalty_flight_events"].insert_one(doc)
    except DuplicateKeyError:
        previous = await db["loyalty_flight_events"].find_one({"_id": doc["_id"]})
        if previous["envelope"] != doc["envelope"]:
            raise ValueError("Flight event identity was reused with different data")
    logger.info("FlightCompleted %s persisted pending ticket/mileage contract", message.eventId)
