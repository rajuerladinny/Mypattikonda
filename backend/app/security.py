"""Security helpers: encryption of private data, password rules, private keys and HTTP safety headers.

- ``seal``/``unseal`` encrypt private details (blood donors' names and phones) with Fernet
  (AES-128-CBC + HMAC-SHA256). The key comes from DATA_KEY, or is derived from SECRET_KEY.
  Changing that key makes sealed data unreadable, so set DATA_KEY once and keep it.
- ``check_password`` refuses short, common or email-like passwords.
- ``new_key``/``key_hash`` make private links (shop owner edit links, "manage my post" links):
  only the SHA-256 hash is stored, so a database leak doesn't reveal working links.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from .config import get_settings

# ---------- encryption at rest ----------


@lru_cache
def _fernet(key_material: str) -> Fernet:
    raw = HKDF(algorithm=hashes.SHA256(), length=32, salt=b"pattikonda-data-v1", info=b"seal").derive(key_material.encode())
    return Fernet(base64.urlsafe_b64encode(raw))


def _key() -> str:
    s = get_settings()
    return s.data_key or s.secret_key


def seal(text: str) -> str:
    return _fernet(_key()).encrypt(text.encode()).decode()


def unseal(token: str) -> str:
    try:
        return _fernet(_key()).decrypt(token.encode()).decode()
    except (InvalidToken, ValueError):
        return "(unreadable: the data key changed)"


def lookup_hash(value: str) -> str:
    """Keyed hash for finding a record by a private value (e.g. a phone) without storing it in clear."""
    return hmac.new(_key().encode(), value.encode(), hashlib.sha256).hexdigest()


def author_tag(kind: str, item_id: int, person: str | None) -> str:
    """Which posts are by the same person, for "Hide this person's posts" on a reader's phone, without saying who.
    `person` is a private value (a phone number, a keyed hash of the phone). None when the posts must not be tied together,
    as with a story sent without a name: then the tag stands for that one post. "p" is a person, "o" one post."""
    return "p" + lookup_hash(f"author:{kind}:{person}")[:20] if person else "o" + lookup_hash(f"post:{kind}:{item_id}")[:20]


def public_phone_tag(phone: str) -> str:
    """The same for posts that show their phone number: one tag for the board, jobs and property."""
    return author_tag("phone", 0, normalise_phone(phone) or phone)


def normalise_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits


INDIAN_MOBILE = re.compile(r"^[6-9]\d{9}$")

# ---------- private links ----------


def new_key() -> str:
    return secrets.token_urlsafe(24)


def key_hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


# ---------- passwords ----------

COMMON = {
    "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "iloveyou",
    "admin123", "welcome1", "welcome123", "letmein1", "pattikonda", "pattikonda1", "pattikonda123", "kurnool123",
    "abcd1234", "11111111", "00000000", "qwertyuiop", "india123", "changeme",
}
MIN_PASSWORD = 10


def check_password(password: str, email: str | None = None) -> str | None:
    """None if the password is acceptable, otherwise the reason it isn't."""
    if len(password) < MIN_PASSWORD:
        return f"Use at least {MIN_PASSWORD} characters."
    if len(password) > 200:
        return "That password is too long."
    low = password.lower()
    if low in COMMON or len(set(low)) < 4:
        return "That password is too easy to guess. Try a short sentence you'll remember."
    if email and email.split("@")[0].lower() in low and len(email.split("@")[0]) >= 4:
        return "Don't use your email address in your password."
    return None


# ---------- HTTP headers ----------

INSTAGRAM = "https://www.instagram.com"
AD_SOURCES = "https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.gstatic.com https://adservice.google.com"


def content_security_policy(ads: bool = True, https: bool = True) -> str:
    """Strict CSP for the site's pages. Scripts only from this site (plus Google AdSense when ads
    are on), no plugins, no framing, forms only to this site."""
    ad = f" {AD_SOURCES}" if ads else ""
    return "; ".join([
        "default-src 'self'",
        f"script-src 'self' 'wasm-unsafe-eval'{ad}",  # compiling WebAssembly only (the metro planner), not eval
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data:",
        f"connect-src 'self'{ad}",
        f"frame-src {INSTAGRAM}{ad}",  # Instagram's post embed, loaded only when a visitor taps "Show post"
        "media-src 'self' https:",
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ] + (["upgrade-insecure-requests"] if https else []))
