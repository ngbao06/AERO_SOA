from typing import List
from uuid import UUID
import math

from app.services.loyalty_service import LoyaltyService
from app.schemas.loyalty import (
    LoyaltyMemberResponse,
    LoyaltyAdjustmentRequest,
    LoyaltyHistoryItem
)
from app.schemas.envelope import APIResponse, PaginatedData, PaginationMeta
from app.schemas.voucher import VoucherResponse

class LoyaltyController:
    def __init__(self, service: LoyaltyService):
        self.service = service

    async def get_my_loyalty(self, user_id: UUID, request_id: str):
        member = await self.service.get_or_create_member(user_id)
        data = LoyaltyMemberResponse.model_validate(member)
        return APIResponse.ok(
            data=data,
            message="Loyalty member retrieved successfully",
            request_id=request_id
        )

    async def get_my_loyalty_history(self, user_id: UUID, page: int, page_size: int, request_id: str):
        items_raw, total = await self.service.get_history(user_id, page, page_size)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        items = [LoyaltyHistoryItem.model_validate(item) for item in items_raw]

        paginated = PaginatedData[LoyaltyHistoryItem](
            items=items,
            pagination=PaginationMeta(
                page=page,
                pageSize=page_size,
                total=total,
                totalPages=total_pages
            )
        )
        return APIResponse.ok(
            data=paginated,
            message="Loyalty history retrieved successfully",
            request_id=request_id
        )

    async def get_user_loyalty(self, user_id: UUID, request_id: str):
        member = await self.service.get_member_by_user_id(user_id)
        data = LoyaltyMemberResponse.model_validate(member)
        return APIResponse.ok(
            data=data,
            message="Loyalty member retrieved successfully",
            request_id=request_id
        )

    async def adjust_user_loyalty(self, user_id: UUID, dto: LoyaltyAdjustmentRequest, request_id: str):
        updated = await self.service.adjust_points(user_id, dto)
        data = LoyaltyMemberResponse.model_validate(updated)
        return APIResponse.ok(
            data=data,
            message="Loyalty adjustment recorded",
            request_id=request_id
        )

    async def redeem_voucher(self, voucher_id: UUID, points_cost: int, user_id: UUID, request_id: str):
        voucher = await self.service.redeem_voucher(
            user_id=user_id,
            voucher_id=voucher_id,
            points_cost=points_cost
        )
        data = VoucherResponse.model_validate(voucher)
        return APIResponse.ok(
            data=data,
            message="Voucher redeemed successfully",
            request_id=request_id
        )
