import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Column, DateTime, String
from sqlalchemy.dialects.postgresql import UUID

from src.backend.booking_seat.app.core.database import Base


class SeatModel(Base):
    __tablename__ = "seats"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    flight_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    seat_number = Column(String(5), nullable=False)
    cabin_class = Column(String(20), nullable=False, default="ECONOMY")
    status = Column(String(20), nullable=False, default="AVAILABLE")
    lock_token = Column(UUID(as_uuid=True), nullable=True)
    locked_until = Column(DateTime(timezone=True), nullable=True)
    version = Column(BigInteger, nullable=False, default=0)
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
