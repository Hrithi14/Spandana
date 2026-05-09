from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Spandana"
    environment: Literal["local", "staging", "production"] = "local"
    api_v1_prefix: str = "/api/v1"
    secret_key: str = Field(default="change-me-in-production", alias="SECRET_KEY")
    access_token_expire_minutes: int = 60 * 24

    database_url: str = Field(
        default=f"sqlite:///{BASE_DIR / 'spandana.db'}",
        alias="DATABASE_URL",
    )
    redis_url: str = Field(default="redis://localhost:6379/0", alias="REDIS_URL")

    cors_origins: str = Field(default="http://localhost:5173,http://127.0.0.1:5173")

    twilio_account_sid: str | None = Field(default=None, alias="TWILIO_ACCOUNT_SID")
    twilio_auth_token: str | None = Field(default=None, alias="TWILIO_AUTH_TOKEN")
    twilio_phone_number: str | None = Field(default=None, alias="TWILIO_PHONE_NUMBER")
    public_base_url: str | None = Field(default=None, alias="PUBLIC_BASE_URL")
    voice_default_language: str = Field(default="kn", alias="VOICE_DEFAULT_LANGUAGE")
    voice_recording_max_seconds: int = Field(default=180, alias="VOICE_RECORDING_MAX_SECONDS")

    bhashini_api_key: str | None = Field(default=None, alias="BHASHINI_API_KEY")
    bhashini_base_url: str = Field(
        default="https://api.dhruva.ai4bharat.org/services/inference/pipeline",
        alias="BHASHINI_BASE_URL",
    )

    google_maps_api_key: str | None = Field(default=None, alias="GOOGLE_MAPS_API_KEY")

    media_dir: Path = Field(default=BASE_DIR / "media", alias="MEDIA_DIR")
    demo_otp: str = Field(default="123456", alias="DEMO_OTP")
    otp_ttl_seconds: int = 300

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.media_dir.mkdir(parents=True, exist_ok=True)
    return settings
