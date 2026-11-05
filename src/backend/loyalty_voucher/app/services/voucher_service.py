import random
import string
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.models.voucher import VoucherModel
from src.backend.loyalty_voucher.app.repositories.loyalty_repository import LoyaltyRepository
from src.backend.loyalty_voucher.app.repositories.voucher_repository import VoucherRepository
from src.backend.loyalty_voucher.app.schemas.voucher import (
    ApplyVoucherData,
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
        order_amt = float(req.order_amount) if req.order_amount is not None else 0.0
        voucher = await self.repo.get_by_code(req.voucher_code)
        if not voucher:
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=order_amt,
                message="Voucher code not found",
            )

        if voucher.status != "AVAILABLE":
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=order_amt,
                message=f"Voucher is {voucher.status.lower()}",
            )

        if voucher.expires_at < datetime.now(timezone.utc):
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=order_amt,
                message="Voucher has expired",
            )

        if voucher.min_spend and order_amt < float(voucher.min_spend):
            return ValidateVoucherResponseData(
                isValid=False,
                discountApplied=0.0,
                finalAmount=order_amt,
                message=f"Order amount must be at least {voucher.min_spend} to use this voucher",
            )

        if voucher.discount_type == "PERCENT":
            discount = order_amt * (float(voucher.discount_value) / 100.0)
        else:
            discount = float(voucher.discount_value)

        discount = min(order_amt, discount)
        final_amount = max(0.0, order_amt - discount)

        return ValidateVoucherResponseData(
            isValid=True,
            discountApplied=discount,
            finalAmount=final_amount,
            message="Voucher applied successfully",
        )

    async def apply_voucher(
        self,
        code_or_req: Any,
        booking_id: Optional[str] = None,
        user_id: Optional[str] = None,
        amount: Optional[float] = None,
    ) -> ApplyVoucherData:
        if hasattr(code_or_req, "voucher_code"):
            code = getattr(code_or_req, "voucher_code", "")
            booking_id = (
                getattr(code_or_req, "booking_id", None)
                or getattr(code_or_req, "bookingId", None)
                or booking_id
            )
            user_id = (
                getattr(code_or_req, "user_id", None)
                or getattr(code_or_req, "userId", None)
                or user_id
            )
            amount = getattr(code_or_req, "amount", None) if amount is None else amount
        elif hasattr(code_or_req, "code"):
            code = getattr(code_or_req, "code", "")
            booking_id = (
                getattr(code_or_req, "booking_id", None)
                or getattr(code_or_req, "bookingId", None)
                or booking_id
            )
            user_id = (
                getattr(code_or_req, "user_id", None)
                or getattr(code_or_req, "userId", None)
                or user_id
            )
            amount = getattr(code_or_req, "amount", None) if amount is None else amount
        else:
            code = str(code_or_req)

        code = (code or "").strip().upper()
        if not booking_id:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Booking ID is required to apply a voucher.",
                status_code=400,
            )
        voucher = await self.repo.get_by_code_for_update(code)
        if not voucher:
            voucher = await self.repo.get_by_code(code)
        if not voucher:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Voucher code '{code}' not found.",
                status_code=404,
            )

        disc_val_str = str(voucher.discount_value)
        disc_amt_str = (
            str(voucher.discount_value)
            if voucher.discount_type == "FIXED"
            else (
                str(round(float(amount or 0) * float(voucher.discount_value) / 100.0, 2))
                if amount is not None
                else None
            )
        )
        final_amt_str = (
            str(round(max(0.0, float(amount) - float(disc_amt_str)), 2))
            if amount is not None and disc_amt_str is not None
            else None
        )

        # Idempotent retry: if this booking already applied this voucher, return existing application
        b_id = int(booking_id)
        if voucher.used_by_booking_id and str(voucher.used_by_booking_id) == str(b_id):
            return ApplyVoucherData(
                voucherId=str(voucher.id),
                code=code,
                discountType=voucher.discount_type or "FIXED",
                discountValue=disc_val_str,
                discountAmount=disc_amt_str,
                finalAmount=final_amt_str,
                status=voucher.status,
                bookingId=booking_id,
            )

        # Check owner if voucher is assigned to specific user
        if voucher.owner_user_id and user_id:
            if str(voucher.owner_user_id) != str(user_id):
                raise AppException(
                    code=ErrorCode.FORBIDDEN,
                    message=f"Voucher '{code}' belongs to another passenger.",
                    status_code=403,
                )

        if voucher.status not in ["ACTIVE", "AVAILABLE"]:
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Voucher cannot be applied: status is {voucher.status}.",
                status_code=409,
            )

        if voucher.expires_at and voucher.expires_at < datetime.now(timezone.utc):
            raise AppException(
                code=ErrorCode.CONFLICT,
                message="Voucher cannot be applied: voucher has expired.",
                status_code=409,
            )

        if amount is not None and voucher.min_spend and float(amount) < float(voucher.min_spend):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Order amount ({amount}) is below minimum spend ({voucher.min_spend}) for voucher '{code}'.",
                status_code=400,
            )

        usage = voucher.usage_count or 0
        max_u = voucher.max_usage or 1
        if usage >= max_u:
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Voucher cannot be applied: max usage reached ({usage}/{max_u}).",
                status_code=409,
            )

        voucher.usage_count = usage + 1
        if voucher.usage_count >= max_u:
            voucher.status = "USED"
        voucher.used_by_booking_id = b_id
        voucher.used_at = datetime.now(timezone.utc)
        try:
            await self.repo.update_voucher(voucher)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        return ApplyVoucherData(
            voucherId=str(voucher.id),
            code=code,
            discountType=voucher.discount_type or "FIXED",
            discountValue=disc_val_str,
            discountAmount=disc_amt_str,
            finalAmount=final_amt_str,
            status=voucher.status,
            bookingId=booking_id,
        )

    async def redeem_voucher(
        self, user_id_str: str, req: RedeemVoucherRequest
    ) -> RedeemVoucherData:
        u_id = int(user_id_str)
        member = await self.loyalty_repo.get_or_create_member(u_id)

        if member.points_balance < req.points:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Insufficient points: have {member.points_balance}, need {req.points}",
                status_code=400,
            )

        try:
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
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        return RedeemVoucherData(
            voucherId=str(voucher.id),
            code=code,
            pointsDeducted=req.points,
            remainingPoints=member.points_balance,
        )

    async def restore_voucher(
        self,
        target_id: Optional[str] = None,
        voucher_id: Optional[str] = None,
        booking_id_str: Optional[str] = None,
        voucher_code: Optional[str] = None,
        saga_id: Optional[str] = None,
        reason: Optional[str] = None,
    ) -> VoucherModel:
        v_id_to_check = voucher_id or target_id
        b_id_to_check = booking_id_str or (target_id if not voucher_id else None)
        voucher: Optional[VoucherModel] = None

        if v_id_to_check:
            try:
                voucher_id = int(v_id_to_check)
                voucher = await self.repo.get_by_id_for_update(voucher_id)
            except (ValueError, TypeError):
                pass

        if not voucher and b_id_to_check:
            try:
                booking_id = int(b_id_to_check)
                voucher = await self.repo.get_by_booking_id(booking_id)
            except (ValueError, TypeError):
                pass

        if not voucher and voucher_code:
            voucher = await self.repo.get_by_code_for_update(voucher_code)

        if not voucher:
            raise AppException(
                code=ErrorCode.VOUCHER_NOT_FOUND,
                message=f"Voucher not found for restoration (voucherId={v_id_to_check}, bookingId={b_id_to_check}).",
                status_code=404,
            )

        if voucher.used_by_booking_id and not booking_id_str:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Booking ID is required to restore a used voucher.",
                status_code=400,
            )

        if booking_id_str and voucher.used_by_booking_id:
            if str(voucher.used_by_booking_id) != str(booking_id_str):
                raise AppException(
                    code=ErrorCode.FORBIDDEN,
                    message=f"Cannot restore voucher: booking {booking_id_str} is not the user of this voucher.",
                    status_code=403,
                )

        # Restore status, clear usage booking, and decrement usage_count atomically
        voucher.status = "AVAILABLE"
        voucher.used_by_booking_id = None
        voucher.used_at = None
        if voucher.usage_count and voucher.usage_count > 0:
            voucher.usage_count -= 1
        else:
            voucher.usage_count = 0

        await self.repo.update_voucher(voucher)
        if self.db:
            await self.db.commit()

        return voucher

    async def create_voucher(self, req: VoucherCreateRequest) -> VoucherResponseData:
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
            code=req.code.upper(),
            discount_type=disc_type,
            discount_value=disc_val,
            min_spend=req.min_spend,
            max_usage=req.max_usage,
            status="AVAILABLE",
            expires_at=exp_dt,
        )
        try:
            await self.repo.create_voucher(voucher)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        return VoucherResponseData(
            id=str(voucher.id),
            voucherId=str(voucher.id),
            code=voucher.code,
            discountType=voucher.discount_type,
            discountValue=float(voucher.discount_value),
            discountAmount=float(voucher.discount_value),
            discountPercent=float(voucher.discount_value)
            if voucher.discount_type == "PERCENT"
            else None,
            minSpend=float(voucher.min_spend),
            usageCount=voucher.usage_count,
            maxUsage=voucher.max_usage,
            validFrom=req.valid_from or "2026-01-01T00:00:00Z",
            validTo=req.valid_to or "2026-12-31T23:59:59Z",
            expiresAt=voucher.expires_at.isoformat() if voucher.expires_at else req.valid_to,
            status=voucher.status,
        )

    async def bulk_create(self, req: BulkCreateVoucherRequest) -> BulkVoucherQueuedData:
        batch_id = f"batch_{uuid.uuid4().hex[:8]}"
        return BulkVoucherQueuedData(
            batchId=batch_id,
            queuedCount=req.quantity,
            status="QUEUED",
        )

    async def update_status(
        self, voucher_id_str: str, req: UpdateVoucherStatusRequest
    ) -> VoucherStatusUpdatedData:
        try:
            v_id = int(voucher_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid voucher ID format: '{voucher_id_str}'. Must be a positive integer.",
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
        try:
            await self.repo.update_voucher(v)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        return VoucherStatusUpdatedData(
            voucherId=str(v.id),
            status=v.status,
        )

    async def get_voucher_by_id(self, voucher_id_str: str) -> VoucherResponseData:
        try:
            v_id = int(voucher_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid voucher ID format: '{voucher_id_str}'. Must be a positive integer.",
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
            id=str(v.id),
            voucherId=str(v.id),
            code=v.code,
            discountType=v.discount_type,
            discountValue=float(v.discount_value),
            discountAmount=float(v.discount_value),
            discountPercent=float(v.discount_value) if v.discount_type == "PERCENT" else None,
            minSpend=float(v.min_spend),
            usageCount=v.usage_count,
            maxUsage=v.max_usage,
            validFrom=v.created_at.isoformat() if v.created_at else "2026-01-01T00:00:00Z",
            validTo=v.expires_at.isoformat() if v.expires_at else "2026-12-31T23:59:59Z",
            expiresAt=v.expires_at.isoformat() if v.expires_at else "2026-12-31T23:59:59Z",
            status=v.status,
        )

    async def list_vouchers(
        self,
        owner_user_id_str: Optional[str] = None,
        status_filter: Optional[str] = None,
    ) -> List[VoucherResponseData]:
        u_id = int(owner_user_id_str) if owner_user_id_str else None
        vouchers = await self.repo.list_vouchers(owner_user_id=u_id, status=status_filter)

        return [
            VoucherResponseData(
                id=str(v.id),
                voucherId=str(v.id),
                code=v.code,
                discountType=v.discount_type,
                discountValue=float(v.discount_value),
                discountAmount=float(v.discount_value),
                discountPercent=float(v.discount_value) if v.discount_type == "PERCENT" else None,
                minSpend=float(v.min_spend),
                usageCount=v.usage_count,
                maxUsage=v.max_usage,
                validFrom=v.created_at.isoformat() if v.created_at else "2026-01-01T00:00:00Z",
                validTo=v.expires_at.isoformat() if v.expires_at else "2026-12-31T23:59:59Z",
                expiresAt=v.expires_at.isoformat() if v.expires_at else "2026-12-31T23:59:59Z",
                status=v.status,
            )
            for v in vouchers
        ]

    async def delete_voucher(self, voucher_id_str: str) -> None:
        try:
            v_id = int(voucher_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid voucher ID format: '{voucher_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        voucher = await self.repo.get_by_id(v_id)
        if not voucher:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Voucher {voucher_id_str} not found.",
                status_code=404,
            )
        voucher.deleted_at = datetime.now(timezone.utc)
        voucher.status = "INACTIVE"
        await self.repo.update_voucher(voucher)
