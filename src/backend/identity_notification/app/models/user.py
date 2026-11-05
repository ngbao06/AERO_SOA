from datetime import datetime, timezone

from sqlalchemy import Column, Date, DateTime, Identity, Integer, String, Text
from sqlalchemy.dialects.postgresql import ENUM

from src.backend.identity_notification.app.core.database import Base

user_role_enum = ENUM(
    "PASSENGER",
    "GATE_AGENT",
    "ADMIN",
    name="user_role",
    create_type=False,
)

user_status_enum = ENUM(
    "PENDING_VERIFICATION",
    "ACTIVE",
    "SUSPENDED",
    "INACTIVE",
    name="user_status",
    create_type=False,
)


class UserModel(Base):
    __tablename__ = "users"

    id = Column(Integer, Identity(), primary_key=True)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=True)
    full_name = Column(String(255), nullable=False)
    phone = Column(String(30), nullable=True)
    date_of_birth = Column(Date, nullable=True)
    identity_document_encrypted = Column(Text, nullable=True)
    role = Column(user_role_enum, nullable=False, default="PASSENGER")
    status = Column(user_status_enum, nullable=False, default="PENDING_VERIFICATION")
    google_id = Column(String(255), nullable=True)
    email_verified_at = Column(DateTime(timezone=True), nullable=True)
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
