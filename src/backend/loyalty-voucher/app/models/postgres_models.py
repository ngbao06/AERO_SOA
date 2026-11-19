import enum
from sqlalchemy import Column, String, Integer, DateTime, Numeric, Enum, ForeignKey, Index, JSON, CheckConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from datetime import datetime, timezone
import uuid
from app.models import Base

class LoyaltyTierEnum(str, enum.Enum):
    SILVER = "SILVER"
    GOLD = "GOLD"
    DIAMOND = "DIAMOND"

class DiscountTypeEnum(str, enum.Enum):
    PERCENT = "PERCENT"
    FIXED = "FIXED"

class VoucherStatusEnum(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    USED = "USED"
    EXPIRED = "EXPIRED"
    CANCELLED = "CANCELLED"

class TierRuleStatusEnum(str, enum.Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"

class LoyaltyMember(Base):
    __tablename__ = 'loyalty_members'
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    tier = Column(Enum(LoyaltyTierEnum, name="loyalty_tier"), default=LoyaltyTierEnum.SILVER, nullable=False)
    points_balance = Column(Integer, default=0, nullable=False)
    flight_miles = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    __table_args__ = (
        CheckConstraint("points_balance >= 0", name="loyalty_members_points_balance_check"),
        CheckConstraint("flight_miles >= 0", name="loyalty_members_flight_miles_check"),
        Index("uq_loyalty_members_user_active", "user_id", unique=True,
              postgresql_where="deleted_at IS NULL"),
    )


class LoyaltyCommandReceipt(Base):
    __tablename__ = "loyalty_command_receipts"

    command_id = Column(UUID(as_uuid=True), primary_key=True)
    operation_key = Column(String(100), nullable=False, unique=True)
    request_hash = Column(String(64), nullable=False)
    result_event = Column(JSONB, nullable=False)
    audit_payload = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

class TierRule(Base):
    __tablename__ = 'tier_rules'
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tier = Column(Enum(LoyaltyTierEnum, name="loyalty_tier"), nullable=False)
    minimum_points = Column(Integer, nullable=False)
    minimum_flight_miles = Column(Integer, default=0, nullable=False)
    status = Column(Enum(TierRuleStatusEnum, name="tier_rule_status"), default=TierRuleStatusEnum.ACTIVE, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index('uix_tier_rules_tier_active', 'tier', unique=True, postgresql_where="status = 'ACTIVE' AND deleted_at IS NULL"),
    )

class Voucher(Base):
    __tablename__ = 'vouchers'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(30), nullable=False, index=True)
    discount_type = Column(Enum(DiscountTypeEnum, name="discount_type"), nullable=False)
    discount_value = Column(Numeric(12, 2), nullable=False)
    points_cost = Column(Integer, default=0, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)


class VoucherMember(Base):
    __tablename__ = 'vouchers_members'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    voucher_id = Column(UUID(as_uuid=True), ForeignKey('vouchers.id'), nullable=False, index=True)
    code = Column(String(30), nullable=False, index=True)
    discount_type = Column(Enum(DiscountTypeEnum, name="discount_type"), nullable=False)
    discount_value = Column(Numeric(12, 2), nullable=False)
    status = Column(Enum(VoucherStatusEnum, name="voucher_status"), default=VoucherStatusEnum.AVAILABLE, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    owner_user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    used_by_booking_id = Column(UUID(as_uuid=True), nullable=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)

