from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header, Path, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.payment.app.core.database import get_db_session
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
from src.backend.payment.app.services.payment_service import PaymentService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(tags=["Payments"])


@router.post(
    "/payments",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CreatePaymentUrlResponseData],
)
async def create_payment(
    req: CreatePaymentRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    client_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    client_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.create_payment_url(
        booking_id_str=req.booking_id,
        provider=req.effective_method,
        return_url=req.return_url,
        idempotency_key=idempotency_key,
        client_user_id=client_user_id,
        client_role=client_role,
    )
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/payments/create-url",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CreatePaymentUrlResponseData],
)
async def create_payment_url(
    req: CreatePaymentUrlRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    client_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    client_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.create_payment_url(
        booking_id_str=req.booking_id,
        provider=req.effective_method,
        return_url=req.return_url,
        idempotency_key=idempotency_key,
        client_user_id=client_user_id,
        client_role=client_role,
    )
    return ResponseEnvelope.success_response(data=data)


@router.get("/payments/{paymentId}", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def get_payment_detail(
    payment_id: str = Path(..., alias="paymentId"),
    client_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    client_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.get_payment_detail(
        payment_id,
        client_user_id=client_user_id,
        client_role=client_role,
    )
    return ResponseEnvelope.success_response(data=data)


@router.get(
    "/bookings/{bookingId}/payment", response_model=ResponseEnvelope[PaymentDetailResponseData]
)
async def get_booking_payment(
    booking_id: str = Path(..., alias="bookingId"),
    client_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    client_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.get_booking_payment(
        booking_id,
        client_user_id=client_user_id,
        client_role=client_role,
    )
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/payments/{paymentId}/cancel", response_model=ResponseEnvelope[CancelPaymentResponseData]
)
async def cancel_payment(
    payment_id: str = Path(..., alias="paymentId"),
    req: Optional[CancelPaymentRequest] = None,
    client_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    client_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    reason = req.reason if req and req.reason else ""
    data = await service.cancel_payment(
        payment_id,
        reason=reason,
        client_user_id=client_user_id,
        client_role=client_role,
    )
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/payments/{paymentId}/refund", response_model=ResponseEnvelope[RefundResponseData]
)
async def refund_payment(
    payment_id: str = Path(..., alias="paymentId"),
    req: Optional[RefundRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="Refund operations are not implemented in Sprint 3.",
        status_code=501,
    )


@router.post("/payments/providers/{provider}/callback")
async def provider_callback(
    request: Request,
    provider: str = Path(..., alias="provider"),
    payload: Optional[Dict[str, Any]] = None,
    db: AsyncSession = Depends(get_db_session),
):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="Payment provider webhooks are not implemented in Sprint 3.",
        status_code=501,
    )


@router.get("/payments/vnpay-ipn")
async def vnpay_ipn_get(request: Request, db: AsyncSession = Depends(get_db_session)):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="VNPay IPN webhook is not implemented in Sprint 3.",
        status_code=501,
    )


@router.post("/payments/vnpay-ipn")
async def vnpay_ipn_post(request: Request, db: AsyncSession = Depends(get_db_session)):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="VNPay IPN webhook is not implemented in Sprint 3.",
        status_code=501,
    )


@router.get("/payments/momo-ipn")
async def momo_ipn_get(request: Request, db: AsyncSession = Depends(get_db_session)):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="MoMo IPN webhook is not implemented in Sprint 3.",
        status_code=501,
    )


@router.post("/payments/momo-ipn")
async def momo_ipn_post(request: Request, db: AsyncSession = Depends(get_db_session)):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="MoMo IPN webhook is not implemented in Sprint 3.",
        status_code=501,
    )


@router.post("/payments/webhook/ipn")
async def generic_webhook_ipn(request: Request, db: AsyncSession = Depends(get_db_session)):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="Payment webhooks are not implemented in Sprint 3.",
        status_code=501,
    )


@router.post("/payments/mock-checkout", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def mock_checkout(
    req: MockCheckoutRequest,
    client_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    client_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.mock_checkout(
        req,
        client_user_id=client_user_id,
        client_role=client_role,
    )
    return ResponseEnvelope.success_response(data=data)
