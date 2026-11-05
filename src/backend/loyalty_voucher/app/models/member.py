from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Identity, Integer
from sqlalchemy.dialects.postgresql import ENUM

from src.backend.loyalty_voucher.app.core.database import Base

loyalty_tier_enum = ENUM(
    "SILVER",
    "GOLD",
    "DIAMOND",
    name="loyalty_tier",
    create_type=False,
)


class LoyaltyMemberModel(Base):
    __tablename__ = "loyalty_members"

    id = Column(Integer, Identity(), primary_key=True)
    user_id = Column(Integer, nullable=False, unique=True, index=True)
    tier = Column(loyalty_tier_enum, nullable=False, default="SILVER")
    points_balance = Column(Integer, nullable=False, default=0)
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
