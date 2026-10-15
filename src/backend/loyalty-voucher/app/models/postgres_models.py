import enum
from sqlalchemy import Column, String, Integer, DateTime, Numeric, Enum, ForeignKey, Index, JSON
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime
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
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)

class TierRule(Base):
    __tablename__ = 'tier_rules'
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tier = Column(Enum(LoyaltyTierEnum, name="loyalty_tier"), nullable=False)
    minimum_points = Column(Integer, nullable=False)
    minimum_flight_miles = Column(Integer, default=0, nullable=False)
    status = Column(Enum(TierRuleStatusEnum, name="tier_rule_status"), default=TierRuleStatusEnum.ACTIVE, nullable=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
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
    status = Column(Enum(VoucherStatusEnum, name="voucher_status"), default=VoucherStatusEnum.AVAILABLE, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    owner_user_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    used_by_booking_id = Column(UUID(as_uuid=True), nullable=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)

class OutboxMessage(Base):
    __tablename__ = 'outbox_messages'

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_type = Column(String(100), nullable=False)
    routing_key = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    status = Column(String(20), default="PENDING", nullable=False)
    retry_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    published_at = Column(DateTime(timezone=True), nullable=True)

