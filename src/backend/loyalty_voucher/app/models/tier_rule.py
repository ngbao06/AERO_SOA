import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import UUID

from src.backend.loyalty_voucher.app.core.database import Base


class TierRuleModel(Base):
    __tablename__ = "tier_rules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tier = Column(String(50), nullable=False, unique=True)
    minimum_points = Column(Integer, nullable=False, default=0)
    minimum_flight_miles = Column(Integer, nullable=False, default=0)
    point_multiplier = Column(Numeric(5, 2), nullable=False, default=1.0)
    status = Column(String(20), nullable=False, default="ACTIVE")
    description = Column(String(255), nullable=True)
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
