from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "loyalty_voucher_service"
    PORT: int = 8084
    HOST: str = "0.0.0.0"

    # Database
    DATABASE_URL: str = (
        "postgresql+asyncpg://loyalty_user:loyalty_dev_secret_123@127.0.0.1:5432/loyalty_db"
    )
    REDIS_URL: str = "redis://127.0.0.1:6379/4"
    MONGO_URI: str = (
        "mongodb://loyalty_service_user:loyalty_mongo_secret_123@127.0.0.1:27017/loyalty_mongo?authSource=admin"
    )
    MONGO_DB_NAME: str = "loyalty_mongo"


settings = Settings()
