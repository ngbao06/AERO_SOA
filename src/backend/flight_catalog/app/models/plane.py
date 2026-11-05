from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Identity, Integer, String
from sqlalchemy.dialects.postgresql import ENUM, JSONB

from src.backend.flight_catalog.app.core.database import Base

plane_status_enum = ENUM(
    "ACTIVE",
    "MAINTENANCE",
    "RETIRED",
    "INACTIVE",
    name="plane_status",
    create_type=False,
)


class PlaneModel(Base):
    __tablename__ = "planes"

    id = Column(Integer, Identity(), primary_key=True)
    airline_id = Column(Integer, ForeignKey("airlines.id"), nullable=False, index=True)
    registration_code = Column(String(20), nullable=False, unique=True, index=True)
    max_seats = Column(Integer, nullable=False)
    cabin_layout = Column(JSONB, nullable=False)
    status = Column(plane_status_enum, nullable=False, default="ACTIVE")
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
