import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field, SecretStr
from typing import Optional

class Settings(BaseSettings):
    SERVICE_PORT: int = 5000
    
    POSTGRES_HOST: str
    POSTGRES_PORT: int
    POSTGRES_DB: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    
    MONGO_HOST: str
    MONGO_PORT: int
    MONGO_DB: str
    MONGO_USER: str
    MONGO_PASSWORD: str
    
    RABBITMQ_HOST: str
    RABBITMQ_PORT: int
    RABBITMQ_USER: str
    RABBITMQ_PASSWORD: str
    RABBITMQ_PREFETCH: int = Field(default=10, ge=1)
    RABBITMQ_COMMAND_ATTEMPTS: int = Field(default=3, ge=1, le=5)
    RABBITMQ_RETRY_DELAY: float = Field(default=1, gt=0)
    RABBITMQ_SAGA_COMMANDS_EXCHANGE: str = "aero.saga.commands"
    RABBITMQ_SAGA_EVENTS_EXCHANGE: str = "aero.saga.events"
    INTERNAL_SERVICE_SECRET: Optional[SecretStr] = None
    IDENTITY_VERIFY_URL: str = "http://identity-notification-service:8085/api/v1/auth/verify"
    BOOKING_SERVICE_URL: str = "http://booking-seat-service:8082"
    FLIGHT_CATALOG_URL: str = "http://flight-catalog-service:8081"
    CORS_ORIGINS: str = "http://localhost,http://localhost:3000,http://localhost:3001"

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def postgres_uri(self) -> str:
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"

    @property
    def mongo_uri(self) -> str:
        return f"mongodb://{self.MONGO_USER}:{self.MONGO_PASSWORD}@{self.MONGO_HOST}:{self.MONGO_PORT}/{self.MONGO_DB}?authSource=admin"
        
    @property
    def rabbitmq_uri(self) -> str:
        return f"amqp://{self.RABBITMQ_USER}:{self.RABBITMQ_PASSWORD}@{self.RABBITMQ_HOST}:{self.RABBITMQ_PORT}/"

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

settings = Settings()
