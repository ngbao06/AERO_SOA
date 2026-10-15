import uuid
import logging
from datetime import datetime
from decimal import Decimal
from typing import Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.models.postgres_models import Voucher, VoucherStatusEnum, DiscountTypeEnum
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.repositories.mongo.loyalty_history_repository import LoyaltyHistoryRepository
from app.services.loyalty_service import LoyaltyService
from app.schemas.loyalty import LoyaltyAdjustmentRequest, AdjustmentTypeEnum
from app.messaging.connection import rabbitmq_manager
from app.core.database import get_mongo_db

logger = logging.getLogger("loyalty.saga_handlers")

def build_event_envelope(
    event_type: str,
    payload: Dict[str, Any],
    saga_id: Optional[Any] = None,
    correlation_id: Optional[Any] = None,
    causation_id: Optional[Any] = None
) -> Dict[str, Any]:
    """
    Constructs a schema-compliant Saga Envelope adhering to shared/contracts/events/saga-messages.json.
    """
    env = {
        "eventId": str(uuid.uuid4()),
        "eventType": event_type,
        "eventVersion": 1,
        "occurredAt": datetime.utcnow().isoformat() + "Z",
        "producer": "loyalty-voucher-service",
        "sagaId": str(saga_id) if saga_id else str(uuid.uuid4()),
        "correlationId": str(correlation_id) if correlation_id else str(uuid.uuid4()),
        "payload": payload
    }
    if causation_id:
        env["causationId"] = str(causation_id)
    return env

async def check_command_idempotency(command_id: Optional[Any], operation_key: Optional[str]) -> Optional[Dict[str, Any]]:
    """
    Queries MongoDB for previously completed command / operation key to guarantee idempotent execution.
    """
    if not command_id and not operation_key:
        return None
    try:
        db = get_mongo_db()
        if db is not None:
            query = []
            if command_id:
                query.append({"commandId": str(command_id)})
            if operation_key:
                query.append({"operationKey": str(operation_key)})
            existing = await db["processed_commands"].find_one({"$or": query})
            if existing and "cachedEvent" in existing:
                return existing["cachedEvent"]
    except Exception as e:
        logger.warning(f"Failed to check command idempotency in Mongo: {e}")
    return None

async def save_processed_command(
    command_id: Optional[Any],
    operation_key: Optional[str],
    event_type: str,
    cached_event: Dict[str, Any]
) -> None:
    """
    Records completed command identity and resulting event into MongoDB.
    """
    if not command_id and not operation_key:
        return
    try:
        db = get_mongo_db()
        if db is not None:
            doc = {
                "eventType": event_type,
                "cachedEvent": cached_event,
                "processedAt": datetime.utcnow()
            }
            if command_id:
                doc["commandId"] = str(command_id)
            if operation_key:
                doc["operationKey"] = str(operation_key)
            await db["processed_commands"].insert_one(doc)
    except Exception as e:
        logger.warning(f"Failed to record processed command in Mongo: {e}")

