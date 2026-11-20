from typing import List
from uuid import UUID
import math

from app.services.loyalty_service import LoyaltyService
from app.schemas.loyalty import (
    LoyaltyMemberResponse,
    LoyaltyAdjustmentRequest,
    LoyaltyAdjustmentResponse,
    LoyaltyHistoryItemResponse
)
from app.schemas.envelope import APIResponse, PaginatedData
from app.schemas.voucher import RedeemVoucherResponse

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
        items = []
        for item in items_raw:
            items.append(LoyaltyHistoryItemResponse(
                type=item.get("transaction_type", ""),
                points=item.get("points_change", 0),
                balance_after=item.get("balance_after", 0),
                reference_booking_id=item.get("booking_id"),
                timestamp=item.get("timestamp")
            ))

        paginated = PaginatedData[LoyaltyHistoryItemResponse](
            items=items,
            page=page,
            pageSize=page_size,
            totalItems=total,
            totalPages=total_pages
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

    async def get_members_by_tiers(self, tiers: list, request_id: str):
        user_ids = await self.service.get_user_ids_by_tiers(tiers)
        return APIResponse.ok(
            data={
                "tiers": [t.value if hasattr(t, "value") else str(t) for t in tiers],
                "userIds": [str(uid) for uid in user_ids],
            },
            message="Tier members retrieved successfully",
            request_id=request_id,
        )

    async def adjust_user_loyalty(self, user_id: UUID, dto: LoyaltyAdjustmentRequest, request_id: str):
        updated = await self.service.adjust_points(user_id, dto)
        data = LoyaltyAdjustmentResponse(
            user_id=user_id,
            type=dto.type.value,
            points=dto.points,
            balance_after=updated.points_balance,
            reference_id=dto.reference_id,
            timestamp=updated.updated_at
        )
        return APIResponse.ok(
            data=data,
            message="Loyalty adjustment recorded",
            request_id=request_id
        )

    async def redeem_voucher(self, voucher_id: UUID, points_cost, user_id: UUID, request_id: str):
        member_voucher, member, points_spent = await self.service.redeem_voucher(
            user_id=user_id,
            voucher_id=voucher_id,
            points_cost=points_cost
        )
        data = RedeemVoucherResponse(
            voucher_id=member_voucher.id,
            code=member_voucher.code,
            points_spent=points_spent,
            remaining_points=member.points_balance,
            status=member_voucher.status.value,
            expires_at=member_voucher.expires_at,
            ledger_reference=member_voucher.id
        )
        return APIResponse.ok(
            data=data,
            message="Voucher redeemed successfully",
            request_id=request_id
        )
