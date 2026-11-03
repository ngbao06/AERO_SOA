import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import ENUM, UUID
from sqlalchemy.orm import relationship

from src.backend.flight_catalog.app.core.database import Base
from src.backend.flight_catalog.app.models.airline import AirlineModel
from src.backend.flight_catalog.app.models.airport import AirportModel
from src.backend.flight_catalog.app.models.plane import PlaneModel

flight_status_enum = ENUM(
    "SCHEDULED", "DELAYED", "BOARDING", "DEPARTED", "CANCELLED",
    name="flight_status",
    create_type=False,
)


class FlightModel(Base):
    __tablename__ = "flights"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    flight_number = Column(String(10), nullable=False, index=True)
    airline_id = Column(UUID(as_uuid=True), ForeignKey("airlines.id"), nullable=False, index=True)
    plane_id = Column(UUID(as_uuid=True), ForeignKey("planes.id"), nullable=False, index=True)
    departure_airport_id = Column(UUID(as_uuid=True), ForeignKey("airports.id"), nullable=False, index=True)
    arrival_airport_id = Column(UUID(as_uuid=True), ForeignKey("airports.id"), nullable=False, index=True)
    departure_time = Column(DateTime(timezone=True), nullable=False, index=True)
    arrival_time = Column(DateTime(timezone=True), nullable=False)
    status = Column(flight_status_enum, nullable=False, default="SCHEDULED", index=True)
    base_price_economy = Column(Numeric(12, 2), nullable=False, default=1500000.0)
    base_price_business = Column(Numeric(12, 2), nullable=False, default=3500000.0)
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

    airline = relationship("AirlineModel", lazy="selectin")
    plane = relationship("PlaneModel", lazy="selectin")
    departure_airport = relationship("AirportModel", foreign_keys=[departure_airport_id], lazy="selectin")
    arrival_airport = relationship("AirportModel", foreign_keys=[arrival_airport_id], lazy="selectin")
