from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, Any, List
from uuid import UUID
from datetime import datetime
from enum import Enum
from app.models.postgres_models import LoyaltyTierEnum

class AdjustmentTypeEnum(str, Enum):
    EARN = "EARN"
    REDEEM = "REDEEM"

class LoyaltyMemberResponse(BaseModel):
    id: UUID
    user_id: UUID = Field(serialization_alias="userId")
    tier: LoyaltyTierEnum
    points_balance: int = Field(ge=0, serialization_alias="pointsBalance")
    created_at: datetime = Field(serialization_alias="createdAt")
    updated_at: datetime = Field(serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class LoyaltyAdjustmentRequest(BaseModel):
    type: AdjustmentTypeEnum
    points: int = Field(gt=0, description="Points must be positive integer")
    reason: str = Field(min_length=3, max_length=255)
    reference_id: Optional[UUID] = Field(default=None, validation_alias="referenceId")

    model_config = ConfigDict(populate_by_name=True)

class LoyaltyHistoryItem(BaseModel):
    id: Optional[str] = Field(default=None, serialization_alias="_id")
    user_id: UUID = Field(serialization_alias="userId")
    transaction_type: str = Field(serialization_alias="transactionType")
    points_change: int = Field(serialization_alias="pointsChange")
    voucher_id: Optional[UUID] = Field(default=None, serialization_alias="voucherId")
    booking_id: Optional[UUID] = Field(default=None, serialization_alias="bookingId")
    description: str
    metadata: Optional[dict[str, Any]] = None
    timestamp: datetime = Field(serialization_alias="timestamp")

    model_config = ConfigDict(populate_by_name=True)
