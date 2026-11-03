import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID

from src.backend.flight_catalog.app.core.database import Base


class PlaneModel(Base):
    __tablename__ = "planes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    airline_id = Column(UUID(as_uuid=True), ForeignKey("airlines.id"), nullable=False, index=True)
    registration_code = Column(String(20), nullable=False, unique=True, index=True)
    max_seats = Column(Integer, nullable=False)
    cabin_layout = Column(JSONB, nullable=False)
    status = Column(String(50), nullable=False, default="ACTIVE")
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
