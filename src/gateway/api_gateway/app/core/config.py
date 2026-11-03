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

    # JWT Configuration (Supports RS256 with fallback to HS256 for legacy / multi-language stack)
    JWT_PUBLIC_KEY_PATH: str = ".keys/jwt_rs256.key.pub"
    JWT_SECRET: str = "local-aero-jwt-secret-change-in-production"


settings = Settings()
