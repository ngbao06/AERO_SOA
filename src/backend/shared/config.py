from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class BaseServiceSettings(BaseSettings):
    """Base settings for all FastAPI services in AERO_SOA with robust env parsing."""

    DEBUG: bool = False
    INTERNAL_SERVICE_SECRET: str

    @field_validator("DEBUG", mode="before")
    @classmethod
    def parse_debug_value(cls, v: object) -> bool:
        if isinstance(v, str):
            val = v.strip().lower()
            if val in ("release", "prod", "production", "false", "0", "no", "off"):
                return False
            if val in ("debug", "dev", "development", "true", "1", "yes", "on"):
                return True
        return bool(v)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )
