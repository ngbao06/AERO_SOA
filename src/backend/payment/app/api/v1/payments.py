from fastapi import APIRouter, Header, Request, status

from src.backend.payment.app.schemas.payment import (
    CreatePaymentUrlRequest,
    CreatePaymentUrlResponseData,
    MockCheckoutRequest,
    PaymentDetailResponseData,
    RefundRequest,
    RefundResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.post(
    "/create-url",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[CreatePaymentUrlResponseData],
)
async def create_payment_url(
    req: CreatePaymentUrlRequest,
    idempotency_key: str = Header(None, alias="Idempotency-Key"),
):
    data = CreatePaymentUrlResponseData(
        paymentId="pay_sample_123456",
        paymentUrl=f"https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?orderId={req.booking_id}",
        provider=req.provider,
        amount=1500000,
        expiresAt="2026-10-24T06:05:00Z",
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{payment_id}", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def get_payment_detail(payment_id: str):
    data = PaymentDetailResponseData(
        paymentId=payment_id,
        bookingId="book_new_987654",
        amount=1500000,
        provider="VNPAY",
        status="COMPLETED",
        transactionId="vnp_txn_998877",
        createdAt="2026-10-24T06:01:00Z",
        paidAt="2026-10-24T06:03:00Z",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/vnpay-ipn")
async def vnpay_ipn_webhook(request: Request):
    # Standard VNPay ACK
    return {"RspCode": "00", "Message": "Confirm Success"}


@router.post("/momo-ipn")
async def momo_ipn_webhook(request: Request):
    # Standard MoMo ACK
    return {"resultCode": 0, "message": "Successful"}


@router.post("/{payment_id}/refund", response_model=ResponseEnvelope[RefundResponseData])
async def refund_payment(payment_id: str, req: RefundRequest):
    data = RefundResponseData(
        paymentId=payment_id,
        refundAmount=1500000,
        status="REFUNDED",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/mock-checkout", response_model=ResponseEnvelope[PaymentDetailResponseData])
async def mock_checkout(req: MockCheckoutRequest):
    data = PaymentDetailResponseData(
        paymentId=req.payment_id,
        bookingId="book_new_987654",
        amount=1500000,
        provider="MOCK",
        status=req.status,
        transactionId=f"mock_txn_{req.payment_id[:6]}",
        createdAt="2026-10-24T06:01:00Z",
        paidAt="2026-10-24T06:02:00Z",
    )
    return ResponseEnvelope.ok(data=data)
