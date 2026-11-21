from typing import List, Optional
from uuid import UUID
import math

from app.models.postgres_models import VoucherStatusEnum
from app.services.voucher_service import VoucherService
from app.schemas.voucher import (
    VoucherCreate,
    VoucherBulkCreate,
    VoucherBulkResponse,
    VoucherStatusUpdate,
    AssignVoucherRequest,
    VoucherResponse,
    VoucherMemberResponse,
    ValidateVoucherRequest,
    VoucherValidationData,
    VoucherStatusUpdateResponse,
    VoucherCreateResponse,
    ApplyVoucherRequest,
    ApplyVoucherResponse,
    RestoreVoucherRequest
)
from app.schemas.envelope import APIResponse, PaginatedData

class VoucherController:
    def __init__(self, service: VoucherService):
        self.service = service

    async def validate_voucher(self, dto: ValidateVoucherRequest, user_id: UUID, request_id: str):
        data = await self.service.validate_voucher(dto, user_id)
        return APIResponse.ok(
            data=data,
            message="Voucher is valid",
            request_id=request_id
        )

    async def apply_voucher(self, dto: ApplyVoucherRequest, user_id: UUID, request_id: str):
        data = await self.service.apply_voucher(dto, user_id)
        return APIResponse.ok(
            data=ApplyVoucherResponse.model_validate(data),
            message="Voucher applied successfully",
            request_id=request_id
        )

    async def get_available_vouchers(
        self, page: int, page_size: int, request_id: str, include_expired: bool = False
    ):
        vouchers, total = await self.service.get_catalog_vouchers(
            page=page, limit=page_size, include_expired=include_expired
        )
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        items = [VoucherResponse.model_validate(v) for v in vouchers]

        paginated_data = PaginatedData[VoucherResponse](
            items=items,
            page=page,
            pageSize=page_size,
            totalItems=total,
            totalPages=total_pages
        )
        return APIResponse.ok(
            data=paginated_data,
            message="Vouchers retrieved successfully",
            request_id=request_id
        )

    async def get_my_vouchers(
        self,
        user_id: UUID,
        page: int,
        page_size: int,
        request_id: str,
        status_filter: Optional[VoucherStatusEnum] = None,
    ):
        vouchers, total = await self.service.get_member_vouchers_for_user(
            user_id=user_id, page=page, limit=page_size, status_filter=status_filter
        )
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        items = [VoucherMemberResponse.model_validate(v) for v in vouchers]

        paginated_data = PaginatedData[VoucherMemberResponse](
            items=items,
            page=page,
            pageSize=page_size,
            totalItems=total,
            totalPages=total_pages,
        )
        return APIResponse.ok(
            data=paginated_data,
            message="Member vouchers retrieved successfully",
            request_id=request_id,
        )

    async def get_voucher_detail(
        self,
        voucher_id: UUID,
        request_id: str,
        user_id: Optional[UUID] = None,
        is_admin: bool = False,
    ):
        voucher = await self.service.get_voucher_by_id(
            voucher_id=voucher_id,
            current_user_id=user_id,
            is_admin=is_admin,
        )
        data = VoucherResponse.model_validate(voucher)
        return APIResponse.ok(
            data=data,
            message="Voucher details retrieved successfully",
            request_id=request_id
        )

    async def create_voucher(self, dto: VoucherCreate, request_id: str):
        voucher = await self.service.create_voucher(dto)
        voucher_status = getattr(voucher, "status", None)
        status_val = voucher_status.value if hasattr(voucher_status, "value") else (voucher_status or "AVAILABLE")
        data = VoucherCreateResponse(
            id=voucher.id,
            code=voucher.code,
            discount_type=voucher.discount_type.value,
            discount_value=voucher.discount_value,
            points_cost=getattr(voucher, "points_cost", 0) or 0,
            status=status_val,
            owner_user_id=getattr(voucher, "owner_user_id", None),
            expires_at=voucher.expires_at
        )
        return APIResponse.ok(
            data=data,
            message="Voucher created successfully",
            request_id=request_id
        )

    async def bulk_create_vouchers(self, dto: VoucherBulkCreate, request_id: str):
        result_dict = await self.service.bulk_create_vouchers(dto)
        data = VoucherBulkResponse.model_validate(result_dict)
        return APIResponse.ok(
            data=data,
            message="Bulk voucher issuance queued",
            request_id=request_id
        )

    async def update_voucher_status(self, voucher_id: UUID, dto: VoucherStatusUpdate, request_id: str):
        voucher = await self.service.update_status(voucher_id, dto)
        data = VoucherStatusUpdateResponse(
            voucher_id=voucher.id,
            status=voucher.status.value,
            updated_at=voucher.updated_at
        )
        return APIResponse.ok(
            data=data,
            message="Voucher status updated successfully",
            request_id=request_id
        )

    async def delete_voucher(self, voucher_id: UUID, request_id: str):
        await self.service.delete_voucher(voucher_id)
        # 204 handled by router

    async def assign_voucher(self, voucher_id: UUID, dto: AssignVoucherRequest, request_id: str):
        member_voucher = await self.service.assign_voucher_to_user(voucher_id, dto.user_id)
        data = VoucherMemberResponse.model_validate(member_voucher)
        return APIResponse.ok(
            data=data,
            message="Voucher assigned to user successfully",
            request_id=request_id
        )

    async def restore_voucher(self, voucher_id: UUID, dto: Optional[RestoreVoucherRequest], request_id: str):
        # Called via internal saga for compensation
        booking_id = dto.booking_id if dto else None
        operation_key = dto.operation_key if dto else None
        await self.service.restore_voucher_internal(voucher_id, booking_id=booking_id, operation_key=operation_key)
        return APIResponse.ok(
            data=None,
            message="Voucher restored successfully",
            request_id=request_id
        )
