import random
import string
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
from src.backend.loyalty_voucher.app.repositories.loyalty_repository import LoyaltyRepository
from src.backend.loyalty_voucher.app.repositories.voucher_repository import VoucherRepository
from src.backend.loyalty_voucher.app.schemas.voucher import (
    ApplyVoucherData,
    ApplyVoucherRequest,
    BulkCreateVoucherRequest,
    BulkVoucherQueuedData,
    RedeemVoucherData,
    RedeemVoucherRequest,
    UpdateVoucherStatusRequest,
    ValidateVoucherRequest,
    ValidateVoucherResponseData,
    VoucherCreateRequest,
    VoucherResponseData,
    VoucherStatusUpdatedData,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class VoucherService:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db
        self.repo = VoucherRepository(db)
        self.loyalty_repo = LoyaltyRepository(db)

    async def validate_voucher(self, req: ValidateVoucherRequest) -> ValidateVoucherResponseData:
        voucher = await self.repo.get_by_code(req.voucher_code)
        if not voucher:
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=req.order_amount,
                message="Voucher code not found",
            )

        if voucher.status != "AVAILABLE":
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=req.order_amount,
                message=f"Voucher is {voucher.status.lower()}",
            )

        if voucher.expires_at < datetime.now(timezone.utc):
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=req.order_amount,
                message="Voucher has expired",
            )

        if req.order_amount < float(voucher.min_spend):
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=req.order_amount,
                message=f"Order amount must be at least {voucher.min_spend} to use this voucher",
            )

        if voucher.discount_type == "PERCENT":
            discount = req.order_amount * (float(voucher.discount_value) / 100.0)
        else:
            discount = float(voucher.discount_value)

        discount = min(req.order_amount, discount)
        final_amount = max(0.0, req.order_amount - discount)

        return ValidateVoucherResponseData(
            isValid=True,
            discountApplied=discount,
            finalAmount=final_amount,
            message="Voucher applied successfully",
        )

    async def apply_voucher(self, req: ApplyVoucherRequest) -> ApplyVoucherData:
        voucher = await self.repo.get_by_code(req.code)
        if not voucher:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Voucher code '{req.code}' not found.",
                status_code=404,
            )

        b_id = uuid.UUID(req.booking_id) if "-" in req.booking_id else uuid.uuid4()
        voucher.status = "USED"
        voucher.used_by_booking_id = b_id
        voucher.used_at = datetime.now(timezone.utc)
        await self.repo.update_voucher(voucher)

        return ApplyVoucherData(
            voucherId=str(voucher.id),
            code=req.code,
            discountApplied=float(voucher.discount_value),
            bookingId=req.booking_id,
        )

    async def redeem_voucher(self, user_id_str: str, req: RedeemVoucherRequest) -> RedeemVoucherData:
        u_id = uuid.UUID(user_id_str)
        member = await self.loyalty_repo.get_or_create_member(u_id)

        if member.points_balance < req.points:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Insufficient points: have {member.points_balance}, need {req.points}",
                status_code=400,
            )

        member.points_balance -= req.points
        await self.loyalty_repo.update_member(member)

        # Generate a new voucher code for user valid for 90 days
        suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
        code = f"REW_{suffix}"
        valid_until = datetime.now(timezone.utc) + timedelta(days=90)
        voucher = VoucherModel(
            code=code,
            discount_type="FIXED",
            discount_value=req.points * 1000,
            status="AVAILABLE",
            expires_at=valid_until,
            owner_user_id=u_id,
        )
        await self.repo.create_voucher(voucher)

        return RedeemVoucherData(
            voucherId=str(voucher.id),
            code=code,
            pointsDeducted=req.points,
            remainingPoints=member.points_balance,
        )

    async def restore_voucher(self, booking_id_str: str) -> None:
        try:
            b_id = uuid.UUID(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        vouchers = await self.repo.list_vouchers()
        for v in vouchers:
            if v.used_by_booking_id == b_id:
                v.status = "AVAILABLE"
                v.used_by_booking_id = None
                v.used_at = None
                await self.repo.update_voucher(v)

    async def create_voucher(self, req: VoucherCreateRequest) -> VoucherResponseData:
        v_id = uuid.uuid4()
        disc_val = req.discount_amount
        disc_type = "FIXED"
        if req.discount_percent:
            disc_val = req.discount_percent
            disc_type = "PERCENT"

        try:
            exp_dt = datetime.fromisoformat(req.valid_to.replace("Z", "+00:00"))
        except (ValueError, TypeError, AttributeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid validTo date format: '{req.valid_to}'. Must be an ISO timestamp.",
                status_code=400,
            )

        voucher = VoucherModel(
            id=v_id,
            code=req.code.upper(),
            discount_type=disc_type,
            discount_value=disc_val,
            min_spend=req.min_spend,
            max_usage=req.max_usage,
            status="AVAILABLE",
            expires_at=exp_dt,
        )
        await self.repo.create_voucher(voucher)

        return VoucherResponseData(
            voucherId=str(voucher.id),
            code=voucher.code,
            discountAmount=float(voucher.discount_value),
            discountPercent=float(voucher.discount_value) if voucher.discount_type == "PERCENT" else None,
            minSpend=float(voucher.min_spend),
            usageCount=voucher.usage_count,
            maxUsage=voucher.max_usage,
            validFrom=req.valid_from,
            validTo=req.valid_to,
            status=voucher.status,
        )

    async def bulk_create(self, req: BulkCreateVoucherRequest) -> BulkVoucherQueuedData:
        batch_id = f"batch_{uuid.uuid4().hex[:8]}"
        return BulkVoucherQueuedData(
            batchId=batch_id,
            queuedCount=req.quantity,
            status="QUEUED",
        )

    async def update_status(self, voucher_id_str: str, req: UpdateVoucherStatusRequest) -> VoucherStatusUpdatedData:
        try:
            v_id = uuid.UUID(voucher_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid voucher ID format: '{voucher_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        v = await self.repo.get_by_id(v_id)

        if not v:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Voucher {voucher_id_str} not found.",
                status_code=404,
            )

        v.status = req.status.upper()
        await self.repo.update_voucher(v)

        return VoucherStatusUpdatedData(
            voucherId=str(v.id),
            status=v.status,
        )

    async def get_voucher_by_id(self, voucher_id_str: str) -> VoucherResponseData:
        try:
            v_id = uuid.UUID(voucher_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid voucher ID format: '{voucher_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        v = await self.repo.get_by_id(v_id)

        if not v:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Voucher {voucher_id_str} not found.",
                status_code=404,
            )

        return VoucherResponseData(
            voucherId=str(v.id),
            code=v.code,
            discountAmount=float(v.discount_value),
            discountPercent=float(v.discount_value) if v.discount_type == "PERCENT" else None,
            minSpend=float(v.min_spend),
            usageCount=v.usage_count,
            maxUsage=v.max_usage,
            validFrom=v.created_at.isoformat() if v.created_at else "2026-01-01T00:00:00Z",
            validTo=v.expires_at.isoformat() if v.expires_at else "2026-12-31T23:59:59Z",
            status=v.status,
        )

    async def list_vouchers(
        self,
        owner_user_id_str: Optional[str] = None,
        status_filter: Optional[str] = None,
    ) -> List[VoucherResponseData]:
        u_id = uuid.UUID(owner_user_id_str) if owner_user_id_str else None
        vouchers = await self.repo.list_vouchers(owner_user_id=u_id, status=status_filter)

        return [
            VoucherResponseData(
                voucherId=str(v.id),
                code=v.code,
                discountAmount=float(v.discount_value),
                discountPercent=float(v.discount_value) if v.discount_type == "PERCENT" else None,
                minSpend=float(v.min_spend),
                usageCount=v.usage_count,
                maxUsage=v.max_usage,
                validFrom=v.created_at.isoformat() if v.created_at else "2026-01-01T00:00:00Z",
                validTo=v.expires_at.isoformat() if v.expires_at else "2026-12-31T23:59:59Z",
                status=v.status,
            )
            for v in vouchers
        ]
