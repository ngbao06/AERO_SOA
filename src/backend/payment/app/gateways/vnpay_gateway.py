import hashlib
import hmac
import urllib.parse
from datetime import datetime, timezone
from typing import Dict

from src.backend.payment.app.core.config import settings


class VNPayGateway:
    def __init__(self):
        self.tmn_code = settings.VNPAY_TMN_CODE
        self.secret_key = settings.VNPAY_HASH_SECRET
        self.payment_url = settings.VNPAY_PAYMENT_URL

    def build_payment_url(
        self,
        payment_id: str,
        amount: float,
        return_url: str,
        order_info: str = "Aero Flight Booking Payment",
    ) -> str:
        # VNPay requires amount in VND * 100
        vnp_amount = int(amount * 100)
        create_date = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")

        params: Dict[str, str] = {
            "vnp_Version": "2.1.0",
            "vnp_Command": "pay",
            "vnp_TmnCode": self.tmn_code,
            "vnp_Amount": str(vnp_amount),
            "vnp_CurrCode": "VND",
            "vnp_TxnRef": payment_id,
            "vnp_OrderInfo": order_info,
            "vnp_OrderType": "other",
            "vnp_Locale": "vn",
            "vnp_ReturnUrl": return_url,
            "vnp_CreateDate": create_date,
            "vnp_IpAddr": "127.0.0.1",
        }

        # Sort params alphabetically
        sorted_params = sorted(params.items())
        query_string = urllib.parse.urlencode(sorted_params)

        # Generate HMAC-SHA512 hash
        h = hmac.new(
            self.secret_key.encode("utf-8"),
            query_string.encode("utf-8"),
            hashlib.sha512,
        )
        secure_hash = h.hexdigest()

        return f"{self.payment_url}?{query_string}&vnp_SecureHash={secure_hash}"

    def verify_response(self, params: Dict[str, str]) -> bool:
        vnp_secure_hash = params.get("vnp_SecureHash", "")
        # Filter out vnp_SecureHash and vnp_SecureHashType
        data = {
            k: v for k, v in params.items() if k not in ("vnp_SecureHash", "vnp_SecureHashType")
        }
        sorted_params = sorted(data.items())
        query_string = urllib.parse.urlencode(sorted_params)

        h = hmac.new(
            self.secret_key.encode("utf-8"),
            query_string.encode("utf-8"),
            hashlib.sha512,
        )
        expected_hash = h.hexdigest()
        return hmac.compare_digest(vnp_secure_hash.lower(), expected_hash.lower())
