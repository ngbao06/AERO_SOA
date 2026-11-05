from datetime import datetime, timezone
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import TierRuleId, UserId


class LoyaltyProfileResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: UserId = Field(..., alias="userId")
    tier_name: str = Field(..., alias="tierName", example="SILVER")
    current_points: int = Field(..., alias="currentPoints", example=1250)
    qualifying_flights: int = Field(default=0, alias="qualifyingFlights", example=4)
    multiplier: float = Field(default=1.0, example=1.0)


class LoyaltyHistoryItemData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    history_id: str = Field(..., alias="historyId")
    points: int = Field(..., example=300)
    activity_type: str = Field(..., alias="activityType", example="FLIGHT_ACCRUAL")
    description: str = Field(..., example="Accrual from flight VN123 (Economy)")
    created_at: str = Field(..., alias="createdAt")


class LoyaltyAdjustmentRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    type: str = Field(..., example="EARN")
    points: int = Field(..., ge=1, example=100)
    reason: str = Field(..., example="MANUAL_CORRECTION")
    reference_id: Optional[str] = Field(None, alias="referenceId")


class LoyaltyAdjustmentData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: UserId = Field(..., alias="userId")
    type: str
    points: int
    balance_after: int = Field(..., alias="balanceAfter")
    reference_id: Optional[str] = Field(None, alias="referenceId")
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        example="2026-11-04T12:00:00Z",
    )


class TierRuleCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tier: Optional[str] = None
    tier_name: Optional[str] = Field(None, alias="tierName")
    minimum_points: Optional[int] = Field(None, alias="minimumPoints", ge=0)
    min_points: Optional[int] = Field(None, alias="minPoints", ge=0)
    minimum_flight_miles: Optional[int] = Field(0, alias="minimumFlightMiles", ge=0)
    point_multiplier: Optional[float] = Field(1.0, alias="pointMultiplier")
    description: Optional[str] = None

    def get_tier(self) -> str:
        return (self.tier or self.tier_name or "SILVER").upper()

    def get_minimum_points(self) -> int:
        if self.minimum_points is not None:
            return self.minimum_points
        if self.min_points is not None:
            return self.min_points
        return 0

    def get_minimum_flight_miles(self) -> int:
        return self.minimum_flight_miles or 0


class TierRuleUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tier: Optional[str] = None
    tier_name: Optional[str] = Field(None, alias="tierName")
    minimum_points: Optional[int] = Field(None, alias="minimumPoints", ge=0)
    min_points: Optional[int] = Field(None, alias="minPoints", ge=0)
    minimum_flight_miles: Optional[int] = Field(None, alias="minimumFlightMiles", ge=0)
    point_multiplier: Optional[float] = Field(None, alias="pointMultiplier")
    description: Optional[str] = None

    def get_minimum_points(self) -> Optional[int]:
        if self.minimum_points is not None:
            return self.minimum_points
        return self.min_points

    def get_minimum_flight_miles(self) -> Optional[int]:
        return self.minimum_flight_miles


class TierRuleStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = Field(..., example="ACTIVE")
    reason: Optional[str] = "Policy revision"


class TierRuleResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: TierRuleId
    tier: str
    minimum_points: int = Field(..., alias="minimumPoints")
    minimum_flight_miles: int = Field(default=0, alias="minimumFlightMiles")
    status: str = Field("ACTIVE")

    # Backward compatibility aliases
    rule_id: Optional[TierRuleId] = Field(None, alias="ruleId")
    tier_name: Optional[str] = Field(None, alias="tierName")
    min_points: Optional[int] = Field(None, alias="minPoints")
    point_multiplier: Optional[float] = Field(1.0, alias="pointMultiplier")
    description: Optional[str] = ""

    def model_post_init(self, __context) -> None:
        if not self.rule_id:
            self.rule_id = self.id
        if not self.tier_name:
            self.tier_name = self.tier
        if self.min_points is None:
            self.min_points = self.minimum_points


class TierRuleListResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    items: List[TierRuleResponseData]
