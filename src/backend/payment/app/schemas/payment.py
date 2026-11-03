from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CreatePaymentRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: str = Field(..., alias="bookingId")
    provider: str = Field("VNPAY", example="VNPAY")  # VNPAY, MOMO, MOCK
    return_url: Optional[str] = Field(None, alias="returnUrl")


class CreatePaymentUrlRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: str = Field(..., alias="bookingId")
    provider: str = Field(..., example="VNPAY")  # VNPAY, MOMO, MOCK
    return_url: Optional[str] = Field(None, alias="returnUrl")


class CreatePaymentUrlResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: str = Field(..., alias="paymentId")
    payment_url: str = Field(..., alias="paymentUrl")
    provider: str
    amount: float
    expires_at: Optional[str] = Field(None, alias="expiresAt")


class PaymentDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: str = Field(..., alias="paymentId")
    booking_id: str = Field(..., alias="bookingId")
    amount: float
    provider: str
    status: str = Field(..., example="COMPLETED")  # PENDING, COMPLETED, FAILED, REFUNDED, CANCELLED
    transaction_id: Optional[str] = Field(None, alias="transactionId")
    created_at: Optional[str] = Field(None, alias="createdAt")
    paid_at: Optional[str] = Field(None, alias="paidAt")


class CancelPaymentRequest(BaseModel):
    reason: Optional[str] = Field("Payment timeout", example="Payment timeout")


class CancelPaymentResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: str = Field(..., alias="paymentId")
    status: str = Field("CANCELLED", example="CANCELLED")


class RefundRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    reason: str = Field(..., example="Customer cancellation requested")


class RefundResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: str = Field(..., alias="paymentId")
    refund_amount: float = Field(..., alias="refundAmount")
    status: str = Field(..., example="REFUNDED")


class MockCheckoutRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: str = Field(..., alias="paymentId")
    status: str = Field("COMPLETED", example="COMPLETED")  # COMPLETED or FAILED