async def log_voucher_audit(
    voucher_id: Optional[UUID],
    booking_id: Optional[UUID],
    action: str,
    status: str,
    saga_id: Optional[Any] = None,
    operation_key: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """
    Records voucher lifecycle transition (Created -> Used/Locked -> Restored) in MongoDB audit trail.
    """
    try:
        db = get_mongo_db()
        if db is not None:
            audit_doc = {
                "voucherId": str(voucher_id) if voucher_id else None,
                "bookingId": str(booking_id) if booking_id else None,
                "action": action,
                "status": status,
                "sagaId": str(saga_id) if saga_id else None,
                "operationKey": operation_key,
                "details": details or {},
                "timestamp": datetime.utcnow()
            }
            await db["voucher_audit_trail"].insert_one(audit_doc)
    except Exception as e:
        logger.warning(f"Failed to record voucher audit trail in Mongo: {e}")

async def handle_apply_voucher(envelope: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Step: ApplyVoucherCommand
    Adheres strictly to shared/contracts/events/saga-messages.json schema.
    Uses PostgreSQL row-level lock (with_for_update) and idempotency check.
    """
    command_id = envelope.get("commandId") or envelope.get("eventId")
    saga_id = envelope.get("sagaId")
    correlation_id = envelope.get("correlationId")

    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope
    booking_id_raw = payload.get("bookingId")
    user_id_raw = payload.get("userId")
    voucher_code = payload.get("voucherCode")
    voucher_id_raw = payload.get("voucherId")
    operation_key = payload.get("operationKey")

    # Authoritative amount snapshot (from Booking Service / Saga orchestrator)
    amount_snapshot_raw = payload.get("amountSnapshot") or payload.get("orderAmount", "0.00")
    order_amount = Decimal(str(amount_snapshot_raw))
    booking_id = UUID(booking_id_raw) if booking_id_raw else None
    user_id = UUID(user_id_raw) if user_id_raw else None
    voucher_id = UUID(voucher_id_raw) if voucher_id_raw else None

    # Check MongoDB command identity idempotency
    cached = await check_command_idempotency(command_id, operation_key)
    if cached:
        logger.info(f"Apply command {command_id} / operation {operation_key} already processed. Re-publishing cached event.")
        await rabbitmq_manager.publish_event("loyalty.voucher_applied", cached)
        return

    voucher_repo = VoucherRepository(session)

    # 1. Row-level Lock (with_for_update)
    if voucher_code:
        voucher = await voucher_repo.get_by_code_for_update(voucher_code)
    elif voucher_id:
        voucher = await voucher_repo.get_by_id_for_update(voucher_id)
    else:
        voucher = None

    # 2. Idempotency Check (Retry): if already applied for this exact booking
    if voucher and voucher.status == VoucherStatusEnum.USED and voucher.used_by_booking_id == booking_id:
        if voucher.discount_type == DiscountTypeEnum.PERCENT:
            discount = order_amount * (voucher.discount_value / Decimal("100.00")) if order_amount > 0 else voucher.discount_value
        else:
            discount = min(voucher.discount_value, order_amount) if order_amount > 0 else voucher.discount_value
        final_amount = max(Decimal("0.00"), order_amount - discount)

        success_event = build_event_envelope(
            event_type="VoucherApplied",
            payload={
                "bookingId": str(booking_id),
                "voucherId": str(voucher.id),
                "discountAmount": f"{discount:.2f}",
                "finalAmount": f"{final_amount:.2f}"
            },
            saga_id=saga_id,
            correlation_id=correlation_id,
            causation_id=command_id
        )
        await save_processed_command(command_id, operation_key, "VoucherApplied", success_event)
        await rabbitmq_manager.publish_event("loyalty.voucher_applied", success_event)
        logger.info(f"Voucher {voucher.code} idempotent re-application for booking {booking_id}")
        return

    # 3. Eligibility Validation
    now = datetime.utcnow()
    fail_code = None
    reason = None

    if not voucher:
        fail_code = "VOUCHER_NOT_FOUND"
        reason = f"Voucher '{voucher_code or voucher_id}' does not exist"
    elif voucher.status == VoucherStatusEnum.USED:
        fail_code = "VOUCHER_ALREADY_USED"
        reason = "Voucher has already been used by another booking"
    elif voucher.status != VoucherStatusEnum.AVAILABLE:
        fail_code = "VOUCHER_NOT_ELIGIBLE"
        reason = f"Voucher is not eligible. Status: {voucher.status.value}"
    elif (voucher.expires_at.replace(tzinfo=None) if voucher.expires_at.tzinfo else voucher.expires_at) <= now:
        fail_code = "VOUCHER_EXPIRED"
        reason = "Voucher has expired"
    elif voucher.owner_user_id and user_id and voucher.owner_user_id != user_id:
        fail_code = "VOUCHER_NOT_ELIGIBLE"
        reason = "Voucher does not belong to the requesting user"

    if fail_code:
        failed_event = build_event_envelope(
            event_type="VoucherApplyFailed",
            payload={
                "bookingId": str(booking_id) if booking_id else None,
                "voucherId": str(voucher.id) if voucher else None,
                "code": fail_code,
                "reason": reason
            },
            saga_id=saga_id,
            correlation_id=correlation_id,
            causation_id=command_id
        )
        await save_processed_command(command_id, operation_key, "VoucherApplyFailed", failed_event)
        try:
            await rabbitmq_manager.publish_event("loyalty.voucher_apply_failed", failed_event)
        except Exception as e:
            logger.error(f"Failed to publish VoucherApplyFailed event: {e}")
        return

    # 4. Success Path: Calculate discount and transition to USED atomically
    if voucher.discount_type == DiscountTypeEnum.PERCENT:
        discount = order_amount * (voucher.discount_value / Decimal("100.00")) if order_amount > 0 else voucher.discount_value
        final_amount = max(Decimal("0.00"), order_amount - discount) if order_amount > 0 else Decimal("0.00")
    else:
        discount = min(voucher.discount_value, order_amount) if order_amount > 0 else voucher.discount_value
        final_amount = max(Decimal("0.00"), order_amount - discount)

    voucher.status = VoucherStatusEnum.USED
    voucher.used_by_booking_id = booking_id
    voucher.used_at = datetime.utcnow()
    await voucher_repo.update(voucher)
    await session.commit()

    # Log to MongoDB audit trail
    await log_voucher_audit(
        voucher_id=voucher.id,
        booking_id=booking_id,
        action="APPLIED",
        status="USED",
        saga_id=saga_id,
        operation_key=operation_key,
        details={"discountAmount": f"{discount:.2f}", "finalAmount": f"{final_amount:.2f}"}
    )

    success_event = build_event_envelope(
        event_type="VoucherApplied",
        payload={
            "bookingId": str(booking_id),
            "voucherId": str(voucher.id),
            "discountAmount": f"{discount:.2f}",
            "finalAmount": f"{final_amount:.2f}"
        },
        saga_id=saga_id,
        correlation_id=correlation_id,
        causation_id=command_id
    )

    await save_processed_command(command_id, operation_key, "VoucherApplied", success_event)

    try:
        await rabbitmq_manager.publish_event("loyalty.voucher_applied", success_event)
    except Exception as e:
        logger.error(f"Failed to publish VoucherApplied to RabbitMQ: {e}")

    logger.info(f"Voucher {voucher.code} applied successfully for saga {saga_id}")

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
        await rabbitmq_manager.publish_event("loyalty.voucher_restored", cached)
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

    now = datetime.utcnow()
    expires_at = voucher.expires_at.replace(tzinfo=None) if voucher.expires_at.tzinfo else voucher.expires_at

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
    """
    Saga Step / Admin Command: AwardPointsCommand
    Adheres strictly to shared/contracts/events/saga-messages.json schema.
    """
    command_id = envelope.get("commandId") or envelope.get("eventId")
    saga_id = envelope.get("sagaId")
    correlation_id = envelope.get("correlationId")

    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope
    user_id_raw = payload.get("userId")
    points = int(payload.get("points", 0))
    flight_id = payload.get("flightId")
    ticket_id = payload.get("ticketId")

    if not user_id_raw or points <= 0:
        logger.warning(f"AwardPointsCommand missing valid userId or positive points: {payload}")
        return

    user_id = UUID(user_id_raw)
    loyalty_service = LoyaltyService(
        member_repo=LoyaltyMemberRepository(session),
        tier_rule_repo=TierRuleRepository(session),
        voucher_repo=VoucherRepository(session),
        history_repo=LoyaltyHistoryRepository()
    )

    req = LoyaltyAdjustmentRequest(
        type=AdjustmentTypeEnum.EARN,
        points=points,
        reason=f"Points awarded for flight {flight_id or ''}".strip(),
        referenceId=UUID(flight_id) if flight_id and len(flight_id) == 36 else None
    )
    member = await loyalty_service.adjust_points(user_id, req)

    awarded_event = build_event_envelope(
        event_type="PointsAwarded",
        payload={
            "flightId": str(flight_id) if flight_id else str(uuid.uuid4()),
            "ticketId": str(ticket_id) if ticket_id else str(uuid.uuid4()),
            "userId": str(user_id),
            "points": points,
            "balanceAfter": member.points_balance
        },
        saga_id=saga_id,
        correlation_id=correlation_id,
        causation_id=command_id
    )
    await rabbitmq_manager.publish_event("loyalty.points_awarded", awarded_event)
    logger.info(f"Awarded {points} points to user {user_id}")

async def handle_flight_completed(envelope: Dict[str, Any], session: AsyncSession) -> None:
    """
    Domain Event: flight.completed
    Adheres strictly to event schema without inventing fallback miles or seat class.
    """
    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope
    flight_id = payload.get("flightId")
    passengers = payload.get("passengers", [])
    logger.info(f"Processing flight.completed event for flight {flight_id}, {len(passengers)} passengers")

    loyalty_service = LoyaltyService(
        member_repo=LoyaltyMemberRepository(session),
        tier_rule_repo=TierRuleRepository(session),
        voucher_repo=VoucherRepository(session),
        history_repo=LoyaltyHistoryRepository()
    )

    for p in passengers:
        user_id_str = p.get("userId")
        miles_raw = p.get("miles")
        seat_class = p.get("seatClass")

        # Do not fallback to 100 miles or Economy if missing!
        if not user_id_str or miles_raw is None or not seat_class:
            logger.error(f"Missing required fields (userId, miles, seatClass) in passenger record: {p}. Skipping.")
            continue

        try:
            user_id = UUID(user_id_str)
            miles = int(miles_raw)
            await loyalty_service.record_flight(
                user_id=user_id,
                miles=miles,
                seat_class=seat_class,
                flight_id=flight_id
            )
        except Exception as e:
            logger.error(f"Error awarding miles to passenger {user_id_str}: {e}")
