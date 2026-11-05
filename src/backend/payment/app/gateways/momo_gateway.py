import hashlib
import hmac
import urllib.parse
from typing import Dict, Optional

import httpx

from src.backend.payment.app.core.config import settings


class MoMoGateway:
    def __init__(self, http_client: Optional[httpx.AsyncClient] = None):
        self.partner_code = settings.MOMO_PARTNER_CODE
        self.access_key = settings.MOMO_ACCESS_KEY
        self.secret_key = settings.MOMO_SECRET_KEY
        self.endpoint = settings.MOMO_ENDPOINT
        self.http_client = http_client

    def build_payment_url(
        self,
        payment_id: str,
        amount: float,
        return_url: str,
        order_info: str = "Aero Flight Booking Payment",
    ) -> str:
        int_amount = int(amount)
        raw_signature = (
            f"accessKey={self.access_key}&amount={int_amount}&extraData=&ipnUrl={return_url}"
            f"&orderId={payment_id}&orderInfo={order_info}&partnerCode={self.partner_code}"
            f"&redirectUrl={return_url}&requestId={payment_id}&requestType=captureWallet"
        )
        h = hmac.new(
            self.secret_key.encode("utf-8"),
            raw_signature.encode("utf-8"),
            hashlib.sha256,
        )
        signature = h.hexdigest()

        query_params = {
            "partnerCode": self.partner_code,
            "orderId": payment_id,
            "amount": str(int_amount),
            "orderInfo": order_info,
            "redirectUrl": return_url,
            "signature": signature,
        }
        return f"{self.endpoint}?{urllib.parse.urlencode(query_params)}"

    async def create_payment_url(
        self,
        payment_id: str,
        amount: float,
        redirect_url: str,
        ipn_url: str,
        order_info: str = "Aero Flight Booking Payment",
    ) -> str:
        int_amount = int(amount)
        raw_signature = (
            f"accessKey={self.access_key}&amount={int_amount}&extraData=&ipnUrl={ipn_url}"
            f"&orderId={payment_id}&orderInfo={order_info}&partnerCode={self.partner_code}"
            f"&redirectUrl={redirect_url}&requestId={payment_id}&requestType=captureWallet"
        )
        signature = hmac.new(
            self.secret_key.encode("utf-8"),
            raw_signature.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        payload = {
            "partnerCode": self.partner_code,
            "partnerName": "AERO_SOA",
            "storeId": "AERO_SOA",
            "requestId": payment_id,
            "amount": int_amount,
            "orderId": payment_id,
            "orderInfo": order_info,
            "redirectUrl": redirect_url,
            "ipnUrl": ipn_url,
            "lang": "vi",
            "requestType": "captureWallet",
            "autoCapture": True,
            "extraData": "",
            "signature": signature,
        }

        if self.http_client is not None:
            response = await self.http_client.post(self.endpoint, json=payload)
        else:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(self.endpoint, json=payload)
        response.raise_for_status()
        data = response.json()
        if data.get("resultCode") != 0 or not data.get("payUrl"):
            raise RuntimeError(data.get("message") or "MoMo did not return a payment URL")
        return str(data["payUrl"])

    def verify_response(self, params: Dict[str, str]) -> bool:
        signature = params.get("signature", "")
        if not signature:
            return False
        # Calculate expected signature
        raw_sig = (
            f"accessKey={self.access_key}&amount={params.get('amount', '')}"
            f"&extraData={params.get('extraData', '')}&message={params.get('message', '')}"
            f"&orderId={params.get('orderId', '')}&orderInfo={params.get('orderInfo', '')}"
            f"&orderType={params.get('orderType', '')}&partnerCode={params.get('partnerCode', '')}"
            f"&payType={params.get('payType', '')}&requestId={params.get('requestId', '')}"
            f"&responseTime={params.get('responseTime', '')}&resultCode={params.get('resultCode', '')}"
            f"&transId={params.get('transId', '')}"
        )
        h = hmac.new(
            self.secret_key.encode("utf-8"),
            raw_sig.encode("utf-8"),
            hashlib.sha256,
        )
        expected = h.hexdigest()
        return hmac.compare_digest(signature.lower(), expected.lower())
