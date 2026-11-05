from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "booking_seat_service"
    PORT: int = 8082
    HOST: str = "0.0.0.0"

    # Database
    DATABASE_URL: str = (
        "postgresql+asyncpg://booking_user:booking_dev_secret_123@127.0.0.1:5432/booking_db"
    )
    REDIS_URL: str = "redis://127.0.0.1:6379/2"

    # Upstream Services
    FLIGHT_SERVICE_URL: str = "http://127.0.0.1:8081"
    FLIGHT_CATALOG_SERVICE_URL: str = "http://127.0.0.1:8081"
    LOYALTY_SERVICE_URL: str = "http://127.0.0.1:8084"
    IDENTITY_SERVICE_URL: str = "http://127.0.0.1:8085"

    # Concurrency / Seat Lock
    SEAT_LOCK_TTL_SECONDS: int = 300


settings = Settings()
