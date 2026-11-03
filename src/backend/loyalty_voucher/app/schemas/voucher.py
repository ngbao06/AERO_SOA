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


class ApplyVoucherInternalRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_code: str = Field(..., alias="voucherCode")
    booking_id: str = Field(..., alias="bookingId")
    order_amount: float = Field(..., alias="orderAmount")


class RestoreVoucherInternalRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_code: str = Field(..., alias="voucherCode")
    booking_id: str = Field(..., alias="bookingId")
