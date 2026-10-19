from typing import List, Optional, Tuple
from uuid import UUID
from datetime import datetime, timezone
from decimal import Decimal, localcontext
from fastapi import HTTPException, status
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.models.postgres_models import DiscountTypeEnum, Voucher, VoucherStatusEnum
from app.schemas.voucher import VoucherCreate, VoucherBulkCreate, VoucherStatusUpdate

class VoucherApplicationError(HTTPException):
    def __init__(self, code: str, message: str, voucher_id=None, status_code=422):
        super().__init__(status_code=status_code, detail=message)
        self.code = code
        self.voucher_id = voucher_id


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

    async def bulk_create_vouchers(self, dto: VoucherBulkCreate) -> dict:
        import asyncio
        import uuid
        
        campaign_id = uuid.uuid4()
        
        # Async task for generating vouchers
        async def generate_vouchers(app_session_maker, repo_class):
            async with app_session_maker() as session:
                repo = repo_class(session)
                vouchers_to_create = []
                for i in range(dto.quantity):
                    code = f"{dto.prefix}{uuid.uuid4().hex[:6].upper()}"
                    v = Voucher(
                        code=code,
                        discount_type=dto.discount_type,
                        discount_value=dto.discount_value,
                        expires_at=dto.expires_at,
                        owner_user_id=dto.owner_user_id,
                        status=VoucherStatusEnum.AVAILABLE
                    )
                    vouchers_to_create.append(v)
                await repo.bulk_create(vouchers_to_create)

        from app.core.database import AsyncSessionLocal
        asyncio.create_task(generate_vouchers(AsyncSessionLocal, VoucherRepository))
        
        return {
            "campaign_id": campaign_id,
            "quantity": dto.quantity,
            "status": "PROCESSING"
        }

    async def update_status(self, voucher_id: UUID, dto: VoucherStatusUpdate) -> Voucher:
        voucher = await self.repository.get_by_id_for_update(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found."
            )

        if voucher.status == dto.status:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "INVALID_STATUS_TRANSITION",
                    "message": f"Voucher is already {dto.status.value}.",
                },
            )
        
        from datetime import datetime, timezone
        if dto.status == VoucherStatusEnum.AVAILABLE:
            if voucher.status in [VoucherStatusEnum.USED, VoucherStatusEnum.CANCELLED]:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Cannot transition voucher from {voucher.status.value} to AVAILABLE."
                )
            if voucher.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Cannot transition expired voucher to AVAILABLE."
                )
                
        voucher.status = dto.status
        return await self.repository.update(voucher)

    async def restore_voucher_internal(
        self, voucher_id: UUID, booking_id: Optional[UUID] = None, operation_key: Optional[str] = None
    ) -> Voucher:
        from datetime import datetime, timezone
        voucher = await self.repository.get_by_id_for_update(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found."
            )

        # Idempotency check: if already restored to AVAILABLE or EXPIRED
        if voucher.status in (VoucherStatusEnum.AVAILABLE, VoucherStatusEnum.EXPIRED):
            if booking_id is None or voucher.used_by_booking_id is None or voucher.used_by_booking_id == booking_id:
                return voucher

        # If booking_id is specified, verify ownership of the lock
        if booking_id and voucher.used_by_booking_id and voucher.used_by_booking_id != booking_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Voucher was not applied to booking '{booking_id}'."
            )

        now = datetime.now(timezone.utc)
        expires_at = voucher.expires_at if voucher.expires_at.tzinfo else voucher.expires_at.replace(tzinfo=timezone.utc)

        # Saga Compensation rule: ONLY AVAILABLE if still valid; if expired -> EXPIRED
        if expires_at > now:
            voucher.status = VoucherStatusEnum.AVAILABLE
            voucher.used_by_booking_id = None
            voucher.used_at = None
        else:
            voucher.status = VoucherStatusEnum.EXPIRED
            voucher.used_by_booking_id = None
            voucher.used_at = None

        return await self.repository.update(voucher)

    async def apply_voucher(
        self, dto, current_user_id: Optional[UUID]
    ) -> dict:
        voucher = await self.apply_voucher_for_booking(
            dto.booking_id, current_user_id, voucher_code=dto.code
        )
        return {
            "voucher_id": voucher.id,
            "code": voucher.code,
            "discount_type": voucher.discount_type.value,
            "discount_value": voucher.discount_value,
            "discount_amount": voucher.discount_value if voucher.discount_type == DiscountTypeEnum.FIXED else None,
            "final_amount": None,
            "status": voucher.status.value,
            "booking_id": dto.booking_id
        }

    async def apply_voucher_for_booking(
        self, booking_id: UUID, user_id: Optional[UUID],
        voucher_code: Optional[str] = None, voucher_id: Optional[UUID] = None,
    ) -> Voucher:
        if voucher_code:
            voucher = await self.repository.get_by_code_for_update(voucher_code)
        elif voucher_id:
            voucher = await self.repository.get_by_id_for_update(voucher_id)
        else:
            raise ValueError("voucherCode or voucherId is required")
        if not voucher:
            raise VoucherApplicationError("VOUCHER_NOT_FOUND", "Voucher not found.", status_code=404)
        if voucher_id and voucher.id != voucher_id:
            raise ValueError("voucherId and voucherCode refer to different vouchers")
        # Ownership must also be checked on idempotent HTTP/Saga retries.
        if voucher.owner_user_id and voucher.owner_user_id != user_id:
            raise VoucherApplicationError(
                "VOUCHER_NOT_ELIGIBLE", "Voucher does not belong to the current user.", voucher.id
            )
        if voucher.status == VoucherStatusEnum.USED and voucher.used_by_booking_id == booking_id:
            return voucher
        if voucher.status != VoucherStatusEnum.AVAILABLE:
            code = "VOUCHER_ALREADY_USED" if voucher.status == VoucherStatusEnum.USED else "VOUCHER_NOT_ELIGIBLE"
            raise VoucherApplicationError(code, f"Voucher is not available. Status: {voucher.status.value}", voucher.id)
        expires_at = voucher.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            raise VoucherApplicationError("VOUCHER_EXPIRED", "Voucher has expired.", voucher.id)
        voucher.status = VoucherStatusEnum.USED
        voucher.used_by_booking_id = booking_id
        voucher.used_at = datetime.now(timezone.utc)
        return await self.repository.update(voucher)

    @staticmethod
    def calculate_discount(voucher: Voucher, amount: Decimal):
        if not amount.is_finite() or amount < 0:
            raise ValueError("amountSnapshot must be a non-negative monetary amount")
        with localcontext() as context:
            context.prec = max(len(amount.as_tuple().digits), len(voucher.discount_value.as_tuple().digits)) + 6
            discount = voucher.discount_value
            if voucher.discount_type == DiscountTypeEnum.PERCENT:
                discount = amount * discount / Decimal("100")
            discount = min(amount, discount).quantize(Decimal("0.01"))
            return discount, amount - discount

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

        return VoucherValidationData(
            voucher_id=voucher.id,
            code=voucher.code,
            discount_type=voucher.discount_type.value,
            discount_value=voucher.discount_value,
            expires_at=voucher.expires_at
        )
