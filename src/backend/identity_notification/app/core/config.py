import os
from pathlib import Path

from src.backend.shared.config import BaseServiceSettings


def _get_encryption_key() -> str:
    # 1. Read from environment variable
    if env_key := os.getenv("IDENTITY_DOC_ENCRYPTION_KEY"):
        return env_key
    # 2. Read from development key file (ignored in git)
    key_path = Path(".keys/doc_encryption.key")
    if key_path.exists():
        return key_path.read_text(encoding="utf-8").strip()
    try:
        from cryptography.fernet import Fernet
        dev_key = Fernet.generate_key().decode("utf-8")
        key_path.parent.mkdir(parents=True, exist_ok=True)
        key_path.write_text(dev_key, encoding="utf-8")
        return dev_key
    except Exception:
        return ""


class Settings(BaseServiceSettings):
    SERVICE_NAME: str = "identity_notification_service"
    PORT: int = 8085
    HOST: str = "0.0.0.0"

    # Database
    DATABASE_URL: str = (
        "postgresql+asyncpg://identity_user:identity_dev_secret_123@127.0.0.1:5432/identity_db"
    )
    REDIS_URL: str = "redis://127.0.0.1:6379/0"

    # JWT Security (RS256)
    JWT_PRIVATE_KEY_PATH: str = ".keys/jwt_rs256.key"
    JWT_PUBLIC_KEY_PATH: str = ".keys/jwt_rs256.key.pub"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Mailpit SMTP
    SMTP_HOST: str = "127.0.0.1"
    SMTP_PORT: int = 1025

    # MongoDB
    MONGO_URL: str = "mongodb://identity_service_user:identity_mongo_secret_123@127.0.0.1:27017/identity_mongo?authSource=admin"
    MONGO_DB_NAME: str = "identity_mongo"

    # Identity document symmetric encryption (Fernet)
    IDENTITY_DOC_ENCRYPTION_KEY: str = _get_encryption_key()


settings = Settings()
