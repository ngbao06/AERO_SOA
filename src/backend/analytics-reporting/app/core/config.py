from pydantic_settings import BaseSettings
from pydantic import Field

class Settings(BaseSettings):
    PROJECT_NAME: str = "Analytics & Reporting Service"
    ENVIRONMENT: str = "development"
    PORT: int = 8000
    
    MONGODB_URL: str
    RABBITMQ_URL: str
    RABBITMQ_PREFETCH: int = Field(default=10, ge=1)
    RABBITMQ_SNAPSHOT_QUEUE: str = "analytics.snapshots.rebuild.queue"
    IDENTITY_VERIFY_URL: str = "http://identity-notification-service:8085/api/v1/auth/verify"
    FLIGHT_CATALOG_URL: str = "http://flight-catalog-service:8081"
    QUERY_TIMEOUT_MS: int = Field(default=5000, ge=100, le=30000)
    CORS_ORIGINS: str = "http://localhost,http://localhost:3000,http://localhost:3001"

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    class Config:
        env_file = ".env"

settings = Settings()
