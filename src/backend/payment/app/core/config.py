from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "payment_service"
    PORT: int = 8083
    HOST: str = "0.0.0.0"

    # Database
    DATABASE_URL: str = (
        "postgresql+asyncpg://payment_user:payment_dev_secret_123@127.0.0.1:5432/payment_db"
    )
    REDIS_URL: str = "redis://127.0.0.1:6379/3"

    # Upstream Services
    BOOKING_SERVICE_URL: str = "http://127.0.0.1:8082"

    # Payment Gateways (Mock & Sandbox)
    VNPAY_TMN_CODE: str = "AEROTMN1"
    VNPAY_HASH_SECRET: str = "SECRETKEYVNPAY123456"
    VNPAY_PAYMENT_URL: str = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
    VNPAY_RETURN_URL: str = "http://127.0.0.1:8083/api/v1/payments/vnpay-ipn"

    MOMO_PARTNER_CODE: str = "MOMO123"
    MOMO_ACCESS_KEY: str = "ACCESSKEY123"
    MOMO_SECRET_KEY: str = "SECRETKEYMOMO123"
    MOMO_ENDPOINT: str = "https://test-payment.momo.vn/v2/gateway/api/create"
    MOMO_REDIRECT_URL: str = "http://localhost:3000/payment/callback"
    MOMO_IPN_URL: str = "http://127.0.0.1:8083/api/v1/payments/momo-ipn"

    BANK_TRANSFER_CALLBACK_SECRET: str = "bank_transfer_secret_key_2026"
    MOCK_PROVIDER_SIGNATURE: str = "local-test-provider-signature"


settings = Settings()
