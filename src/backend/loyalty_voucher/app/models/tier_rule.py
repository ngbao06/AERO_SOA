import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, String
from sqlalchemy.dialects.postgresql import ENUM, UUID

from src.backend.loyalty_voucher.app.core.database import Base

tier_rule_loyalty_tier_enum = ENUM(
    "SILVER", "GOLD", "DIAMOND",
    name="loyalty_tier",
    create_type=False,
)

tier_rule_status_enum = ENUM(
    "ACTIVE", "INACTIVE",
    name="tier_rule_status",
    create_type=False,
)


class TierRuleModel(Base):
    __tablename__ = "tier_rules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tier = Column(tier_rule_loyalty_tier_enum, nullable=False, unique=True)
    minimum_points = Column(Integer, nullable=False, default=0)
    minimum_flight_miles = Column(Integer, nullable=False, default=0)
    status = Column(tier_rule_status_enum, nullable=False, default="ACTIVE")
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    @property
    def point_multiplier(self) -> float:
        return getattr(self, "_point_multiplier", 1.0)

    @point_multiplier.setter
    def point_multiplier(self, val: float):
        self._point_multiplier = float(val or 1.0)

    @property
    def description(self) -> str:
        return getattr(self, "_description", "")

    @description.setter
    def description(self, val: str):
        self._description = str(val or "")
