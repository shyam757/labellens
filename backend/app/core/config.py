"""Application settings loaded strictly from environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime configuration for the LabelLens API."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "labellens-api"
    app_env: Literal["development", "test", "production"] = "development"
    app_version: str = "0.2.0"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    curated_data_dir: str | None = None
    repository_backend: Literal["json", "postgres"] = "json"
    database_url: SecretStr | None = None
    llm_provider: Literal["disabled", "ollama"] = "disabled"
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str | None = Field(default=None, max_length=180)
    ollama_timeout_seconds: float = Field(default=20, gt=0, le=60)
    explain_rate_limit_per_minute: int = Field(default=12, ge=0)
    analyze_rate_limit_per_minute: int = Field(default=60, ge=0)
    ocr_rate_limit_per_minute: int = Field(default=20, ge=0)
    voice_rate_limit_per_minute: int = Field(default=8, ge=0)
    voice_model: str = "small.en"
    voice_auto_download: bool = False

    @field_validator("allowed_origins")
    @classmethod
    def validate_allowed_origins(cls, value: str) -> str:
        origins = [origin.strip() for origin in value.split(",") if origin.strip()]
        if not origins:
            raise ValueError("ALLOWED_ORIGINS must contain at least one explicit origin.")
        if "*" in origins:
            raise ValueError("Wildcard '*' is not permitted in ALLOWED_ORIGINS.")
        return ",".join(origins)

    @property
    def allowed_origins_list(self) -> list[str]:
        """Return explicit list of allowed CORS origins."""
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
