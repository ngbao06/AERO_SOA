from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "flight_catalog_service"
    PORT: int = 8081
    HOST: str = "0.0.0.0"

    # Database
    DATABASE_URL: str = (
        "postgresql+asyncpg://flight_user:flight_dev_secret_123@127.0.0.1:5432/flight_db"
    )
    REDIS_URL: str = "redis://127.0.0.1:6379/1"

    # Search Cache TTL
    SEARCH_CACHE_TTL_SECONDS: int = 90


settings = Settings()
