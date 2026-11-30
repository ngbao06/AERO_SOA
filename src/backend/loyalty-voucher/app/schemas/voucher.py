from pydantic import BaseModel, Field, ConfigDict, model_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime, timezone
from decimal import Decimal
from app.models.postgres_models import DiscountTypeEnum, VoucherStatusEnum

class VoucherBase(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    discount_type: DiscountTypeEnum = Field(serialization_alias="discountType", validation_alias="discountType")
    discount_value: Decimal = Field(gt=0, serialization_alias="discountValue", validation_alias="discountValue")
    points_cost: int = Field(default=0, ge=0, serialization_alias="pointsCost", validation_alias="pointsCost")
    expires_at: datetime = Field(serialization_alias="expiresAt", validation_alias="expiresAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @model_validator(mode="after")
    def validate_percent_constraint(self):
        if self.discount_type == DiscountTypeEnum.PERCENT and self.discount_value > 100:
            raise ValueError("Discount value cannot exceed 100 when discount type is PERCENT")
        return self

class VoucherCreate(VoucherBase):
    owner_user_id: Optional[UUID] = Field(default=None, validation_alias="ownerUserId")

    @model_validator(mode="after")
    def validate_expiry(self):
        if self.expires_at.tzinfo is None:
            self.expires_at = self.expires_at.replace(tzinfo=timezone.utc)
        if self.expires_at <= datetime.now(timezone.utc):
            raise ValueError("Expires at must be in the future")
        return self

class VoucherBulkCreate(BaseModel):
    quantity: int = Field(gt=0, le=1000)
    prefix: str
    discount_type: DiscountTypeEnum = Field(validation_alias="discountType")
    discount_value: Decimal = Field(gt=0, validation_alias="discountValue")
    points_cost: int = Field(default=0, ge=0, validation_alias="pointsCost")
    expires_at: datetime = Field(validation_alias="expiresAt")

    model_config = ConfigDict(populate_by_name=True)

    @model_validator(mode="after")
    def validate_percent_constraint(self):
        if self.discount_type == DiscountTypeEnum.PERCENT and self.discount_value > 100:
            raise ValueError("Discount value cannot exceed 100 when discount type is PERCENT")
        return self

    @model_validator(mode="after")
    def validate_expiry(self):
        if self.expires_at.tzinfo is None:
            self.expires_at = self.expires_at.replace(tzinfo=timezone.utc)
        if self.expires_at <= datetime.now(timezone.utc):
            raise ValueError("Expires at must be in the future")
        return self

class VoucherBulkResponse(BaseModel):
    campaign_id: UUID = Field(serialization_alias="campaignId")
    quantity: int
    status: str

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class VoucherStatusUpdate(BaseModel):
    status: VoucherStatusEnum
    reason: str = Field(min_length=3, max_length=255)

    model_config = ConfigDict(populate_by_name=True)

class AssignVoucherRequest(BaseModel):
    user_id: UUID = Field(validation_alias="userId")

    model_config = ConfigDict(populate_by_name=True)

class VoucherStatusUpdateResponse(BaseModel):
    voucher_id: UUID = Field(serialization_alias="voucherId")
    status: str
    updated_at: datetime = Field(serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True)

class VoucherCreateResponse(BaseModel):
    id: UUID
    code: str
    discount_type: str = Field(serialization_alias="discountType")
    discount_value: Decimal = Field(serialization_alias="discountValue")
    points_cost: int = Field(default=0, serialization_alias="pointsCost")
    status: str = "AVAILABLE"
    owner_user_id: Optional[UUID] = Field(default=None, serialization_alias="ownerUserId")
    expires_at: datetime = Field(serialization_alias="expiresAt")

    model_config = ConfigDict(populate_by_name=True)

class VoucherResponse(VoucherBase):
    id: UUID
    status: VoucherStatusEnum = VoucherStatusEnum.AVAILABLE
    owner_user_id: Optional[UUID] = Field(default=None, serialization_alias="ownerUserId")
    used_by_booking_id: Optional[UUID] = Field(default=None, serialization_alias="usedByBookingId")
    used_at: Optional[datetime] = Field(default=None, serialization_alias="usedAt")
    created_at: Optional[datetime] = Field(default=None, serialization_alias="createdAt")
    updated_at: Optional[datetime] = Field(default=None, serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)


class VoucherMemberResponse(BaseModel):
    id: UUID
    voucher_id: UUID = Field(serialization_alias="voucherId")
    code: str
    discount_type: DiscountTypeEnum = Field(serialization_alias="discountType")
    discount_value: Decimal = Field(serialization_alias="discountValue")
    status: VoucherStatusEnum
    expires_at: datetime = Field(serialization_alias="expiresAt")
    owner_user_id: UUID = Field(serialization_alias="ownerUserId")
    used_by_booking_id: Optional[UUID] = Field(default=None, serialization_alias="usedByBookingId")
    used_at: Optional[datetime] = Field(default=None, serialization_alias="usedAt")
    created_at: datetime = Field(serialization_alias="createdAt")
    updated_at: datetime = Field(serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class ValidateVoucherRequest(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    booking_id: UUID = Field(validation_alias="bookingId")
    order_amount: Optional[Decimal] = Field(default=None, gt=0, validation_alias="orderAmount")

    model_config = ConfigDict(populate_by_name=True)

class VoucherValidationData(BaseModel):
    voucher_id: UUID = Field(serialization_alias="voucherId")
    code: str
    discount_type: str = Field(serialization_alias="discountType")
    discount_value: Decimal = Field(serialization_alias="discountValue")
    discount_amount: Optional[Decimal] = Field(default=None, serialization_alias="discountAmount")
    final_estimated_amount: Optional[Decimal] = Field(default=None, serialization_alias="finalEstimatedAmount")
    expires_at: datetime = Field(serialization_alias="expiresAt")

    model_config = ConfigDict(populate_by_name=True)

class RedeemVoucherRequest(BaseModel):
    points: Optional[int] = Field(default=None, gt=0)

    model_config = ConfigDict(populate_by_name=True)

class RedeemVoucherResponse(BaseModel):
    voucher_id: UUID = Field(serialization_alias="voucherId")
    code: str
    points_spent: int = Field(serialization_alias="pointsSpent")
    remaining_points: int = Field(serialization_alias="remainingPoints")
    status: str
    expires_at: datetime = Field(serialization_alias="expiresAt")
    ledger_reference: UUID = Field(serialization_alias="ledgerReference")

    model_config = ConfigDict(populate_by_name=True)

class ApplyVoucherRequest(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    booking_id: UUID = Field(validation_alias="bookingId")
    user_id: Optional[UUID] = Field(default=None, validation_alias="userId")

    model_config = ConfigDict(populate_by_name=True)

class ApplyVoucherResponse(BaseModel):
    voucher_id: UUID = Field(serialization_alias="voucherId")
    code: str
    discount_type: str = Field(serialization_alias="discountType")
    discount_value: Decimal = Field(serialization_alias="discountValue")
    discount_amount: Optional[Decimal] = Field(default=None, serialization_alias="discountAmount")
    final_amount: Optional[Decimal] = Field(default=None, serialization_alias="finalAmount")
    status: str
    booking_id: UUID = Field(serialization_alias="bookingId")

    model_config = ConfigDict(populate_by_name=True)

class RestoreVoucherRequest(BaseModel):
    booking_id: Optional[UUID] = Field(default=None, validation_alias="bookingId")
    operation_key: Optional[str] = Field(default=None, validation_alias="operationKey")

    model_config = ConfigDict(populate_by_name=True)


class ApplyVoucherCommandPayload(BaseModel):
    bookingId: UUID
    userId: UUID
    amountSnapshot: str = Field(pattern=r"^[0-9]+(\.[0-9]{1,2})?$")
    voucherId: Optional[UUID] = None
    voucherCode: Optional[str] = Field(default=None, min_length=1, max_length=30)

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def validate_voucher_reference(cls, value):
        if isinstance(value, dict):
            if not value.get("voucherId") and not value.get("voucherCode"):
                raise ValueError("voucherId or voucherCode is required")
            for name in ("voucherId", "voucherCode"):
                if name in value and value[name] is None:
                    raise ValueError(f"{name} cannot be null")
        return value


class RestoreVoucherCommandPayload(BaseModel):
    bookingId: UUID
    voucherId: UUID
    operationKey: str = Field(min_length=1)

    model_config = ConfigDict(extra="forbid")

