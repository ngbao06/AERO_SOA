import uuid
import logging
from datetime import datetime
from decimal import Decimal
from typing import Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.models.postgres_models import Voucher, VoucherStatusEnum, DiscountTypeEnum, OutboxMessage
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.repositories.mongo.loyalty_history_repository import LoyaltyHistoryRepository
from app.services.loyalty_service import LoyaltyService
from app.schemas.loyalty import LoyaltyAdjustmentRequest, AdjustmentTypeEnum
from app.messaging.connection import rabbitmq_manager

logger = logging.getLogger("loyalty.saga_handlers")

async def handle_apply_voucher(envelope: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Step: ApplyVoucherCommand
    Adheres strictly to shared/contracts/events/saga-messages.json schema.
    Uses PostgreSQL row-level lock (with_for_update), idempotency check, and transactional outbox.
    """
    saga_id = envelope.get("sagaId")
    correlation_id = envelope.get("correlationId")

    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope
    booking_id_raw = payload.get("bookingId")
    user_id_raw = payload.get("userId")
    voucher_code = payload.get("voucherCode")
    voucher_id_raw = payload.get("voucherId")

    # Authoritative amount snapshot (from Booking Service)
    amount_snapshot_raw = payload.get("amountSnapshot") or payload.get("orderAmount", "0.00")
    order_amount = Decimal(str(amount_snapshot_raw))
    booking_id = UUID(booking_id_raw) if booking_id_raw else None
    user_id = UUID(user_id_raw) if user_id_raw else None
    voucher_id = UUID(voucher_id_raw) if voucher_id_raw else None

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

        success_event = {
            "eventId": str(uuid.uuid4()),
            "eventType": "VoucherApplied",
            "eventVersion": 1,
            "occurredAt": datetime.utcnow().isoformat() + "Z",
            "producer": "loyalty-voucher-service",
            "sagaId": str(saga_id) if saga_id else None,
            "correlationId": str(correlation_id) if correlation_id else None,
            "payload": {
                "bookingId": str(booking_id),
                "voucherId": str(voucher.id),
                "discountAmount": f"{discount:.2f}",
                "finalAmount": f"{final_amount:.2f}"
            }
        }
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
        failed_event = {
            "eventId": str(uuid.uuid4()),
            "eventType": "VoucherApplyFailed",
            "eventVersion": 1,
            "occurredAt": datetime.utcnow().isoformat() + "Z",
            "producer": "loyalty-voucher-service",
            "sagaId": str(saga_id) if saga_id else None,
            "correlationId": str(correlation_id) if correlation_id else None,
            "payload": {
                "bookingId": str(booking_id) if booking_id else None,
                "voucherId": str(voucher.id) if voucher else None,
                "code": fail_code,
                "reason": reason
            }
        }
        # Outbox entry
        outbox = OutboxMessage(
            event_type="VoucherApplyFailed",
            routing_key="loyalty.voucher_apply_failed",
            payload=failed_event,
            status="PENDING"
        )
        session.add(outbox)
        await session.commit()

        try:
            await rabbitmq_manager.publish_event("loyalty.voucher_apply_failed", failed_event)
            outbox.status = "PUBLISHED"
            outbox.published_at = datetime.utcnow()
            await session.commit()
        except Exception as e:
            logger.error(f"Failed to publish VoucherApplyFailed, remains PENDING in outbox: {e}")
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

    success_event = {
        "eventId": str(uuid.uuid4()),
        "eventType": "VoucherApplied",
        "eventVersion": 1,
        "occurredAt": datetime.utcnow().isoformat() + "Z",
        "producer": "loyalty-voucher-service",
        "sagaId": str(saga_id) if saga_id else None,
        "correlationId": str(correlation_id) if correlation_id else None,
        "payload": {
            "bookingId": str(booking_id),
            "voucherId": str(voucher.id),
            "discountAmount": f"{discount:.2f}",
            "finalAmount": f"{final_amount:.2f}"
        }
    }

    # Transactional Outbox write within same DB transaction
    outbox = OutboxMessage(
        event_type="VoucherApplied",
        routing_key="loyalty.voucher_applied",
        payload=success_event,
        status="PENDING"
    )
    session.add(outbox)
    await session.commit()

    try:
        await rabbitmq_manager.publish_event("loyalty.voucher_applied", success_event)
        outbox.status = "PUBLISHED"
        outbox.published_at = datetime.utcnow()
        await session.commit()
    except Exception as e:
        logger.error(f"Failed to publish VoucherApplied to RabbitMQ, preserved PENDING in outbox: {e}")

    logger.info(f"Voucher {voucher.code} applied successfully for saga {saga_id}")

async def handle_restore_voucher(envelope: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Compensation: RestoreVoucherCommand
    Requires bookingId, voucherId, operationKey per saga-messages.json.
    Applies row-level lock, verifies booking ownership, and adheres to Database_Design.md:941
    (USED -> AVAILABLE only if still valid; if expired -> EXPIRED).
    """
    saga_id = envelope.get("sagaId")
    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope

    booking_id_raw = payload.get("bookingId")
    voucher_id_raw = payload.get("voucherId")
    operation_key = payload.get("operationKey")

    if not voucher_id_raw:
        logger.warning("RestoreVoucherCommand missing voucherId.")
        return

    voucher_id = UUID(voucher_id_raw)
    booking_id = UUID(booking_id_raw) if booking_id_raw else None
    voucher_repo = VoucherRepository(session)

    # Row-level lock
    voucher = await voucher_repo.get_by_id_for_update(voucher_id)
    if not voucher:
        logger.warning(f"Voucher {voucher_id} not found for restoration.")
        return

    # Idempotent: if already restored
    if voucher.status in (VoucherStatusEnum.AVAILABLE, VoucherStatusEnum.EXPIRED):
        if booking_id is None or voucher.used_by_booking_id is None or voucher.used_by_booking_id == booking_id:
            logger.info(f"Voucher {voucher_id} already restored, skipping (idempotent).")
            return

    # Verify lock ownership
    if booking_id and voucher.used_by_booking_id and voucher.used_by_booking_id != booking_id:
        logger.warning(f"Voucher {voucher_id} is locked by {voucher.used_by_booking_id}, mismatch with restore booking {booking_id}.")
        return

    now = datetime.utcnow()
    expires_at_naive = voucher.expires_at.replace(tzinfo=None) if voucher.expires_at.tzinfo else voucher.expires_at

    # Compensation rule: ONLY AVAILABLE if still valid; if expired -> EXPIRED
    if expires_at_naive > now:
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

async def handle_award_points(payload: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Step / Admin Command: AwardPointsCommand
    """
    saga_id = payload.get("sagaId")
    user_id_raw = payload.get("userId")
    points = int(payload.get("points", 0))
    flight_id = payload.get("flightId")

    if not user_id_raw or points <= 0:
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

    awarded_event = {
        "eventId": str(uuid.uuid4()),
        "sagaId": saga_id,
        "userId": str(user_id),
        "pointsAwarded": points,
        "currentBalance": member.points_balance,
        "currentTier": member.tier.value,
        "occurredAt": datetime.utcnow().isoformat() + "Z"
    }
    await rabbitmq_manager.publish_event("loyalty.points_awarded", awarded_event)
    logger.info(f"Awarded {points} points to user {user_id}")

async def handle_flight_completed(payload: Dict[str, Any], session: AsyncSession) -> None:
    """
    Domain Event: flight.completed
    """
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
        miles = int(p.get("miles", 100)) # Mặc định cộng điểm dặm bay
        seat_class = p.get("seatClass", "Economy")
        if user_id_str:
            try:
                user_id = UUID(user_id_str)
                await loyalty_service.record_flight(
                    user_id=user_id,
                    miles=miles,
                    seat_class=seat_class,
                    flight_id=flight_id
                )
            except Exception as e:
                logger.error(f"Error awarding miles to passenger {user_id_str}: {e}")
