import hashlib
import hmac
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.payment.app.clients.booking_client import BookingClient
from src.backend.payment.app.core.config import settings
from src.backend.payment.app.core.redis_idempotency import (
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
from src.backend.shared.public_id import parse_public_id


class PaymentService:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db
        self.payment_repo = PaymentRepository(db)
        self.booking_client = BookingClient()
        self.vnpay_gateway = VNPayGateway()
        self.momo_gateway = MoMoGateway()

    async def verify_payment_ownership(
        self,
        payment: PaymentModel,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> None:
        if client_role == "ADMIN":
            return
        if not client_user_id:
            raise AppException(
                code=ErrorCode.UNAUTHORIZED,
                message="Authentication required. Missing user identity header.",
                status_code=401,
            )
        booking = await self.booking_client.get_booking(str(payment.booking_id))
        booking_user_id = booking.get("userId")
        if not booking_user_id or str(booking_user_id) != str(client_user_id):
            raise AppException(
                code=ErrorCode.FORBIDDEN,
                message=f"Access forbidden. Payment {payment.id} does not belong to you.",
                status_code=403,
            )

    async def create_payment_url(
        self,
        booking_id_str: str,
        provider: str = "VNPAY",
        return_url: Optional[str] = None,
        idempotency_key: Optional[str] = None,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> CreatePaymentUrlResponseData:
        # Validate booking_id format strictly
        try:
            b_uuid = parse_public_id(booking_id_str, "BKG")
        except (ValueError, TypeError, AttributeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid BKG ID or positive integer.",
                status_code=400,
            )

        # Enforce authentication upfront: fail-closed before any idempotency cache or DB replay
        if client_role != "ADMIN":
            if not client_user_id or str(client_user_id).strip() in ("", "undefined", "null"):
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message="Authentication required to create or query payment transactions.",
                    status_code=401,
                )

        # Validate Idempotency-Key header strictly (16-100 characters)
        if (
            not idempotency_key
            or not isinstance(idempotency_key, str)
            or not (16 <= len(idempotency_key.strip()) <= 100)
        ):
            raise AppException(
                code=ErrorCode.IDEMPOTENCY_KEY_REQUIRED,
                message="Idempotency-Key header is required and must be between 16 and 100 characters.",
                status_code=400,
            )
        idem_key = idempotency_key.strip()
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
                    fp = cached_data.get("fingerprint", {})
                    fp_user = fp.get("userId")
                    fp_booking = fp.get("bookingId")
                    fp_method = fp.get("method")

                    # Ownership check: another user cannot access this idempotency result
                    if fp_user and client_role != "ADMIN" and str(fp_user) != str(client_user_id):
                        raise AppException(
                            code=ErrorCode.FORBIDDEN,
                            message="Access forbidden. Idempotency key belongs to another user transaction.",
                            status_code=403,
                        )

                    # Fingerprint mismatch check: same key with different booking or payment method
                    if (fp_booking and str(fp_booking) != str(b_uuid)) or (
                        fp_method and str(fp_method).upper() != str(provider).upper()
                    ):
                        raise AppException(
                            code=ErrorCode.IDEMPOTENCY_CONFLICT,
                            message=f"Idempotency conflict: key '{idem_key}' was previously used with different booking or payment method.",
                            status_code=409,
                        )

                    p_info = cached_data.get("payment", cached_data)
                    return CreatePaymentUrlResponseData(
                        id=p_info.get("id", p_info["paymentId"]),
                        paymentId=p_info["paymentId"],
                        bookingId=p_info.get("bookingId", booking_id_str),
                        paymentUrl=p_info["paymentUrl"],
                        checkoutUrl=p_info.get("checkoutUrl", p_info["paymentUrl"]),
                        method=p_info.get("method", p_info.get("provider", "VNPAY")),
                        provider=p_info.get("provider", "VNPAY"),
                        status="PROCESSING",
                        amount=float(p_info["amount"]),
                        expiresAt=p_info.get("expiresAt"),
                    )
                except AppException:
                    raise
                except Exception:
                    pass

            existing_payment = await self.payment_repo.get_by_idempotency_key(idem_key)
            if existing_payment:
                # DB fallback ownership check
                booking = await self.booking_client.get_booking(str(existing_payment.booking_id))
                booking_user_id = booking.get("userId")
                if (
                    client_role != "ADMIN"
                    and booking_user_id
                    and str(booking_user_id) != str(client_user_id)
                ):
                    raise AppException(
                        code=ErrorCode.FORBIDDEN,
                        message="Access forbidden. Idempotency key belongs to another user transaction.",
                        status_code=403,
                    )
                if (
                    str(existing_payment.booking_id) != str(b_uuid)
                    or str(existing_payment.method).upper() != str(provider).upper()
                ):
                    raise AppException(
                        code=ErrorCode.IDEMPOTENCY_CONFLICT,
                        message=f"Idempotency conflict: key '{idem_key}' was previously used with different booking or payment method.",
                        status_code=409,
                    )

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
                    expiresAt=existing_payment.expires_at.isoformat()
                    if existing_payment.expires_at
                    else None,
                )

        try:
            # Authoritative booking check and ownership verification
            booking = await self.booking_client.get_booking(str(b_uuid))
            raw_amount = booking.get("totalAmount")
            if raw_amount is None:
                raise AppException(
                    code=ErrorCode.NOT_FOUND,
                    message=f"Authoritative total amount not found for booking {b_uuid}",
                    status_code=404,
                )
            authoritative_amount = float(raw_amount)

            if client_role != "ADMIN":
                if not client_user_id:
                    raise AppException(
                        code=ErrorCode.UNAUTHORIZED,
                        message="Authentication required to create a payment.",
                        status_code=401,
                    )
                booking_user_id = booking.get("userId")
                if not booking_user_id or str(booking_user_id) != str(client_user_id):
                    raise AppException(
                        code=ErrorCode.FORBIDDEN,
                        message="Access forbidden. You do not own this booking.",
                        status_code=403,
                    )

            expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)
            redirect_url = return_url or "http://localhost:3000/payment/callback"

            prov = provider.upper()
            # Persist payment and transaction atomically
            payment = PaymentModel(
                booking_id=b_uuid,
                idempotency_key=idem_key,
                amount=authoritative_amount,
                method=prov,
                status="PROCESSING",
                expires_at=expires_at,
            )
            try:
                payment = await self.payment_repo.create_payment(payment)
                payment_id = payment.id
                if prov == "VNPAY":
                    pay_url = self.vnpay_gateway.build_payment_url(
                        payment_id=str(payment_id),
                        amount=authoritative_amount,
                        return_url=redirect_url,
                    )
                elif prov == "MOMO":
                    pay_url = await self.momo_gateway.create_payment_url(
                        payment_id=str(payment_id),
                        amount=authoritative_amount,
                        redirect_url=return_url or settings.MOMO_REDIRECT_URL,
                        ipn_url=settings.MOMO_IPN_URL,
                    )
                else:
                    pay_url = f"http://localhost:8083/api/v1/payments/mock-checkout?paymentId={payment_id}"
                tx = PaymentTransactionModel(
                    payment_id=payment_id,
                    type="PAYMENT",
                    amount=authoritative_amount,
                    status="PENDING",
                    raw_response={"paymentUrl": pay_url, "provider": prov},
                )
                await self.payment_repo.create_transaction(tx)
                if self.db:
                    await self.db.commit()
            except Exception:
                if self.db:
                    await self.db.rollback()
                raise

            # Cache exact response data in Redis under idempotency key atomically with fingerprint
            idem_data = {
                "fingerprint": {
                    "userId": client_user_id,
                    "bookingId": str(b_uuid),
                    "method": prov,
                },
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

    async def get_payment_detail(
        self,
        payment_id_str: str,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> PaymentDetailResponseData:
        try:
            p_id = int(payment_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{payment_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {payment_id_str} not found.",
                status_code=404,
            )

        await self.verify_payment_ownership(payment, client_user_id, client_role)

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

    async def get_booking_payment(
        self,
        booking_id_str: str,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> PaymentDetailResponseData:
        try:
            b_id = int(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_booking_id(b_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment for booking {booking_id_str} not found.",
                status_code=404,
            )

        await self.verify_payment_ownership(payment, client_user_id, client_role)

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

    async def cancel_payment(
        self,
        payment_id_str: str,
        reason: str = "",
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> CancelPaymentResponseData:
        try:
            p_id = int(payment_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{payment_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {payment_id_str} not found.",
                status_code=404,
            )

        await self.verify_payment_ownership(payment, client_user_id, client_role)

        try:
            payment.status = "CANCELLED"
            await self.payment_repo.update_payment(payment)
            tx = PaymentTransactionModel(
                payment_id=payment.id,
                type="PAYMENT",
                amount=payment.amount,
                status="FAILED",
                provider_transaction_id=payment.provider_transaction_id,
                raw_response={"action": "CANCEL_PAYMENT", "reason": reason},
            )
            await self.payment_repo.create_transaction(tx)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        return CancelPaymentResponseData(
            paymentId=str(payment.id),
            status="CANCELLED",
        )

    async def refund_payment(self, payment_id_str: str, reason: str) -> RefundResponseData:
        try:
            p_id = int(payment_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{payment_id_str}'. Must be a positive integer.",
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

    async def mock_checkout(
        self,
        req: MockCheckoutRequest,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> PaymentDetailResponseData:
        try:
            p_id = int(req.payment_id)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: '{req.payment_id}'. Must be a positive integer.",
                status_code=400,
            )
        payment = await self.payment_repo.get_by_id(p_id)

        if not payment:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Payment {req.payment_id} not found.",
                status_code=404,
            )

        await self.verify_payment_ownership(payment, client_user_id, client_role)

        target_status = req.status.upper() if req.status else "COMPLETED"
        if target_status in ("SUCCESS", "PAID"):
            target_status = "COMPLETED"
        elif target_status in ("FAIL", "ERROR"):
            target_status = "FAILED"

        try:
            payment.status = target_status
            payment.provider_transaction_id = f"MOCK_TX_{uuid.uuid4().hex[:8].upper()}"
            await self.payment_repo.update_payment(payment)
            tx = PaymentTransactionModel(
                payment_id=payment.id,
                type="PAYMENT",
                amount=payment.amount,
                status="SUCCESS" if target_status == "COMPLETED" else "FAILED",
                provider_transaction_id=payment.provider_transaction_id,
                raw_response={"mock_status": req.status, "target_status": target_status},
            )
            await self.payment_repo.create_transaction(tx)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        try:
            await self.booking_client.notify_payment_status(
                booking_id=payment.booking_id,
                payment_id=payment.id,
                status=payment.status,
            )
        except Exception:
            pass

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

    async def process_provider_callback(
        self,
        provider: str,
        params: Dict[str, Any],
    ) -> Dict[str, Any]:
        prov = provider.lower()
        if prov not in ("vnpay", "momo", "bank_transfer", "mock"):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Unsupported payment provider: {provider}",
                status_code=400,
            )

        # 1. Signature Verification
        if prov == "vnpay":
            if not self.vnpay_gateway.verify_response(params):
                raise AppException(
                    code=ErrorCode.INVALID_PAYMENT_SIGNATURE,
                    message="Invalid VNPay signature",
                    status_code=401,
                )
            payment_id_str = params.get("vnp_TxnRef")
            txn_id = params.get("vnp_TransactionNo") or params.get("vnp_BankTranNo")
            vnp_amount_raw = params.get("vnp_Amount")
            amount = float(vnp_amount_raw) / 100.0 if vnp_amount_raw is not None else None
            is_success = params.get("vnp_ResponseCode") == "00"
        elif prov == "momo":
            if not self.momo_gateway.verify_response(params):
                raise AppException(
                    code=ErrorCode.INVALID_PAYMENT_SIGNATURE,
                    message="Invalid MoMo signature",
                    status_code=401,
                )
            payment_id_str = params.get("orderId") or params.get("requestId")
            txn_id = str(params.get("transId", ""))
            amount_raw = params.get("amount")
            amount = float(amount_raw) if amount_raw is not None else None
            is_success = str(params.get("resultCode", "")) in ("0", 0)
        elif prov == "bank_transfer":
            txn_id = params.get("transactionReference") or params.get("transactionId")
            amount_raw = params.get("amount")
            signature = str(params.get("signature", ""))
            expected_signature = hmac.new(
                settings.BANK_TRANSFER_CALLBACK_SECRET.encode("utf-8"),
                f"{txn_id or ''}|{amount_raw or ''}".encode("utf-8"),
                hashlib.sha256,
            ).hexdigest()
            if not signature or not hmac.compare_digest(
                signature.lower(), expected_signature.lower()
            ):
                raise AppException(
                    code=ErrorCode.INVALID_PAYMENT_SIGNATURE,
                    message="Invalid bank transfer callback signature",
                    status_code=401,
                )
            payment_id_str = params.get("paymentId") or params.get("orderId")
            amount = float(amount_raw) if amount_raw is not None else None
            is_success = str(params.get("status", "")).upper() in ("SUCCESS", "COMPLETED")
        else:  # mock
            signature = str(params.get("_providerSignature", ""))
            if not signature or not hmac.compare_digest(
                signature, settings.MOCK_PROVIDER_SIGNATURE
            ):
                raise AppException(
                    code=ErrorCode.INVALID_PAYMENT_SIGNATURE,
                    message="Invalid mock provider signature",
                    status_code=401,
                )
            payment_id_str = (
                params.get("paymentId")
                or params.get("orderId")
                or params.get("vnp_TxnRef")
                or params.get("id")
            )
            txn_id = params.get("transactionId") or params.get("transId")
            amount_raw = params.get("amount")
            amount = float(amount_raw) if amount_raw is not None else None
            is_success = (
                str(params.get("status", "")).upper() in ("SUCCESS", "COMPLETED")
                or str(params.get("resultCode", "")) in ("0", 0)
                or params.get("vnp_ResponseCode") == "00"
            )

        if not payment_id_str:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Missing payment reference ID in callback payload",
                status_code=400,
            )

        try:
            p_uuid = parse_public_id(payment_id_str, "PAY")
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid payment ID format: {payment_id_str}",
                status_code=400,
            )

        payment = await self.payment_repo.get_by_id_for_update(p_uuid)
        if not payment:
            raise AppException(
                code=ErrorCode.PAYMENT_NOT_FOUND,
                message=f"Payment {payment_id_str} not found",
                status_code=404,
            )

        expected_method = {
            "vnpay": "VNPAY",
            "momo": "MOMO",
            "bank_transfer": "BANK_TRANSFER",
            "mock": "BANK_TRANSFER",
        }[prov]
        if str(payment.method).upper() != expected_method:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Callback provider {provider} does not match payment method {payment.method}",
                status_code=422,
            )
        if amount is None or abs(float(payment.amount) - float(amount)) > 0.01:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Payment amount mismatch: expected {payment.amount}, received {amount}",
                status_code=422,
            )
        if not txn_id:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Missing provider transaction ID in callback payload",
                status_code=422,
            )

        if payment.status in ("COMPLETED", "FAILED"):
            if str(payment.provider_transaction_id or "") != str(txn_id):
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message="Callback transaction ID does not match the recorded transaction",
                    status_code=422,
                )
            return {"accepted": True, "duplicate": True}
        if payment.status != "PROCESSING":
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Payment in status {payment.status} cannot accept a provider callback",
                status_code=409,
            )

        # The row lock above serializes provider retries for this payment.
        if is_success:
            payment.status = "COMPLETED"
            if txn_id:
                payment.provider_transaction_id = str(txn_id)
            tx_status = "SUCCESS"
        else:
            payment.status = "FAILED"
            if txn_id:
                payment.provider_transaction_id = str(txn_id)
            tx_status = "FAILED"

        try:
            await self.payment_repo.update_payment(payment)
            tx = PaymentTransactionModel(
                payment_id=payment.id,
                type="PAYMENT",
                amount=payment.amount,
                status=tx_status,
                provider_transaction_id=str(txn_id),
                raw_response=params,
            )
            await self.payment_repo.record_transaction(tx)
            if self.db:
                await self.db.commit()
        except IntegrityError as exc:
            if self.db:
                await self.db.rollback()
            raise AppException(
                code=ErrorCode.CONFLICT,
                message="Provider transaction ID has already been processed",
                status_code=409,
            ) from exc

        try:
            await self.booking_client.notify_payment_status(
                booking_id=payment.booking_id,
                payment_id=payment.id,
                status=payment.status,
            )
        except Exception:
            pass

        return {"accepted": True, "duplicate": False}

    async def verify_and_process_callback(
        self, provider: str, params: Dict[str, Any]
    ) -> Dict[str, Any]:
        return await self.process_provider_callback(provider, params)
