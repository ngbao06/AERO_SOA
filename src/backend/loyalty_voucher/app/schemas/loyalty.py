from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class LoyaltyProfileResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: str = Field(..., alias="userId")
    tier_name: str = Field(..., alias="tierName", example="SILVER")
    current_points: int = Field(..., alias="currentPoints", example=1250)
    qualifying_flights: int = Field(..., alias="qualifyingFlights", example=4)
    multiplier: float = Field(default=1.0, example=1.0)


class LoyaltyHistoryItemData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    history_id: str = Field(..., alias="historyId")
    points: int = Field(..., example=300)
    activity_type: str = Field(..., alias="activityType", example="FLIGHT_ACCRUAL")
    description: str = Field(..., example="Accrual from flight VN123 (Economy)")
    created_at: str = Field(..., alias="createdAt")


class TierRuleCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tier_name: str = Field(..., alias="tierName", example="GOLD")
    min_points: int = Field(..., alias="minPoints", ge=0, example=5000)
    point_multiplier: float = Field(..., alias="pointMultiplier", ge=1.0, example=1.5)
    description: Optional[str] = None


class TierRuleResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tier_id: str = Field(..., alias="tierId")
    tier_name: str = Field(..., alias="tierName")
    min_points: int = Field(..., alias="minPoints")
    point_multiplier: float = Field(..., alias="pointMultiplier")
    description: Optional[str] = None
