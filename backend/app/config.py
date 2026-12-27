from functools import lru_cache
from typing import Annotated
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://pattikonda:pattikonda@localhost:5432/pattikonda"

    @field_validator("database_url")
    @classmethod
    def _driver(cls, v: str) -> str:
        # Hosts like Render and Railway give postgres:// URLs; SQLAlchemy needs the driver named.
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v
    secret_key: str = "dev-only-secret-change-me"
    token_ttl_hours: int = 12

    # Object storage. The local backend writes to MEDIA_ROOT and is served at MEDIA_URL;
    # swap app.storage.Storage for an S3-compatible implementation in production.
    media_root: Path = Path("./media")
    media_url: str = "/media"
    storage_backend: str = "local"  # "local" or "s3"
    s3_bucket: str | None = None
    s3_public_url: str | None = None  # e.g. https://media.example.com or the bucket's public URL
    s3_endpoint_url: str | None = None  # for R2/Spaces/B2; leave empty for AWS
    s3_region: str | None = None

    # Database backups (python -m app.backup). Use a PRIVATE bucket, never the public photo bucket.
    # Folder holding photos.json and the repository photos. Defaults to <FRONTEND_DIST>/assets/photos,
    # or frontend/public/assets/photos when running from a checkout.
    repo_photos_dir: Path | None = None

    backup_bucket: str | None = None
    backup_dir: Path = Path("./backups")
    backup_keep_days: int = 30
    # Disk of the database plan (Render basic_256mb: 5 GB). /api/health/status warns from 80%.
    db_limit_gb: float = 5.0

    # One address, several separated by commas, or a JSON list.
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _origins(cls, v):
        if isinstance(v, str):
            v = v.strip()
            if v.startswith("["):
                import json
                return json.loads(v)
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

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
    # Approximate centre of Pattikonda, used for "distance from Pattikonda".
    town_lat: float = 15.39542
    town_lng: float = 77.50140

    # "production" refuses to start with the default secret key.
    environment: str = "development"
    # Behind Render/Railway/nginx, the visitor's IP is in X-Forwarded-For.
    trust_proxy_headers: bool = False
    # A header your host's front proxy always sets to the visitor's address and visitors cannot fake
    # (Render, behind Cloudflare: "true-client-ip"). Checked first when set.
    client_ip_header: str | None = None
    # How many proxies append to X-Forwarded-For in front of the app. The visitor's address is the one
    # that many places from the end; anything before it was sent by the visitor and can be faked.
    proxy_hops: int = 1
    rate_limits_enabled: bool = True

    # Refresh news headlines inside the API process (or run `python -m app.news` from cron instead).
    news_auto_refresh: bool = False
    # Send the 7 am "Good morning Pattikonda" phone alert to people who chose it.
    morning_push: bool = False
    # Town starter (OpenStreetMap): the public Overpass API, or a mirror if it is busy.
    overpass_url: str = "https://overpass-api.de/api/interpreter"
    # Towns fill themselves in: OpenStreetMap places are imported weekly for each town as drafts, and
    # residents' "Help check" votes publish them (app/autofill.py).
    town_autofill: bool = False

    # Optional automatic mandi prices from data.gov.in (see app.mandi).
    data_gov_api_key: str | None = None
    data_gov_resource: str = "9ef84268-d588-465a-a308-a864a43d0070"
    mandi_market: str = "Pattikonda"
    mandi_district: str = "Kurnool"
    news_refresh_minutes: int = 30
    # Web push. Leave empty to generate a key pair once and keep it in the database.
    vapid_private_key: str | None = None  # PEM
    vapid_subject: str | None = None  # "mailto:you@example.com" or the site's https URL

    # Encrypts private data (blood donor details). Defaults to a key derived from SECRET_KEY.
    # Set it once and never change it, or encrypted details become unreadable.
    data_key: str | None = None
    # Largest request body accepted (photo uploads are the biggest).
    max_body_mb: int = 16
    # Show the API explorer (/docs). Always off in production.
    api_docs: bool = True

    # Error reporting (optional): a Sentry project DSN. Leave empty to only log errors.
    sentry_dsn: str | None = None

    # WhatsApp bot (Meta WhatsApp Cloud API). Leave empty to switch the bot off.
    # Android app (Trusted Web Activity from Bubblewrap): lets Android open the site full-screen as
    # the app. The fingerprint is the SHA-256 of the app signing key from Play Console → App integrity
    # (several may be separated by commas, e.g. the upload key and the Play signing key).
    android_package: str | None = None
    android_cert_sha256: str | None = None
    whatsapp_token: str | None = None
    whatsapp_phone_id: str | None = None
    whatsapp_verify_token: str | None = None  # any long random text; also typed into Meta's webhook settings
    whatsapp_app_secret: str | None = None  # checks that messages really come from Meta


@lru_cache
def get_settings() -> Settings:
    return Settings()
