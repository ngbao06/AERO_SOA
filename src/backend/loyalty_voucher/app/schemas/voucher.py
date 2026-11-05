from typing import Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from src.backend.shared.public_id import BookingId, UserId, VoucherId


class VoucherCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(..., min_length=1, max_length=30, example="WELCOME10")
    discount_type: str = Field(
        default="FIXED",
        validation_alias=AliasChoices("discountType", "discount_type"),
        serialization_alias="discountType",
        example="PERCENT",
    )
    discount_value: str = Field(
        ...,
        validation_alias=AliasChoices(
            "discountValue", "discountAmount", "discount_value", "discount_amount"
        ),
        serialization_alias="discountValue",
        example="10.00",
    )
    owner_user_id: Optional[UserId] = Field(None, alias="ownerUserId")
    expires_at: str = Field(
        ...,
        validation_alias=AliasChoices("expiresAt", "validTo", "expires_at", "valid_to"),
        serialization_alias="expiresAt",
        example="2026-12-31T23:59:59Z",
    )
    min_spend: float = Field(default=0, alias="minSpend", ge=0, example=1000000)
    max_usage: int = Field(default=1000, alias="maxUsage", ge=1)
    valid_from: Optional[str] = Field(None, alias="validFrom", example="2026-10-01T00:00:00Z")

    @property
    def discount_amount(self) -> float:
        try:
            return float(self.discount_value)
        except (ValueError, TypeError):
            return 0.0

    @property
    def valid_to(self) -> str:
        return self.expires_at

    @property
    def discount_percent(self) -> Optional[float]:
        if self.discount_type.upper() in ("PERCENT", "PERCENTAGE"):
            try:
                return float(self.discount_value)
            except (ValueError, TypeError):
                return None
        return None


class VoucherResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[VoucherId] = Field(None, alias="id")
    voucher_id: VoucherId = Field(..., alias="voucherId")
    code: str
    discount_type: Optional[str] = Field(None, alias="discountType")
    discount_value: Optional[float] = Field(None, alias="discountValue")
    discount_amount: float = Field(..., alias="discountAmount")
    discount_percent: Optional[float] = Field(None, alias="discountPercent")
    min_spend: float = Field(..., alias="minSpend")
    usage_count: int = Field(..., alias="usageCount")
    max_usage: int = Field(..., alias="maxUsage")
    valid_from: str = Field(..., alias="validFrom")
    valid_to: str = Field(..., alias="validTo")
    expires_at: Optional[str] = Field(None, alias="expiresAt")
    status: str = Field(..., example="ACTIVE")


class BulkCreateVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    quantity: int = Field(..., ge=1, le=1000, example=100)
    prefix: str = Field(..., example="SEASON")
    discount_type: str = Field(..., alias="discountType", example="FIXED")
    discount_value: str = Field(..., alias="discountValue", example="100000.00")
    owner_user_id: Optional[UserId] = Field(None, alias="ownerUserId")
    expires_at: str = Field(..., alias="expiresAt", example="2026-12-31T23:59:59Z")


class BulkVoucherQueuedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    batch_id: str = Field(..., alias="batchId", example="batch_001")
    queued_count: int = Field(..., alias="queuedCount", example=100)
    status: str = Field("QUEUED", example="QUEUED")


class UpdateVoucherStatusRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str = Field(..., example="DISABLED")
    reason: Optional[str] = Field("Status updated by administrator", example="Cancelled by admin")


class VoucherStatusUpdatedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: VoucherId = Field(..., alias="voucherId")
    status: str = Field(..., example="DISABLED")


class ValidateVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(
        ...,
        validation_alias=AliasChoices("code", "voucherCode", "voucher_code"),
        serialization_alias="code",
        min_length=1,
        max_length=30,
        example="WELCOME10",
    )
    booking_id: Optional[BookingId] = Field(
        default=None,
        validation_alias=AliasChoices("bookingId", "booking_id"),
        serialization_alias="bookingId",
        example="BKG-0123",
    )
    order_amount: Optional[float] = Field(
        None,
        validation_alias=AliasChoices("orderAmount", "order_amount"),
        serialization_alias="orderAmount",
        ge=0,
        example=1500000,
    )

    @property
    def voucher_code(self) -> str:
        return self.code


class ValidateVoucherResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    is_valid: bool = Field(..., alias="isValid")
    discount_applied: float = Field(..., alias="discountApplied", example=100000)
    final_amount: float = Field(..., alias="finalAmount", example=1400000)
    message: Optional[str] = None


class ApplyVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(..., min_length=1, max_length=30, example="WELCOME10")
    booking_id: BookingId = Field(..., alias="bookingId", example="BKG-0123")


class ApplyVoucherData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: VoucherId = Field(..., alias="voucherId")
    code: str
    discount_type: str = Field(..., alias="discountType")
    discount_value: str = Field(..., alias="discountValue")
    discount_amount: Optional[str] = Field(None, alias="discountAmount")
    final_amount: Optional[str] = Field(None, alias="finalAmount")
    status: str
    booking_id: BookingId = Field(..., alias="bookingId")

    @property
    def discount_applied(self) -> float:
        if self.discount_amount is not None:
            try:
                return float(self.discount_amount)
            except ValueError:
                pass
        try:
            return float(self.discount_value)
        except ValueError:
            return 0.0


class InternalApplyVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_code: str = Field(
        ..., alias="voucherCode", min_length=1, max_length=30, example="WELCOME10"
    )
    booking_id: BookingId = Field(..., alias="bookingId")
    user_id: Optional[UserId] = Field(None, alias="userId")
    amount: float = Field(..., ge=0)


class RedeemVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    points: int = Field(..., ge=1, example=500)


class RedeemVoucherData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: VoucherId = Field(..., alias="voucherId")
    code: str
    points_deducted: int = Field(..., alias="pointsDeducted", example=500)
    remaining_points: int = Field(..., alias="remainingPoints", example=750)


class RestoreVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: Optional[BookingId] = Field(None, alias="bookingId")
    operation_key: Optional[str] = Field(None, alias="operationKey")


class InternalRestoreVoucherRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_id: VoucherId = Field(..., alias="voucherId")
    booking_id: BookingId = Field(..., alias="bookingId")
    saga_id: str = Field(..., alias="sagaId")
    reason: str = Field("Saga compensation", example="Saga compensation")
