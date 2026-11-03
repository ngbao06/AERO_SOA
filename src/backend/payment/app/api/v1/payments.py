from typing import Optional

from fastapi import APIRouter, Header, Path, Request, status

from src.backend.payment.app.schemas.payment import (
    CancelPaymentRequest,
    CancelPaymentResponseData,
    CreatePaymentRequest,
    CreatePaymentUrlRequest,
    CreatePaymentUrlResponseData,
    MockCheckoutRequest,
    PaymentDetailResponseData,
    RefundRequest,
    RefundResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(tags=["Payments"])


@router.post(
    "/payments",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CreatePaymentUrlResponseData],
)
async def create_payment(
    req: CreatePaymentRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
):
    raise NotImplementedException(
        "Payment creation requires authoritative booking price verification and Redis idempotency locking, not implemented yet in Sprint 2."
    )


@router.post(
    "/payments/create-url",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CreatePaymentUrlResponseData],
)
async def create_payment_url(
    req: CreatePaymentUrlRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
):
    raise NotImplementedException(
        "Payment URL creation requires authoritative booking price verification, not implemented yet in Sprint 2."
    )


@router.get("/payments/{paymentId}", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def get_payment_detail(payment_id: str = Path(..., alias="paymentId")):
    raise NotImplementedException("Payment lookup is not implemented yet in Sprint 2.")


@router.get(
    "/bookings/{bookingId}/payment", response_model=ResponseEnvelope[PaymentDetailResponseData]
)
async def get_booking_payment(booking_id: str = Path(..., alias="bookingId")):
    raise NotImplementedException("Booking payment lookup is not implemented yet in Sprint 2.")


@router.post(
    "/payments/{paymentId}/cancel", response_model=ResponseEnvelope[CancelPaymentResponseData]
)
async def cancel_payment(
    payment_id: str = Path(..., alias="paymentId"),
    req: Optional[CancelPaymentRequest] = None,
):
    raise NotImplementedException("Payment session cancellation not implemented yet in Sprint 2.")


@router.post(
    "/payments/{paymentId}/refund", response_model=ResponseEnvelope[RefundResponseData]
)
async def refund_payment(
    payment_id: str = Path(..., alias="paymentId"),
    req: Optional[RefundRequest] = None,
):
    raise NotImplementedException(
        "Payment refunds require gateway settlement integration, not implemented yet in Sprint 2."
    )


@router.post("/payments/providers/{provider}/callback")
async def provider_callback(
    provider: str = Path(..., alias="provider"),
    request: Request = None,
):
    raise NotImplementedException(
        f"Provider callback verification for {provider} not implemented yet in Sprint 2."
    )


@router.get("/payments/vnpay-ipn")
async def vnpay_ipn_get(request: Request):
    raise NotImplementedException("VNPay IPN webhook handler not implemented yet in Sprint 2.")


@router.post("/payments/vnpay-ipn")
async def vnpay_ipn_post(request: Request):
    raise NotImplementedException("VNPay IPN webhook handler not implemented yet in Sprint 2.")


@router.get("/payments/momo-ipn")
async def momo_ipn_get(request: Request):
    raise NotImplementedException("MoMo IPN webhook handler not implemented yet in Sprint 2.")


@router.post("/payments/momo-ipn")
async def momo_ipn_post(request: Request):
    raise NotImplementedException("MoMo IPN webhook handler not implemented yet in Sprint 2.")


@router.post("/payments/webhook/ipn")
async def generic_webhook_ipn(request: Request):
    raise NotImplementedException("Generic Webhook IPN handler not implemented yet in Sprint 2.")


@router.post("/payments/mock-checkout", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def mock_checkout(req: MockCheckoutRequest):
    raise NotImplementedException(
        "Mock checkout must load an existing payment and preserve its authoritative amount; persistence is not implemented yet in Sprint 2."
    )
