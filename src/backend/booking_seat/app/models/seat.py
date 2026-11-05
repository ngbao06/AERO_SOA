from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Identity, Integer, String
from sqlalchemy.dialects.postgresql import ENUM

from src.backend.booking_seat.app.core.database import Base

cabin_class_enum = ENUM(
    "ECONOMY",
    "BUSINESS",
    name="cabin_class",
    create_type=False,
)

seat_status_enum = ENUM(
    "AVAILABLE",
    "LOCKED",
    "SOLD",
    "BLOCKED",
    name="seat_status",
    create_type=False,
)


class SeatModel(Base):
    __tablename__ = "seats"

    id = Column(Integer, Identity(), primary_key=True)
    flight_id = Column(Integer, nullable=False, index=True)
    seat_number = Column(String(5), nullable=False)
    cabin_class = Column(cabin_class_enum, nullable=False, default="ECONOMY")
    status = Column(seat_status_enum, nullable=False, default="AVAILABLE")
    lock_token = Column(String(64), nullable=True)
    locked_until = Column(DateTime(timezone=True), nullable=True)
    version = Column(Integer, nullable=False, default=0)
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
