from src.backend.shared.config import BaseServiceSettings


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "analytics_reporting_service"
    PORT: int = 8086
    HOST: str = "0.0.0.0"

    # MongoDB
    MONGO_URI: str = "mongodb://analytics_user:analytics_pass123@127.0.0.1:27017/analytics_db?authSource=analytics_db"
    MONGO_DB_NAME: str = "analytics_db"
    REDIS_URL: str = "redis://127.0.0.1:6379/5"


settings = Settings()
