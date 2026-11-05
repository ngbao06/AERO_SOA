from typing import List

from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "api_gateway"
    PORT: int = 8080
    HOST: str = "0.0.0.0"

    # Upstream Services URLs
    IDENTITY_SERVICE_URL: str = "http://127.0.0.1:8085"
    FLIGHT_SERVICE_URL: str = "http://127.0.0.1:8081"
    BOOKING_SERVICE_URL: str = "http://127.0.0.1:8082"
    PAYMENT_SERVICE_URL: str = "http://127.0.0.1:8083"
    LOYALTY_SERVICE_URL: str = "http://127.0.0.1:8084"
    ANALYTICS_SERVICE_URL: str = "http://127.0.0.1:8086"

    # Redis URL for token blacklist check
    REDIS_URL: str = "redis://:AeroRedisPass123!@127.0.0.1:6379/0"

    # CORS Whitelist (never allow wildcard with credentials in production)
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
    ]

    # JWT Configuration (Strictly RS256 using Identity Service public key)
    JWT_PUBLIC_KEY_PATH: str = ".keys/jwt_rs256.key.pub"
    JWT_SECRET: str = "local-aero-jwt-secret-change-in-production"


settings = Settings()
