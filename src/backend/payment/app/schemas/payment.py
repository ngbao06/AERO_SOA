from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import BookingId, PaymentId


class CreatePaymentRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: BookingId = Field(..., alias="bookingId")
    method: Optional[str] = Field(None, example="VNPAY")
    provider: Optional[str] = Field(None, example="VNPAY")
    return_url: Optional[str] = Field(None, alias="returnUrl")

    @property
    def effective_method(self) -> str:
        return (self.method or self.provider or "VNPAY").upper()


class CreatePaymentUrlRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: BookingId = Field(..., alias="bookingId")
    method: Optional[str] = Field(None, example="VNPAY")
    provider: Optional[str] = Field(None, example="VNPAY")
    return_url: Optional[str] = Field(None, alias="returnUrl")

    @property
    def effective_method(self) -> str:
        return (self.method or self.provider or "VNPAY").upper()


class CreatePaymentUrlResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: PaymentId = Field(..., alias="paymentId")
    id: Optional[PaymentId] = Field(None)
    booking_id: Optional[BookingId] = Field(None, alias="bookingId")
    payment_url: str = Field(..., alias="paymentUrl")
    checkout_url: Optional[str] = Field(None, alias="checkoutUrl")
    method: Optional[str] = Field(None, example="VNPAY")
    provider: Optional[str] = Field(None, example="VNPAY")
    status: str = Field(default="PROCESSING")
    amount: float
    expires_at: Optional[str] = Field(None, alias="expiresAt")

    def model_post_init(self, __context) -> None:
        if not self.id:
            self.id = self.payment_id


class PaymentDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: PaymentId = Field(..., alias="paymentId")
    booking_id: BookingId = Field(..., alias="bookingId")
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

    payment_id: PaymentId = Field(..., alias="paymentId")
    status: str = Field("CANCELLED", example="CANCELLED")


class RefundRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    reason: str = Field(..., example="Customer cancellation requested")


class RefundResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: PaymentId = Field(..., alias="paymentId")
    refund_amount: float = Field(..., alias="refundAmount")
    status: str = Field(..., example="REFUNDED")


class MockCheckoutRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: PaymentId = Field(..., alias="paymentId")
    status: str = Field("COMPLETED", example="COMPLETED")  # COMPLETED or FAILED


class CallbackAcceptedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    accepted: bool = Field(..., example=True)
    duplicate: bool = Field(..., example=False)


class VNPayIpnAck(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    rsp_code: str = Field(..., alias="RspCode", example="00")
    message: str = Field(..., alias="Message", example="Confirm Success")


class MoMoIpnAck(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    partner_code: str = Field(..., alias="partnerCode")
    order_id: str = Field(..., alias="orderId")
    result_code: int = Field(..., alias="resultCode", example=0)
    message: str = Field(..., example="Confirm Success")
    response_time: int = Field(..., alias="responseTime")
