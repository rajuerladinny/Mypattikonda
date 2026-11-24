from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://pattikonda:pattikonda@localhost:5432/pattikonda"
    secret_key: str = "dev-only-secret-change-me"
    token_ttl_hours: int = 12

    # Object storage. The local backend writes to MEDIA_ROOT and is served at MEDIA_URL;
    # swap app.storage.Storage for an S3-compatible implementation in production.
    media_root: Path = Path("./media")
    media_url: str = "/media"

    cors_origins: list[str] = ["http://localhost:5173"]

    # Public address of the site, used for absolute links in WhatsApp/Facebook previews.
    site_url: str = "http://localhost:8000"
    # Built frontend (frontend/dist). When set, FastAPI serves the site and adds share-preview tags.
    frontend_dist: Path | None = None

    # Pilot offer (proposed — confirm with merchants before adopting).
    pilot_price_paise: int = 49_900
    pilot_currency: str = "INR"
    pilot_term_months: int = 12
    max_merchant_photos: int = 5

    timezone: str = "Asia/Kolkata"

    # Refresh news headlines inside the API process (or run `python -m app.news` from cron instead).
    news_auto_refresh: bool = False
    news_refresh_minutes: int = 30


@lru_cache
def get_settings() -> Settings:
    return Settings()
