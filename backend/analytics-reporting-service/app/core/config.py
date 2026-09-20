from pydantic_settings import BaseSettings
import os
from typing import Optional

class Settings(BaseSettings):
    PROJECT_NAME: str = "Analytics & Reporting Service"
    ENVIRONMENT: str = "development"
    PORT: int = 8000
    
    MONGODB_URL: str
    RABBITMQ_URL: str
    
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"

    class Config:
        env_file = ".env"

settings = Settings()
