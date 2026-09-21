from typing import List, Optional, Tuple
from uuid import UUID
from fastapi import HTTPException, status
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.models.postgres_models import Voucher, VoucherStatusEnum
from app.schemas.voucher import VoucherCreate, VoucherBulkCreate, VoucherStatusUpdate

class VoucherService:
    def __init__(self, repository: VoucherRepository):
        self.repository = repository

    async def get_vouchers_for_user(
        self, user_id: Optional[UUID], page: int = 1, limit: int = 20
    ) -> Tuple[List[Voucher], int]:
        return await self.repository.get_available_vouchers_for_user(user_id, page, limit)

    async def get_voucher_by_id(self, voucher_id: UUID, current_user_id: Optional[UUID], is_admin: bool) -> Voucher:
        voucher = await self.repository.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found."
            )
        # Verify access: public, owner, or admin
        if voucher.owner_user_id and voucher.owner_user_id != current_user_id and not is_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view this voucher."
            )
        return voucher

    async def create_voucher(self, dto: VoucherCreate) -> Voucher:
        existing = await self.repository.get_by_code(dto.code)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Voucher code '{dto.code}' already exists."
            )
        voucher = Voucher(
            code=dto.code,
            discount_type=dto.discount_type,
            discount_value=dto.discount_value,
            expires_at=dto.expires_at,
            owner_user_id=dto.owner_user_id,
            status=VoucherStatusEnum.AVAILABLE
        )
        return await self.repository.create(voucher)

    async def bulk_create_vouchers(self, dto: VoucherBulkCreate) -> List[Voucher]:
        vouchers_to_create = []
        for item in dto.vouchers:
            existing = await self.repository.get_by_code(item.code)
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Voucher code '{item.code}' already exists."
                )
            v = Voucher(
                code=item.code,
                discount_type=item.discount_type,
                discount_value=item.discount_value,
                expires_at=item.expires_at,
                owner_user_id=item.owner_user_id,
                status=VoucherStatusEnum.AVAILABLE
            )
            vouchers_to_create.append(v)
        return await self.repository.bulk_create(vouchers_to_create)

    async def update_status(self, voucher_id: UUID, dto: VoucherStatusUpdate) -> Voucher:
        voucher = await self.repository.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found."
            )
        voucher.status = dto.status
        return await self.repository.update(voucher)

    async def delete_voucher(self, voucher_id: UUID) -> None:
        voucher = await self.repository.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found."
            )
        await self.repository.soft_delete(voucher)

    async def validate_voucher(
        self, dto, current_user_id: Optional[UUID]
    ):
        from decimal import Decimal
        from datetime import datetime
        from app.models.postgres_models import DiscountTypeEnum
        from app.schemas.voucher import VoucherValidationData

        voucher = await self.repository.get_by_code(dto.code)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Voucher with code '{dto.code}' not found."
            )

        if voucher.status != VoucherStatusEnum.AVAILABLE:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Voucher is not available. Status: {voucher.status.value}"
            )

        now = datetime.utcnow()
        # So sánh ngày hết hạn (bỏ tzinfo nếu cần)
        expires_at_naive = voucher.expires_at.replace(tzinfo=None) if voucher.expires_at.tzinfo else voucher.expires_at
        if expires_at_naive <= now:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Voucher has expired."
            )

        if voucher.owner_user_id and current_user_id and voucher.owner_user_id != current_user_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Voucher does not belong to the current user."
            )

        order_amount = dto.order_amount or Decimal("0.00")
        if voucher.discount_type == DiscountTypeEnum.PERCENT:
            if order_amount > Decimal("0.00"):
                discount = order_amount * (voucher.discount_value / Decimal("100.00"))
                final_amount = max(Decimal("0.00"), order_amount - discount)
            else:
                discount = voucher.discount_value
                final_amount = Decimal("0.00")
        else: # FIXED
            if order_amount > Decimal("0.00"):
                discount = min(voucher.discount_value, order_amount)
                final_amount = max(Decimal("0.00"), order_amount - discount)
            else:
                discount = voucher.discount_value
                final_amount = Decimal("0.00")

        return VoucherValidationData(
            voucher_id=voucher.id,
            code=voucher.code,
            discount_amount=f"{discount:.2f}",
            discount_type=voucher.discount_type.value,
            final_estimated_amount=f"{final_amount:.2f}"
        )
