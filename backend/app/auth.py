"""Editor sign-in: PBKDF2 password hashes and short-lived HMAC-signed bearer tokens."""

import base64
import hashlib
import hmac
import json
import secrets
import time

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import AdminUser

_ITERATIONS = 390_000
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _ITERATIONS).hex()
    return f"pbkdf2_sha256${_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, iterations, salt, digest = stored.split("$")
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(iterations)).hex()
    return hmac.compare_digest(candidate, digest)


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def _sign(payload: str) -> str:
    key = get_settings().secret_key.encode()
    return _b64(hmac.new(key, payload.encode(), hashlib.sha256).digest())


def issue_token(user: AdminUser, typ: str = "session", ttl: int | None = None) -> str:
    """A signed token. "session" tokens sign an editor in; "two-step" tickets (5 minutes) only
    prove the password was right and can be exchanged, with a code, for a session token."""
    ttl = ttl if ttl is not None else get_settings().token_ttl_hours * 3600
    payload = _b64(json.dumps({"sub": user.id, "exp": int(time.time()) + ttl, "typ": typ,
                               "v": user.token_version or 0}).encode())
    return f"{payload}.{_sign(payload)}"


def _claims(token: str, typ: str = "session") -> dict | None:
    """The token's contents if it is genuine, unexpired and of the right type. Never raises."""
    try:
        payload, signature = token.split(".")
        if not hmac.compare_digest(signature.encode(), _sign(payload).encode()):
            return None
        data = json.loads(_unb64(payload))
        if not isinstance(data, dict) or data.get("exp", 0) < time.time() or data.get("typ", "session") != typ:
            return None
        data["sub"] = int(data["sub"])
        return data
    except (ValueError, TypeError, KeyError, UnicodeError):
        return None


def _decode(token: str, typ: str = "session") -> int | None:
    data = _claims(token, typ)
    return data["sub"] if data else None


def user_for(db: Session, token: str, typ: str = "session") -> AdminUser | None:
    """The active editor a token belongs to, unless it was revoked (password change, sign out everywhere)."""
    data = _claims(token, typ)
    user = db.get(AdminUser, data["sub"]) if data else None
    if not user or not user.is_active or int(data.get("v", 0)) != (user.token_version or 0):
        return None
    return user


def revoke_tokens(user: AdminUser) -> None:
    """Sign the user out on every device."""
    user.token_version = (user.token_version or 0) + 1


def require_editor(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> AdminUser:
    user = user_for(db, creds.credentials) if creds else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in as an editor.")
    from .towns import TOWN_EDITOR_PATHS, is_town_editor

    from .locations import here

    town = here()
    if user.location_id is not None and user.location_id != town.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Your editor account is for another town, not {town.name_en}.")
    if is_town_editor(user) and not TOWN_EDITOR_PATHS.match(request.url.path):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Town editors can manage their town's notices, events, news and board posts only.")
    db.info["editor_id"] = user.id  # attributes this request's changes in the activity log
    return user


def require_admin(user: AdminUser = Depends(require_editor)) -> AdminUser:
    if user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only an admin can do this.")
    return user


def require_every_town(user: AdminUser = Depends(require_admin)) -> AdminUser:
    """An admin who looks after all the towns, for what shows people's messages from every one of them."""
    if user.location_id is not None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account is for one town.")
    return user


# Some content isn't one town's: categories, schemes, guides, holidays, last dates, news and Tirumala show in every
# town, or every town of a state. An editor works for one town, so they can add drafts and correct them, but only an
# admin changes what other towns already see.
SHARED = "Other towns show this too, so only an admin can change it. You can add a draft."


def shared_admin(user: AdminUser = Depends(require_editor)) -> AdminUser:
    """For publishing, hiding and switching shared content."""
    if user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, SHARED)
    return user


def check_shared(user: AdminUser, row) -> None:
    """For editing or deleting shared content: an editor's change is refused unless the row is still a draft."""
    if user.role != "admin" and row.status != "draft":
        raise HTTPException(status.HTTP_403_FORBIDDEN, SHARED)
