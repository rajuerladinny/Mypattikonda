"""Application settings, read from environment variables (and an optional .env file)."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- OpenRouter -------------------------------------------------------
    openrouter_api_key: str = Field(default="", description="OpenRouter API key (OPENROUTER_API_KEY).")
    openrouter_model: str = Field(
        default="openai/gpt-4o-mini",
        description="Vision-capable OpenRouter model ID (OPENROUTER_MODEL).",
    )
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_site_url: str = "http://localhost:8000"  # sent as HTTP-Referer (optional attribution)
    openrouter_app_name: str = "Vision Inventory API"  # sent as X-Title

    # Ask the model for JSON-schema structured output. If the model rejects it,
    # the client automatically retries once without it and parses the text.
    structured_output: bool = True
    request_timeout_s: float = 60.0
    max_retries: int = 2  # retries on 429 / 5xx / network errors, with backoff
    max_concurrency: int = 4  # simultaneous upstream calls

    # --- Images -----------------------------------------------------------
    max_upload_mb: float = 10.0
    max_image_side: int = 1568  # larger images are downscaled before upload

    # --- Behaviour --------------------------------------------------------
    cache_size: int = 128  # identical images are answered from an in-memory LRU cache
    ws_min_interval_s: float = 1.0  # minimum time between analyses on one WebSocket


@lru_cache
def get_settings() -> Settings:
    return Settings()
