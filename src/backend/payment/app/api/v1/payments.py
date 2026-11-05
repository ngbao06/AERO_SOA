from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header, Path, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.payment.app.core.database import get_db_session
from src.backend.payment.app.schemas.payment import (
    CallbackAcceptedData,
    CancelPaymentRequest,
    CancelPaymentResponseData,
    CreatePaymentRequest,
    CreatePaymentUrlRequest,
    CreatePaymentUrlResponseData,
    MockCheckoutRequest,
    MoMoIpnAck,
    PaymentDetailResponseData,
    RefundRequest,
    RefundResponseData,
    VNPayIpnAck,
)
from src.backend.payment.app.services.payment_service import PaymentService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import BookingId, PaymentId, public_id_path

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
    payment_id: PaymentId = public_id_path("PAY", "paymentId"),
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
    booking_id: BookingId = public_id_path("BKG", "bookingId"),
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
    payment_id: PaymentId = public_id_path("PAY", "paymentId"),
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


@router.post("/payments/{paymentId}/refund", response_model=ResponseEnvelope[RefundResponseData])
async def refund_payment(
    payment_id: PaymentId = public_id_path("PAY", "paymentId"),
    req: Optional[RefundRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="Refund operations are not implemented in Sprint 3.",
        status_code=501,
    )


async def _extract_payload(
    request: Request,
) -> Dict[str, Any]:
    params: Dict[str, Any] = dict(request.query_params)
    try:
        body_json = await request.json()
        if isinstance(body_json, dict):
            params.update(body_json)
    except Exception:
        pass
    try:
        form_data = await request.form()
        if form_data:
            params.update(dict(form_data))
    except Exception:
        pass
    if provider_signature := request.headers.get("X-Provider-Signature"):
        params["_providerSignature"] = provider_signature
    return params


@router.post(
    "/payments/providers/{provider}/callback",
    response_model=ResponseEnvelope[CallbackAcceptedData],
    responses={
        401: {"model": ResponseEnvelope[None], "description": "Invalid provider signature"},
        422: {"model": ResponseEnvelope[None], "description": "Callback validation failed"},
    },
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {"schema": {"type": "object", "additionalProperties": True}},
                "application/x-www-form-urlencoded": {
                    "schema": {"type": "object", "additionalProperties": True}
                },
            },
        }
    },
)
async def provider_callback(
    request: Request,
    provider: str = Path(..., alias="provider"),
    db: AsyncSession = Depends(get_db_session),
):
    params = await _extract_payload(request)
    service = PaymentService(db)
    res = await service.process_provider_callback(provider, params)
    return ResponseEnvelope.success_response(
        data=CallbackAcceptedData(accepted=res["accepted"], duplicate=res["duplicate"])
    )


@router.get("/payments/vnpay-ipn", response_model=VNPayIpnAck)
async def vnpay_ipn_get(request: Request, db: AsyncSession = Depends(get_db_session)):
    params = await _extract_payload(request)
    service = PaymentService(db)
    try:
        await service.process_provider_callback("vnpay", params)
        return VNPayIpnAck(RspCode="00", Message="Confirm Success")
    except AppException as e:
        if e.status_code == 401:
            return VNPayIpnAck(RspCode="97", Message="Invalid Checksum")
        return VNPayIpnAck(RspCode="99", Message=e.message)


@router.post("/payments/vnpay-ipn", response_model=VNPayIpnAck)
async def vnpay_ipn_post(request: Request, db: AsyncSession = Depends(get_db_session)):
    params = await _extract_payload(request)
    service = PaymentService(db)
    try:
        await service.process_provider_callback("vnpay", params)
        return VNPayIpnAck(RspCode="00", Message="Confirm Success")
    except AppException as e:
        if e.status_code == 401:
            return VNPayIpnAck(RspCode="97", Message="Invalid Checksum")
        return VNPayIpnAck(RspCode="99", Message=e.message)


@router.get("/payments/momo-ipn", response_model=MoMoIpnAck)
async def momo_ipn_get(request: Request, db: AsyncSession = Depends(get_db_session)):
    params = await _extract_payload(request)
    service = PaymentService(db)
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    partner_code = str(params.get("partnerCode", ""))
    order_id = str(params.get("orderId", ""))
    try:
        await service.process_provider_callback("momo", params)
        return MoMoIpnAck(
            partnerCode=partner_code,
            orderId=order_id,
            resultCode=0,
            message="Confirm Success",
            responseTime=now_ms,
        )
    except AppException as e:
        return MoMoIpnAck(
            partnerCode=partner_code,
            orderId=order_id,
            resultCode=e.status_code,
            message=e.message,
            responseTime=now_ms,
        )


@router.post("/payments/momo-ipn", response_model=MoMoIpnAck)
async def momo_ipn_post(request: Request, db: AsyncSession = Depends(get_db_session)):
    params = await _extract_payload(request)
    service = PaymentService(db)
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    partner_code = str(params.get("partnerCode", ""))
    order_id = str(params.get("orderId", ""))
    try:
        await service.process_provider_callback("momo", params)
        return MoMoIpnAck(
            partnerCode=partner_code,
            orderId=order_id,
            resultCode=0,
            message="Confirm Success",
            responseTime=now_ms,
        )
    except AppException as e:
        return MoMoIpnAck(
            partnerCode=partner_code,
            orderId=order_id,
            resultCode=e.status_code,
            message=e.message,
            responseTime=now_ms,
        )


@router.post("/payments/webhook/ipn", response_model=VNPayIpnAck)
async def generic_webhook_ipn(request: Request, db: AsyncSession = Depends(get_db_session)):
    params = await _extract_payload(request)
    provider = params.get("provider", "vnpay")
    service = PaymentService(db)
    try:
        await service.process_provider_callback(provider, params)
        return VNPayIpnAck(RspCode="00", Message="Confirm Success")
    except AppException as e:
        if e.status_code == 401:
            return VNPayIpnAck(RspCode="97", Message="Invalid Checksum")
        return VNPayIpnAck(RspCode="99", Message=e.message)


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
