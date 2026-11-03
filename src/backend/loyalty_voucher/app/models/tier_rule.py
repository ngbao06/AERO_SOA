import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, String
from sqlalchemy.dialects.postgresql import UUID

from src.backend.loyalty_voucher.app.core.database import Base


class TierRuleModel(Base):
    __tablename__ = "tier_rules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tier = Column(String(50), nullable=False, unique=True)
    minimum_points = Column(Integer, nullable=False, default=0)
    minimum_flight_miles = Column(Integer, nullable=False, default=0)
    status = Column(String(20), nullable=False, default="ACTIVE")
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
