from pydantic import BaseModel, Field, ConfigDict, model_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime
from decimal import Decimal
from app.models.postgres_models import DiscountTypeEnum, VoucherStatusEnum

class VoucherBase(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    discount_type: DiscountTypeEnum = Field(serialization_alias="discountType", validation_alias="discountType")
    discount_value: Decimal = Field(gt=0, serialization_alias="discountValue", validation_alias="discountValue")
    expires_at: datetime = Field(serialization_alias="expiresAt", validation_alias="expiresAt")
    owner_user_id: Optional[UUID] = Field(default=None, serialization_alias="ownerUserId", validation_alias="ownerUserId")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    @model_validator(mode="after")
    def validate_percent_constraint(self):
        if self.discount_type == DiscountTypeEnum.PERCENT and self.discount_value > 100:
            raise ValueError("Discount value cannot exceed 100 when discount type is PERCENT")
        return self

class VoucherCreate(VoucherBase):
    pass

class VoucherBulkCreate(BaseModel):
    vouchers: List[VoucherCreate]

class VoucherStatusUpdate(BaseModel):
    status: VoucherStatusEnum

    model_config = ConfigDict(populate_by_name=True)

class VoucherResponse(VoucherBase):
    id: UUID
    status: VoucherStatusEnum
    used_by_booking_id: Optional[UUID] = Field(default=None, serialization_alias="usedByBookingId")
    used_at: Optional[datetime] = Field(default=None, serialization_alias="usedAt")
    created_at: datetime = Field(serialization_alias="createdAt")
    updated_at: datetime = Field(serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class ValidateVoucherRequest(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    booking_id: UUID = Field(validation_alias="bookingId")
    order_amount: Optional[Decimal] = Field(default=None, validation_alias="orderAmount")

    model_config = ConfigDict(populate_by_name=True)

class VoucherValidationData(BaseModel):
    voucher_id: UUID = Field(serialization_alias="voucherId")
    code: str
    discount_amount: str = Field(serialization_alias="discountAmount")
    discount_type: str = Field(serialization_alias="discountType")
    final_estimated_amount: str = Field(serialization_alias="finalEstimatedAmount")

    model_config = ConfigDict(populate_by_name=True)
