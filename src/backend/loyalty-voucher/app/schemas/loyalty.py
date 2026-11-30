from pydantic import BaseModel, Field, ConfigDict, AwareDatetime
from typing import Optional, Any
from uuid import UUID
from datetime import datetime
from enum import Enum
from app.models.postgres_models import LoyaltyTierEnum

class AdjustmentTypeEnum(str, Enum):
    EARN = "EARN"
    REDEEM = "REDEEM"
    REFUND = "REFUND"


class AwardPointsCommandPayload(BaseModel):
    flightId: UUID
    ticketId: UUID
    userId: UUID
    points: int = Field(ge=0, strict=True)
    flightMiles: Optional[int] = Field(default=None, ge=0, strict=True)
    referenceEventId: UUID

    model_config = ConfigDict(extra="forbid")


class FlightCompletedPayload(BaseModel):
    flightId: UUID
    completedAt: AwareDatetime
    model_config = ConfigDict(extra="forbid")


class UserRegisteredPayload(BaseModel):
    userId: UUID
    model_config = ConfigDict(extra="forbid")

class LoyaltyMemberResponse(BaseModel):
    user_id: UUID = Field(serialization_alias="userId")
    tier: LoyaltyTierEnum
    points_balance: int = Field(ge=0, serialization_alias="pointsBalance")
    flight_miles: int = Field(default=0, ge=0, serialization_alias="flightMiles")
    updated_at: datetime = Field(serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class LoyaltyAdjustmentRequest(BaseModel):
    type: AdjustmentTypeEnum
    points: int = Field(gt=0, description="Points must be positive integer")
    reason: str = Field(min_length=3, max_length=255)
    reference_id: Optional[UUID] = Field(default=None, validation_alias="referenceId")

    model_config = ConfigDict(populate_by_name=True)

class LoyaltyAdjustmentResponse(BaseModel):
    user_id: UUID = Field(serialization_alias="userId")
    type: str
    points: int
    balance_after: int = Field(serialization_alias="balanceAfter")
    reference_id: Optional[UUID] = Field(default=None, serialization_alias="referenceId")
    timestamp: datetime

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class LoyaltyHistoryItem(BaseModel):
    id: Optional[str] = Field(default=None, serialization_alias="_id")
    user_id: UUID = Field(serialization_alias="userId")
    transaction_type: str = Field(serialization_alias="transactionType")
    points_change: int = Field(serialization_alias="pointsChange")
    balance_after: int = Field(serialization_alias="balanceAfter")
    voucher_id: Optional[UUID] = Field(default=None, serialization_alias="voucherId")
    booking_id: Optional[UUID] = Field(default=None, serialization_alias="bookingId")
    description: str
    metadata: Optional[dict[str, Any]] = None
    timestamp: datetime = Field(serialization_alias="timestamp")

    model_config = ConfigDict(populate_by_name=True)

class LoyaltyHistoryItemResponse(BaseModel):
    type: str
    points: int
    balance_after: int = Field(serialization_alias="balanceAfter")
    reference_booking_id: Optional[UUID] = Field(default=None, serialization_alias="referenceBookingId")
    timestamp: datetime

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)
