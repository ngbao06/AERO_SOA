import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import ENUM, UUID
from sqlalchemy.orm import relationship

from src.backend.booking_seat.app.core.database import Base

ticket_status_enum = ENUM(
    "LOCKED", "ISSUED", "VOIDED", "USED",
    name="ticket_status",
    create_type=False,
)

ticket_cabin_class_enum = ENUM(
    "ECONOMY", "BUSINESS",
    name="cabin_class",
    create_type=False,
)


class TicketModel(Base):
    __tablename__ = "tickets"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id = Column(UUID(as_uuid=True), ForeignKey("bookings.id"), nullable=False, index=True)
    seat_id = Column(UUID(as_uuid=True), ForeignKey("seats.id"), nullable=False)
    pnr_code = Column(String(10), nullable=False, index=True)
    status = Column(ticket_status_enum, nullable=False, default="LOCKED")
    cabin_class = Column(ticket_cabin_class_enum, nullable=False, default="ECONOMY")
    passenger_full_name = Column(String(255), nullable=False)
    passenger_identity_document = Column(String(2048), nullable=True)
    issued_at = Column(DateTime(timezone=True), nullable=True)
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

    seat = relationship("SeatModel", lazy="selectin")
