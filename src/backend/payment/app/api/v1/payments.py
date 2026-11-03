from typing import Optional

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

router = APIRouter(tags=["Payments"])


@router.post(
    "/payments",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CreatePaymentUrlResponseData],
)
async def create_payment(
    req: CreatePaymentRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.create_payment_url(
        booking_id_str=req.booking_id,
        provider=req.effective_method,
        return_url=req.return_url,
        idempotency_key=idempotency_key,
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
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.create_payment_url(
        booking_id_str=req.booking_id,
        provider=req.effective_method,
        return_url=req.return_url,
        idempotency_key=idempotency_key,
    )
    return ResponseEnvelope.success_response(data=data)


@router.get("/payments/{paymentId}", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def get_payment_detail(
    payment_id: str = Path(..., alias="paymentId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.get_payment_detail(payment_id)
    return ResponseEnvelope.success_response(data=data)


@router.get(
    "/bookings/{bookingId}/payment", response_model=ResponseEnvelope[PaymentDetailResponseData]
)
async def get_booking_payment(
    booking_id: str = Path(..., alias="bookingId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.get_booking_payment(booking_id)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/payments/{paymentId}/cancel", response_model=ResponseEnvelope[CancelPaymentResponseData]
)
async def cancel_payment(
    payment_id: str = Path(..., alias="paymentId"),
    req: Optional[CancelPaymentRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    reason = req.reason if req and req.reason else ""
    data = await service.cancel_payment(payment_id, reason=reason)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/payments/{paymentId}/refund", response_model=ResponseEnvelope[RefundResponseData]
)
async def refund_payment(
    payment_id: str = Path(..., alias="paymentId"),
    req: Optional[RefundRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    reason = req.reason if req else "Customer refund"
    data = await service.refund_payment(payment_id, reason=reason)
    return ResponseEnvelope.success_response(data=data)


@router.post("/payments/providers/{provider}/callback")
async def provider_callback(
    request: Request,
    provider: str = Path(..., alias="provider"),
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    params = dict(request.query_params)
    try:
        body = await request.json()
        if isinstance(body, dict):
            params.update(body)
    except Exception:
        pass
    return await service.verify_and_process_callback(provider, params)


@router.get("/payments/vnpay-ipn")
async def vnpay_ipn_get(request: Request, db: AsyncSession = Depends(get_db_session)):
    service = PaymentService(db)
    return await service.verify_and_process_callback("VNPAY", dict(request.query_params))


@router.post("/payments/vnpay-ipn")
async def vnpay_ipn_post(request: Request, db: AsyncSession = Depends(get_db_session)):
    service = PaymentService(db)
    params = dict(request.query_params)
    try:
        body = await request.json()
        if isinstance(body, dict):
            params.update(body)
    except Exception:
        pass
    return await service.verify_and_process_callback("VNPAY", params)


@router.get("/payments/momo-ipn")
async def momo_ipn_get(request: Request, db: AsyncSession = Depends(get_db_session)):
    service = PaymentService(db)
    return await service.verify_and_process_callback("MOMO", dict(request.query_params))


@router.post("/payments/momo-ipn")
async def momo_ipn_post(request: Request, db: AsyncSession = Depends(get_db_session)):
    service = PaymentService(db)
    params = dict(request.query_params)
    try:
        body = await request.json()
        if isinstance(body, dict):
            params.update(body)
    except Exception:
        pass
    return await service.verify_and_process_callback("MOMO", params)


@router.post("/payments/webhook/ipn")
async def generic_webhook_ipn(request: Request, db: AsyncSession = Depends(get_db_session)):
    service = PaymentService(db)
    params = dict(request.query_params)
    try:
        body = await request.json()
        if isinstance(body, dict):
            params.update(body)
    except Exception:
        pass
    return await service.verify_and_process_callback("VNPAY", params)


@router.post("/payments/mock-checkout", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def mock_checkout(
    req: MockCheckoutRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = PaymentService(db)
    data = await service.mock_checkout(req)
    return ResponseEnvelope.success_response(data=data)
