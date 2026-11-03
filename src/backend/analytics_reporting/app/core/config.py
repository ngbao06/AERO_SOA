from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "analytics_reporting_service"
    PORT: int = 8086
    HOST: str = "0.0.0.0"

    # MongoDB
    MONGO_URI: str = "mongodb://analytics_service_user:analytics_mongo_secret_123@127.0.0.1:27017/reporting_mongo?authSource=admin"
    MONGO_DB_NAME: str = "reporting_mongo"
    REDIS_URL: str = "redis://127.0.0.1:6379/5"


settings = Settings()
