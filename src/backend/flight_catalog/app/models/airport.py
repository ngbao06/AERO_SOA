from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Identity, Integer, String
from sqlalchemy.dialects.postgresql import ENUM

from src.backend.flight_catalog.app.core.database import Base

airport_status_enum = ENUM(
    "ACTIVE",
    "UNDER_MAINTENANCE",
    "INACTIVE",
    name="airport_status",
    create_type=False,
)


class AirportModel(Base):
    __tablename__ = "airports"

    id = Column(Integer, Identity(), primary_key=True)
    iata_code = Column(String(3), nullable=False, unique=True, index=True)
    icao_code = Column(String(4), nullable=False, unique=True, index=True)
    name = Column(String(255), nullable=False)
    city = Column(String(100), nullable=False)
    country = Column(String(100), nullable=False)
    timezone = Column(String(64), nullable=False, default="Asia/Ho_Chi_Minh")
    status = Column(airport_status_enum, nullable=False, default="ACTIVE")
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
