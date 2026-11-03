import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Numeric, String
from sqlalchemy.dialects.postgresql import ENUM, UUID

from src.backend.loyalty_voucher.app.core.database import Base

discount_type_enum = ENUM(
    "PERCENT", "FIXED",
    name="discount_type",
    create_type=False,
)

voucher_status_enum = ENUM(
    "AVAILABLE", "USED", "EXPIRED", "CANCELLED",
    name="voucher_status",
    create_type=False,
)


class VoucherModel(Base):
    __tablename__ = "vouchers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(30), nullable=False, unique=True, index=True)
    discount_type = Column(discount_type_enum, nullable=False, default="FIXED")
    discount_value = Column(Numeric(12, 2), nullable=False)
    status = Column(voucher_status_enum, nullable=False, default="AVAILABLE")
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

    @property
    def min_spend(self) -> float:
        return getattr(self, "_min_spend", 0.0)

    @min_spend.setter
    def min_spend(self, val: float):
        self._min_spend = float(val or 0.0)

    @property
    def usage_count(self) -> int:
        return getattr(self, "_usage_count", 0)

    @usage_count.setter
    def usage_count(self, val: int):
        self._usage_count = int(val or 0)

    @property
    def max_usage(self) -> int:
        return getattr(self, "_max_usage", 1)

    @max_usage.setter
    def max_usage(self, val: int):
        self._max_usage = int(val or 1)
