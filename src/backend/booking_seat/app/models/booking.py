import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Numeric, String
from sqlalchemy.dialects.postgresql import ENUM, UUID

from src.backend.booking_seat.app.core.database import Base

booking_status_enum = ENUM(
    "PENDING_PAYMENT", "CONFIRMED", "PAYMENT_FAILED", "EXPIRED", "CANCELLED",
    name="booking_status",
    create_type=False,
)


class BookingModel(Base):
    __tablename__ = "bookings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    flight_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    voucher_id = Column(UUID(as_uuid=True), nullable=True)
    status = Column(booking_status_enum, nullable=False, default="PENDING_PAYMENT", index=True)
    subtotal_amount = Column(Numeric(12, 2), nullable=False)
    discount_amount = Column(Numeric(12, 2), nullable=False, default=0)
    total_amount = Column(Numeric(12, 2), nullable=False)
    saga_id = Column(UUID(as_uuid=True), nullable=False, default=uuid.uuid4, unique=True)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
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
