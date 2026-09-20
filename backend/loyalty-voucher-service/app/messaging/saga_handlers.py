import uuid
import logging
from datetime import datetime
from decimal import Decimal
from typing import Dict, Any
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

logger = logging.getLogger("loyalty.saga_handlers")

async def handle_apply_voucher(payload: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Step: ApplyVoucherCommand
    """
    saga_id = payload.get("sagaId")
    booking_id_raw = payload.get("bookingId")
    user_id_raw = payload.get("userId")
    voucher_code = payload.get("voucherCode")
    order_amount = Decimal(str(payload.get("orderAmount", "0.00")))
    booking_id = UUID(booking_id_raw) if booking_id_raw else None
    user_id = UUID(user_id_raw) if user_id_raw else None

    voucher_repo = VoucherRepository(session)
    voucher = await voucher_repo.get_by_code(voucher_code) if voucher_code else None

    # Validate eligibility
    now = datetime.utcnow()
    is_valid = (
        voucher is not None
        and voucher.status == VoucherStatusEnum.AVAILABLE
        and (voucher.expires_at.replace(tzinfo=None) if voucher.expires_at.tzinfo else voucher.expires_at) > now
        and (voucher.owner_user_id is None or voucher.owner_user_id == user_id)
    )

    if not is_valid:
        reason = "Voucher not found" if not voucher else f"Voucher cannot be applied (Status: {voucher.status.value})"
        failed_event = {
            "eventId": str(uuid.uuid4()),
            "sagaId": saga_id,
            "bookingId": str(booking_id) if booking_id else None,
            "voucherCode": voucher_code,
            "reason": reason,
            "occurredAt": datetime.utcnow().isoformat() + "Z"
        }
        await rabbitmq_manager.publish_event("loyalty.voucher_apply_failed", failed_event)
        return

    # Calculate discount
    if voucher.discount_type == DiscountTypeEnum.PERCENT:
        discount = order_amount * (voucher.discount_value / Decimal("100.00")) if order_amount > 0 else voucher.discount_value
        final_amount = max(Decimal("0.00"), order_amount - discount) if order_amount > 0 else Decimal("0.00")
    else:
        discount = min(voucher.discount_value, order_amount) if order_amount > 0 else voucher.discount_value
        final_amount = max(Decimal("0.00"), order_amount - discount)

    # Local Transaction: Mark USED
    voucher.status = VoucherStatusEnum.USED
    voucher.used_by_booking_id = booking_id
    voucher.used_at = datetime.utcnow()
    await voucher_repo.update(voucher)

    # Publish Success Event to aero.events -> booking.saga.events.queue
    success_event = {
        "eventId": str(uuid.uuid4()),
        "sagaId": saga_id,
        "bookingId": str(booking_id) if booking_id else None,
        "voucherId": str(voucher.id),
        "discountAmount": f"{discount:.2f}",
        "finalAmount": f"{final_amount:.2f}",
        "occurredAt": datetime.utcnow().isoformat() + "Z"
    }
    await rabbitmq_manager.publish_event("loyalty.voucher_applied", success_event)
    logger.info(f"Voucher {voucher_code} applied successfully for saga {saga_id}")

async def handle_restore_voucher(payload: Dict[str, Any], session: AsyncSession) -> None:
    """
    Saga Compensation: RestoreVoucherCommand
    """
    saga_id = payload.get("sagaId")
    booking_id_raw = payload.get("bookingId")
    voucher_id_raw = payload.get("voucherId")
    
    if not voucher_id_raw:
        logger.warning("RestoreVoucherCommand missing voucherId.")
        return

    voucher_id = UUID(voucher_id_raw)
    voucher_repo = VoucherRepository(session)
    voucher = await voucher_repo.get_by_id(voucher_id)

    if not voucher:
        logger.warning(f"Voucher {voucher_id} not found for restoration.")
        return

    now = datetime.utcnow()
    expires_at_naive = voucher.expires_at.replace(tzinfo=None) if voucher.expires_at.tzinfo else voucher.expires_at

    if expires_at_naive > now:
        voucher.status = VoucherStatusEnum.AVAILABLE
        voucher.used_by_booking_id = None
        voucher.used_at = None
    else:
        voucher.status = VoucherStatusEnum.EXPIRED

    await voucher_repo.update(voucher)

    restored_event = {
        "eventId": str(uuid.uuid4()),
        "sagaId": saga_id,
        "bookingId": booking_id_raw,
        "voucherId": str(voucher.id),
        "restoredStatus": voucher.status.value,
        "occurredAt": datetime.utcnow().isoformat() + "Z"
    }
    await rabbitmq_manager.publish_event("loyalty.voucher_restored", restored_event)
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
        if user_id_str:
            try:
                user_id = UUID(user_id_str)
                req = LoyaltyAdjustmentRequest(
                    type=AdjustmentTypeEnum.EARN,
                    points=miles,
                    reason=f"Flight miles completed for flight {flight_id}",
                    referenceId=UUID(flight_id) if flight_id and len(flight_id) == 36 else None
                )
                await loyalty_service.adjust_points(user_id, req)
            except Exception as e:
                logger.error(f"Error awarding miles to passenger {user_id_str}: {e}")
