import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import ENUM, JSONB, UUID

from src.backend.payment.app.core.database import Base

payment_method_enum = ENUM(
    "BANK_TRANSFER", "VNPAY", "MOMO",
    name="payment_method",
    create_type=False,
)

payment_status_enum = ENUM(
    "PROCESSING", "COMPLETED", "FAILED", "CANCELLED", "REFUNDED",
    name="payment_status",
    create_type=False,
)

transaction_type_enum = ENUM(
    "PAYMENT", "REFUND",
    name="transaction_type",
    create_type=False,
)

transaction_status_enum = ENUM(
    "PENDING", "SUCCESS", "FAILED",
    name="transaction_status",
    create_type=False,
)

refund_status_enum = ENUM(
    "PENDING", "COMPLETED", "FAILED",
    name="refund_status",
    create_type=False,
)


class PaymentModel(Base):
    __tablename__ = "payments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    idempotency_key = Column(String(100), nullable=False, unique=True, index=True)
    amount = Column(Numeric(12, 2), nullable=False)
    method = Column(payment_method_enum, nullable=False, default="VNPAY")
    status = Column(payment_status_enum, nullable=False, default="PROCESSING", index=True)
    provider_transaction_id = Column(String(255), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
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


class PaymentTransactionModel(Base):
    __tablename__ = "payment_transactions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    payment_id = Column(UUID(as_uuid=True), ForeignKey("payments.id"), nullable=False, index=True)
    type = Column(transaction_type_enum, nullable=False, default="PAYMENT")
    amount = Column(Numeric(12, 2), nullable=False)
    status = Column(transaction_status_enum, nullable=False, default="PENDING")
    provider_transaction_id = Column(String(255), nullable=True)
    raw_response = Column(JSONB, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


class RefundModel(Base):
    __tablename__ = "refunds"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    payment_id = Column(UUID(as_uuid=True), ForeignKey("payments.id"), nullable=False, index=True)
    amount = Column(Numeric(12, 2), nullable=False)
    reason = Column(String(255), nullable=False)
    status = Column(refund_status_enum, nullable=False, default="PENDING")
    provider_refund_id = Column(String(255), nullable=True)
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
