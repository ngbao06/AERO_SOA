from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class VoucherCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(..., min_length=3, max_length=20, example="WELCOME100")
    discount_amount: float = Field(..., alias="discountAmount", ge=0, example=100000)
    discount_percent: Optional[float] = Field(None, alias="discountPercent", ge=0, le=100)
    min_spend: float = Field(default=0, alias="minSpend", ge=0, example=1000000)
    max_usage: int = Field(default=1000, alias="maxUsage", ge=1)
    valid_from: str = Field(..., alias="validFrom", example="2026-10-01T00:00:00Z")
    valid_to: str = Field(..., alias="validTo", example="2026-12-31T23:59:59Z")


class VoucherResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: str = Field(..., alias="voucherId")
    code: str
    discount_amount: float = Field(..., alias="discountAmount")
    discount_percent: Optional[float] = Field(None, alias="discountPercent")
    min_spend: float = Field(..., alias="minSpend")
    usage_count: int = Field(..., alias="usageCount")
    max_usage: int = Field(..., alias="maxUsage")
    valid_from: str = Field(..., alias="validFrom")
    valid_to: str = Field(..., alias="validTo")
    status: str = Field(..., example="ACTIVE")


class BulkCreateVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    quantity: int = Field(..., ge=1, le=1000, example=100)
    prefix: str = Field(..., example="SEASON")
    discount_type: str = Field(..., alias="discountType", example="FIXED")
    discount_value: str = Field(..., alias="discountValue", example="100000.00")
    owner_user_id: Optional[str] = Field(None, alias="ownerUserId")
    expires_at: str = Field(..., alias="expiresAt", example="2026-12-31T23:59:59Z")


class BulkVoucherQueuedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    batch_id: str = Field(..., alias="batchId", example="batch_001")
    queued_count: int = Field(..., alias="queuedCount", example=100)
    status: str = Field("QUEUED", example="QUEUED")


class UpdateVoucherStatusRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = Field(..., example="DISABLED")


class VoucherStatusUpdatedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: str = Field(..., alias="voucherId")
    status: str = Field(..., example="DISABLED")


class ValidateVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_code: str = Field(..., alias="voucherCode", example="WELCOME100")
    order_amount: float = Field(..., alias="orderAmount", ge=0, example=1500000)


class ValidateVoucherResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    is_valid: bool = Field(..., alias="isValid")
    discount_applied: float = Field(..., alias="discountApplied", example=100000)
    final_amount: float = Field(..., alias="finalAmount", example=1400000)
    message: Optional[str] = None


class ApplyVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(..., min_length=1, max_length=30, example="WELCOME10")
    booking_id: str = Field(..., alias="bookingId")


class ApplyVoucherData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: str = Field(..., alias="voucherId")
    code: str
    discount_applied: float = Field(..., alias="discountApplied", example=100000)
    booking_id: str = Field(..., alias="bookingId")


class RedeemVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    points: int = Field(..., ge=1, example=500)


class RedeemVoucherData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: str = Field(..., alias="voucherId")
    code: str
    points_deducted: int = Field(..., alias="pointsDeducted", example=500)
    remaining_points: int = Field(..., alias="remainingPoints", example=750)


class RestoreVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: Optional[str] = Field(None, alias="bookingId")
    reason: Optional[str] = Field("Saga compensation", example="Saga compensation")
