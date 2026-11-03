import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import UUID

from src.backend.loyalty_voucher.app.core.database import Base


class VoucherModel(Base):
    __tablename__ = "vouchers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(30), nullable=False, unique=True, index=True)
    discount_type = Column(String(20), nullable=False, default="FIXED")  # PERCENT, FIXED
    discount_value = Column(Numeric(12, 2), nullable=False)
    min_spend = Column(Numeric(12, 2), nullable=False, default=0)
    usage_count = Column(Integer, nullable=False, default=0)
    max_usage = Column(Integer, nullable=False, default=1000)
    status = Column(String(20), nullable=False, default="AVAILABLE")  # AVAILABLE, USED, EXPIRED, CANCELLED
    expires_at = Column(DateTime(timezone=True), nullable=False)
    owner_user_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    used_by_booking_id = Column(UUID(as_uuid=True), nullable=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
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
