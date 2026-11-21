from typing import List, Optional, Tuple
from uuid import UUID, uuid4
from datetime import datetime, timezone
from decimal import Decimal, localcontext
import logging
from fastapi import HTTPException, status
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.models.postgres_models import (
    DiscountTypeEnum,
    Voucher,
    VoucherMember,
    VoucherStatusEnum,
)
from app.schemas.voucher import VoucherCreate, VoucherBulkCreate, VoucherStatusUpdate
from app.messaging.connection import rabbitmq_manager

logger = logging.getLogger("loyalty.voucher_service")


class VoucherApplicationError(HTTPException):
    def __init__(self, code: str, message: str, voucher_id=None, status_code=422):
        super().__init__(status_code=status_code, detail=message)
        self.code = code
        self.voucher_id = voucher_id


class VoucherService:
    def __init__(self, repository: VoucherRepository):
        self.repository = repository

    # ===================== CATALOG OPERATIONS (table: vouchers) =====================

    async def get_catalog_vouchers(
        self, page: int = 1, limit: int = 20, include_expired: bool = False
    ) -> Tuple[List[Voucher], int]:
        return await self.repository.get_catalog_vouchers(
            page=page, limit=limit, include_expired=include_expired
        )

    async def get_voucher_by_id(
        self,
        voucher_id: UUID,
        current_user_id: Optional[UUID] = None,
        is_admin: bool = False,
    ):
        voucher = None
        if hasattr(self.repository, "get_member_voucher_by_id"):
            voucher = await self.repository.get_member_voucher_by_id(voucher_id)
        if not voucher:
            voucher = await self.repository.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found.",
            )
        owner_user_id = getattr(voucher, "owner_user_id", None)
        if isinstance(owner_user_id, UUID) and not is_admin and owner_user_id != current_user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not own this voucher.",
            )
        return voucher

    async def create_voucher(self, dto: VoucherCreate):
        existing = await self.repository.get_by_code(dto.code)
        if existing and not getattr(dto, "owner_user_id", None):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Voucher code '{dto.code}' already exists.",
            )
        if existing is None:
            voucher = Voucher(
                code=dto.code,
                discount_type=dto.discount_type,
                discount_value=dto.discount_value,
                points_cost=dto.points_cost,
                expires_at=dto.expires_at,
            )
            voucher = await self.repository.create(voucher)
        else:
            voucher = existing

        owner_user_id = getattr(dto, "owner_user_id", None)
        if owner_user_id is not None:
            member_voucher = VoucherMember(
                voucher_id=voucher.id,
                code=voucher.code,
                discount_type=voucher.discount_type,
                discount_value=voucher.discount_value,
                status=VoucherStatusEnum.AVAILABLE,
                expires_at=voucher.expires_at,
                owner_user_id=owner_user_id,
            )
            created_member = await self.repository.create_member_voucher(member_voucher)
            setattr(created_member, "points_cost", voucher.points_cost)
            await self._publish_voucher_assigned_event(created_member)
            return created_member
        return voucher

    async def assign_voucher_to_user(self, voucher_id: UUID, user_id: UUID) -> VoucherMember:
        voucher = await self.repository.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found.",
            )
        expires_at = voucher.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cannot assign an expired voucher.",
            )

        member_voucher = VoucherMember(
            voucher_id=voucher.id,
            code=voucher.code,
            discount_type=voucher.discount_type,
            discount_value=voucher.discount_value,
            status=VoucherStatusEnum.AVAILABLE,
            expires_at=voucher.expires_at,
            owner_user_id=user_id,
        )
        created_member = await self.repository.create_member_voucher(member_voucher)
        await self._publish_voucher_assigned_event(created_member)
        return created_member

    async def _publish_voucher_assigned_event(self, member_voucher: VoucherMember) -> None:
        if not rabbitmq_manager._is_connected:
            logger.warning("RabbitMQ not connected; skipping VoucherAssigned notification event for %s", member_voucher.code)
            return
        try:
            event_payload = {
                "eventId": str(uuid4()),
                "eventType": "VoucherAssigned",
                "eventVersion": 1,
                "occurredAt": datetime.now(timezone.utc).isoformat(),
                "producer": "loyalty-voucher-service",
                "payload": {
                    "voucherId": str(member_voucher.id),
                    "catalogVoucherId": str(member_voucher.voucher_id),
                    "userId": str(member_voucher.owner_user_id),
                    "code": member_voucher.code,
                    "discountType": member_voucher.discount_type.value if hasattr(member_voucher.discount_type, "value") else str(member_voucher.discount_type),
                    "discountValue": str(member_voucher.discount_value),
                    "expiresAt": member_voucher.expires_at.isoformat() if member_voucher.expires_at else None,
                },
            }
            await rabbitmq_manager.publish_event("loyalty.voucher.assigned", event_payload)
        except Exception as exc:
            logger.warning("Failed to publish VoucherAssigned event for %s: %s", member_voucher.code, exc)

    async def bulk_create_vouchers(self, dto: VoucherBulkCreate) -> dict:
        import asyncio
        import uuid

        campaign_id = uuid.uuid4()

        async def generate_vouchers(app_session_maker, repo_class):
            async with app_session_maker() as session:
                repo = repo_class(session)
                vouchers_to_create = []
                for _ in range(dto.quantity):
                    code = f"{dto.prefix}{uuid.uuid4().hex[:6].upper()}"
                    v = Voucher(
                        code=code,
                        discount_type=dto.discount_type,
                        discount_value=dto.discount_value,
                        points_cost=dto.points_cost,
                        expires_at=dto.expires_at,
                    )
                    vouchers_to_create.append(v)
                await repo.bulk_create(vouchers_to_create)

        from app.core.database import AsyncSessionLocal

        asyncio.create_task(generate_vouchers(AsyncSessionLocal, VoucherRepository))

        return {
            "campaign_id": campaign_id,
            "quantity": dto.quantity,
            "status": "PROCESSING",
        }

    async def delete_voucher(self, voucher_id: UUID) -> None:
        voucher = await self.repository.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found.",
            )
        await self.repository.soft_delete(voucher)

    # ===================== MEMBER VOUCHER OPERATIONS (table: vouchers_members) =====================

    async def get_member_vouchers_for_user(
        self,
        user_id: UUID,
        page: int = 1,
        limit: int = 20,
        status_filter: Optional[VoucherStatusEnum] = None,
    ) -> Tuple[List[VoucherMember], int]:
        return await self.repository.get_member_vouchers_for_user(
            user_id=user_id, page=page, limit=limit, status=status_filter
        )

    async def update_status(
        self, member_voucher_id: UUID, dto: VoucherStatusUpdate
    ) -> VoucherMember:
        member_voucher = await self.repository.get_member_voucher_by_id_for_update(
            member_voucher_id
        )
        if not member_voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Member voucher not found.",
            )

        if member_voucher.status == dto.status:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "INVALID_STATUS_TRANSITION",
                    "message": f"Voucher is already {dto.status.value}.",
                },
            )

        if dto.status == VoucherStatusEnum.AVAILABLE:
            if member_voucher.status in [
                VoucherStatusEnum.USED,
                VoucherStatusEnum.CANCELLED,
            ]:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Cannot transition voucher from {member_voucher.status.value} to AVAILABLE.",
                )
            expires_at = member_voucher.expires_at
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at < datetime.now(timezone.utc):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Cannot transition expired voucher to AVAILABLE.",
                )

        member_voucher.status = dto.status
        return await self.repository.update_member_voucher(member_voucher)

    async def restore_voucher_internal(
        self,
        voucher_id: UUID,
        booking_id: Optional[UUID] = None,
        operation_key: Optional[str] = None,
        *,
        auto_commit: bool = True,
    ) -> VoucherMember:
        member_voucher = await self.repository.get_member_voucher_by_id_for_update(
            voucher_id
        )
        if not member_voucher:
            raise VoucherApplicationError(
                "VOUCHER_NOT_FOUND", "Voucher not found.", voucher_id, status_code=404
            )

        if (
            member_voucher.status == VoucherStatusEnum.CANCELLED
            or (
                member_voucher.used_by_booking_id is not None
                and member_voucher.used_by_booking_id != booking_id
            )
            or (
                member_voucher.status == VoucherStatusEnum.USED
                and (
                    booking_id is None
                    or member_voucher.used_by_booking_id != booking_id
                )
            )
        ):
            raise VoucherApplicationError(
                "VOUCHER_NOT_ELIGIBLE",
                "Voucher cannot be restored for this booking.",
                member_voucher.id,
            )

        now = datetime.now(timezone.utc)
        expires_at = (
            member_voucher.expires_at
            if member_voucher.expires_at.tzinfo
            else member_voucher.expires_at.replace(tzinfo=timezone.utc)
        )
        # Terminal expiry cannot be undone, including on a compensation retry.
        restored_status = (
            VoucherStatusEnum.EXPIRED
            if member_voucher.status == VoucherStatusEnum.EXPIRED or expires_at <= now
            else VoucherStatusEnum.AVAILABLE
        )
        if (
            member_voucher.status == restored_status
            and member_voucher.used_by_booking_id is None
            and member_voucher.used_at is None
        ):
            return member_voucher
        member_voucher.status = restored_status
        member_voucher.used_by_booking_id = None
        member_voucher.used_at = None
        return await self.repository.update_member_voucher(
            member_voucher, auto_commit=auto_commit
        )

    async def apply_voucher(self, dto, current_user_id: Optional[UUID]) -> dict:
        member_voucher = await self.apply_voucher_for_booking(
            dto.booking_id, current_user_id, voucher_code=dto.code
        )
        return {
            "voucher_id": member_voucher.id,
            "code": member_voucher.code,
            "discount_type": member_voucher.discount_type.value,
            "discount_value": member_voucher.discount_value,
            "discount_amount": (
                member_voucher.discount_value
                if member_voucher.discount_type == DiscountTypeEnum.FIXED
                else None
            ),
            "final_amount": None,
            "status": member_voucher.status.value,
            "booking_id": dto.booking_id,
        }

    async def apply_voucher_for_booking(
        self,
        booking_id: UUID,
        user_id: Optional[UUID],
        voucher_code: Optional[str] = None,
        voucher_id: Optional[UUID] = None,
    ) -> VoucherMember:
        if voucher_id:
            member_voucher = await self.repository.get_member_voucher_by_id_for_update(
                voucher_id
            )
            if member_voucher and voucher_code and member_voucher.code != voucher_code:
                raise ValueError("voucherId and voucherCode refer to different vouchers")
        elif voucher_code:
            member_voucher = await self.repository.get_member_voucher_by_code_for_update(
                voucher_code, user_id, booking_id=booking_id
            )
        else:
            raise ValueError("voucherCode or voucherId is required")

        if not member_voucher:
            raise VoucherApplicationError(
                "VOUCHER_NOT_FOUND", "Voucher not found.", status_code=404
            )
        # Ownership must also be checked on idempotent HTTP/Saga retries.
        if member_voucher.owner_user_id and member_voucher.owner_user_id != user_id:
            raise VoucherApplicationError(
                "VOUCHER_NOT_ELIGIBLE",
                "Voucher does not belong to the current user.",
                member_voucher.id,
            )
        if (
            member_voucher.status == VoucherStatusEnum.USED
            and member_voucher.used_by_booking_id == booking_id
        ):
            return member_voucher
        if member_voucher.status != VoucherStatusEnum.AVAILABLE:
            code = (
                "VOUCHER_ALREADY_USED"
                if member_voucher.status == VoucherStatusEnum.USED
                else "VOUCHER_NOT_ELIGIBLE"
            )
            raise VoucherApplicationError(
                code,
                f"Voucher is not available. Status: {member_voucher.status.value}",
                member_voucher.id,
            )
        expires_at = member_voucher.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            raise VoucherApplicationError(
                "VOUCHER_EXPIRED", "Voucher has expired.", member_voucher.id
            )
        member_voucher.status = VoucherStatusEnum.USED
        member_voucher.used_by_booking_id = booking_id
        member_voucher.used_at = datetime.now(timezone.utc)
        return await self.repository.update_member_voucher(member_voucher)

    @staticmethod
    def calculate_discount(voucher: VoucherMember, amount: Decimal):
        if not amount.is_finite() or amount < 0:
            raise ValueError("amountSnapshot must be a non-negative monetary amount")
        with localcontext() as context:
            context.prec = (
                max(
                    len(amount.as_tuple().digits),
                    len(voucher.discount_value.as_tuple().digits),
                )
                + 6
            )
            discount = voucher.discount_value
            if voucher.discount_type == DiscountTypeEnum.PERCENT:
                discount = amount * discount / Decimal("100")
            discount = min(amount, discount).quantize(Decimal("0.01"))
            return discount, amount - discount

    async def validate_voucher(self, dto, current_user_id: Optional[UUID]):
        from app.schemas.voucher import VoucherValidationData

        order_amount = getattr(dto, "order_amount", None)
        if order_amount is not None:
            amount_dec = Decimal(str(order_amount))
            if not amount_dec.is_finite() or amount_dec <= 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="orderAmount must be a positive monetary amount.",
                )
        else:
            amount_dec = None

        member_voucher = await self.repository.get_member_voucher_by_code(
            dto.code, current_user_id
        )
        if not member_voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Voucher with code '{dto.code}' not found in your wallet.",
            )

        if member_voucher.status != VoucherStatusEnum.AVAILABLE:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Voucher is not available. Status: {member_voucher.status.value}",
            )

        expires_at = member_voucher.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Voucher has expired.",
            )

        if member_voucher.owner_user_id and member_voucher.owner_user_id != current_user_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Voucher does not belong to the current user.",
            )

        discount_amount = None
        final_estimated_amount = None
        if amount_dec is not None:
            discount_amount, final_estimated_amount = self.calculate_discount(
                member_voucher, amount_dec
            )

        return VoucherValidationData(
            voucher_id=member_voucher.id,
            code=member_voucher.code,
            discount_type=member_voucher.discount_type.value,
            discount_value=member_voucher.discount_value,
            discount_amount=discount_amount,
            final_estimated_amount=final_estimated_amount,
            expires_at=member_voucher.expires_at,
        )
