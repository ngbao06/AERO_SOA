import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.payment.app.clients.booking_client import BookingClient
from src.backend.payment.app.core.redis_idempotency import (
    check_and_set_idempotency,
    claim_idempotency_key,
    release_idempotency_claim,
    save_idempotency_result,
)
from src.backend.payment.app.gateways.momo_gateway import MoMoGateway
from src.backend.payment.app.gateways.vnpay_gateway import VNPayGateway
from src.backend.payment.app.models.payment import (
    PaymentModel,
    PaymentTransactionModel,
    RefundModel,
)
from src.backend.payment.app.repositories.payment_repository import PaymentRepository
from src.backend.payment.app.schemas.payment import (
    CancelPaymentResponseData,
    CreatePaymentUrlResponseData,
    MockCheckoutRequest,
    PaymentDetailResponseData,
    RefundResponseData,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class PaymentService:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db
        self.payment_repo = PaymentRepository(db)
        self.booking_client = BookingClient()
        self.vnpay_gateway = VNPayGateway()
        self.momo_gateway = MoMoGateway()

    async def create_payment_url(
        self,
        booking_id_str: str,
        provider: str = "VNPAY",
        return_url: Optional[str] = None,
        idempotency_key: Optional[str] = None,
    ) -> CreatePaymentUrlResponseData:
        # Validate booking_id format strictly
        try:
            b_uuid = uuid.UUID(booking_id_str)
        except (ValueError, TypeError, AttributeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid UUID.",
                status_code=400,
            )

        # Check idempotency key first via atomic Redis claim (SET NX)
        idem_key = idempotency_key or str(uuid.uuid4())
        claimed, cached_raw = await claim_idempotency_key(idem_key, ttl=86400)

        if not claimed:
            # Key already claimed/exists!
            if cached_raw == "PROCESSING":
                raise AppException(
                    code=ErrorCode.CONFLICT,
                    message="A payment transaction with this Idempotency-Key is currently processing. Please retry shortly.",
                    status_code=409,
                )

            if cached_raw:
                try:
                    cached_data = json.loads(cached_raw)
                    return CreatePaymentUrlResponseData(
                        paymentId=cached_data["paymentId"],
                        bookingId=cached_data.get("bookingId", booking_id_str),
                        paymentUrl=cached_data["paymentUrl"],
                        checkoutUrl=cached_data.get("checkoutUrl", cached_data["paymentUrl"]),
                        method=cached_data.get("method", cached_data.get("provider", "VNPAY")),
                        provider=cached_data.get("provider", "VNPAY"),
                        status="PROCESSING",
                        amount=float(cached_data["amount"]),
                        expiresAt=cached_data.get("expiresAt"),
                    )
                except Exception:
                    pass

            existing_payment = await self.payment_repo.get_by_idempotency_key(idem_key)
            if existing_payment:
                tx = await self.payment_repo.get_transaction_by_payment_id(existing_payment.id)
                pay_url = None
                if tx and tx.raw_response and isinstance(tx.raw_response, dict):
                    pay_url = tx.raw_response.get("paymentUrl")
                if not pay_url:
                    if existing_payment.method == "VNPAY":
                        pay_url = self.vnpay_gateway.build_payment_url(
                            payment_id=str(existing_payment.id),
                            amount=float(existing_payment.amount),
                            return_url=return_url or "http://localhost:3000/payment/callback",
                        )
                    elif existing_payment.method == "MOMO":
                        pay_url = self.momo_gateway.build_payment_url(
                            payment_id=str(existing_payment.id),
                            amount=float(existing_payment.amount),
                            return_url=return_url or "http://localhost:3000/payment/callback",
                        )
                    else:
                        pay_url = f"http://localhost:8083/api/v1/payments/mock-checkout?paymentId={existing_payment.id}"

                return CreatePaymentUrlResponseData(
                    paymentId=str(existing_payment.id),
                    bookingId=str(existing_payment.booking_id),
                    paymentUrl=pay_url,
                    checkoutUrl=pay_url,
                    method=existing_payment.method,
                    provider=existing_payment.method,
                    status=existing_payment.status,
                    amount=float(existing_payment.amount),
                    expiresAt=existing_payment.expires_at.isoformat() if existing_payment.expires_at else None,
                )

        try:
            # Authoritative booking check
            booking = await self.booking_client.get_booking(str(b_uuid))
            raw_amount = booking.get("totalAmount")
            if raw_amount is None:
                raise AppException(
                    code=ErrorCode.NOT_FOUND,
                    message=f"Authoritative total amount not found for booking {b_uuid}",
                    status_code=404,
                )
            authoritative_amount = float(raw_amount)

            payment_id = uuid.uuid4()
            expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
            callback_url = return_url or "http://localhost:3000/payment/callback"

            # Build provider payment URL
            prov = provider.upper()
            if prov == "VNPAY":
                pay_url = self.vnpay_gateway.build_payment_url(
                    payment_id=str(payment_id),
                    amount=authoritative_amount,
                    return_url=callback_url,
                )
            elif prov == "MOMO":
                pay_url = self.momo_gateway.build_payment_url(
                    payment_id=str(payment_id),
                    amount=authoritative_amount,
                    return_url=callback_url,
                )
            else:
                pay_url = f"http://localhost:8083/api/v1/payments/mock-checkout?paymentId={payment_id}"

            # Persist payment
            payment = PaymentModel(
                id=payment_id,
                booking_id=b_uuid,
                idempotency_key=idem_key,
                amount=authoritative_amount,
                method=prov,
                status="PROCESSING",
                expires_at=expires_at,
            )
            await self.payment_repo.create_payment(payment)

            # Record transaction with paymentUrl and provider for retrieval
            tx = PaymentTransactionModel(
                payment_id=payment_id,
                type="PAYMENT",
                amount=authoritative_amount,
                status="PENDING",
                raw_response={"paymentUrl": pay_url, "provider": prov},
            )
            await self.payment_repo.create_transaction(tx)

            # Cache exact response data in Redis under idempotency key atomically
            idem_data = {
                "id": str(payment_id),
                "paymentId": str(payment_id),
                "bookingId": str(b_uuid),
                "paymentUrl": pay_url,
                "checkoutUrl": pay_url,
                "method": prov,
                "provider": prov,
                "status": "PROCESSING",
                "amount": authoritative_amount,
                "expiresAt": expires_at.isoformat(),
            }
            await save_idempotency_result(idem_key, json.dumps(idem_data), ttl=86400)

            return CreatePaymentUrlResponseData(
                id=str(payment_id),
                paymentId=str(payment_id),
                bookingId=str(b_uuid),
                paymentUrl=pay_url,
                checkoutUrl=pay_url,
                method=prov,
                provider=prov,
                status="PROCESSING",
                amount=authoritative_amount,
                expiresAt=expires_at.isoformat(),
            )
        except Exception:
            # Release atomic claim on error so client can retry
            await release_idempotency_claim(idem_key)
            raise

    async def get_payment_detail(self, payment_id_str: str) -> PaymentDetailResponseData:
        try:
            p_id = uuid.UUID(payment_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{payment_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {payment_id_str} not found.",
                status_code=404,
            )

        return PaymentDetailResponseData(
            paymentId=str(payment.id),
            bookingId=str(payment.booking_id),
            amount=float(payment.amount),
            provider=payment.method,
            status=payment.status,
            transactionId=payment.provider_transaction_id,
            createdAt=payment.created_at.isoformat() if payment.created_at else None,
            paidAt=payment.updated_at.isoformat() if payment.status == "COMPLETED" else None,
        )

    async def get_booking_payment(self, booking_id_str: str) -> PaymentDetailResponseData:
        try:
            b_id = uuid.UUID(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_booking_id(b_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment for booking {booking_id_str} not found.",
                status_code=404,
            )

        return PaymentDetailResponseData(
            paymentId=str(payment.id),
            bookingId=str(payment.booking_id),
            amount=float(payment.amount),
            provider=payment.method,
            status=payment.status,
            transactionId=payment.provider_transaction_id,
            createdAt=payment.created_at.isoformat() if payment.created_at else None,
            paidAt=payment.updated_at.isoformat() if payment.status == "COMPLETED" else None,
        )

    async def cancel_payment(self, payment_id_str: str, reason: str = "") -> CancelPaymentResponseData:
        try:
            p_id = uuid.UUID(payment_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{payment_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {payment_id_str} not found.",
                status_code=404,
            )

        payment.status = "CANCELLED"
        await self.payment_repo.update_payment(payment)

        return CancelPaymentResponseData(
            paymentId=str(payment.id),
            status="CANCELLED",
        )

    async def refund_payment(self, payment_id_str: str, reason: str) -> RefundResponseData:
        try:
            p_id = uuid.UUID(payment_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{payment_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {payment_id_str} not found.",
                status_code=404,
            )

        refund = RefundModel(
            payment_id=payment.id,
            amount=payment.amount,
            reason=reason,
            status="COMPLETED",
            provider_refund_id=f"REF_{str(uuid.uuid4())[:8]}",
        )
        await self.payment_repo.create_refund(refund)

        payment.status = "REFUNDED"
        await self.payment_repo.update_payment(payment)

        return RefundResponseData(
            paymentId=str(payment.id),
            refundAmount=float(payment.amount),
            status="REFUNDED",
        )

    async def mock_checkout(self, req: MockCheckoutRequest) -> PaymentDetailResponseData:
        try:
            p_id = uuid.UUID(req.payment_id)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{req.payment_id}'. Must be a valid UUID.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {req.payment_id} not found.",
                status_code=404,
            )

        payment.status = req.status
        payment.provider_transaction_id = f"MOCK_TX_{uuid.uuid4().hex[:8].upper()}"
        await self.payment_repo.update_payment(payment)

        return PaymentDetailResponseData(
            paymentId=str(payment.id),
            bookingId=str(payment.booking_id),
            amount=float(payment.amount),
            provider=payment.method,
            status=payment.status,
            transactionId=payment.provider_transaction_id,
            createdAt=payment.created_at.isoformat() if payment.created_at else None,
            paidAt=payment.updated_at.isoformat() if payment.status == "COMPLETED" else None,
        )

    async def verify_and_process_callback(self, provider: str, params: Dict[str, Any]) -> Dict[str, Any]:
        prov = provider.upper()
        if prov == "VNPAY":
            valid = self.vnpay_gateway.verify_response(params)
            if not valid:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message="Invalid VNPay signature",
                    status_code=400,
                )
            txn_ref = params.get("vnp_TxnRef")
            response_code = params.get("vnp_ResponseCode")
            is_success = (response_code == "00")
            if txn_ref:
                p = await self.payment_repo.get_by_id(uuid.UUID(txn_ref))
                if p:
                    p.status = "COMPLETED" if is_success else "FAILED"
                    p.provider_transaction_id = params.get("vnp_TransactionNo")
                    await self.payment_repo.update_payment(p)
            return {"RspCode": "00", "Message": "Confirm Success"}

        elif prov == "MOMO":
            valid = self.momo_gateway.verify_response(params)
            if not valid:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message="Invalid MoMo signature",
                    status_code=400,
                )
            order_id = params.get("orderId")
            result_code = str(params.get("resultCode", ""))
            is_success = (result_code == "0")
            if order_id:
                p = await self.payment_repo.get_by_id(uuid.UUID(order_id))
                if p:
                    p.status = "COMPLETED" if is_success else "FAILED"
                    p.provider_transaction_id = str(params.get("transId", ""))
                    await self.payment_repo.update_payment(p)
            return {"resultCode": 0, "message": "Confirm Success"}

        return {"status": "SUCCESS"}
