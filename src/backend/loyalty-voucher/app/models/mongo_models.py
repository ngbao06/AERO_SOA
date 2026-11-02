from pydantic import BaseModel, Field
from datetime import datetime, timezone
from typing import Optional, Any
from enum import Enum
from uuid import UUID

class TransactionTypeEnum(str, Enum):
    EARN_POINTS = "EARN_POINTS"
    REDEEM_VOUCHER = "REDEEM_VOUCHER"
    REFUND_VOUCHER = "REFUND_VOUCHER"

class LoyaltyTransactionSchema(BaseModel):
    user_id: UUID
    transaction_type: TransactionTypeEnum
    points_change: int # Positive for earn, negative for redeem
    voucher_id: Optional[UUID] = None
    booking_id: Optional[UUID] = None
    description: str
    metadata: Optional[dict[str, Any]] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Config:
        populate_by_name = True
        json_encoders = {
            datetime: lambda v: v.isoformat(),
            UUID: lambda v: str(v)
        }
