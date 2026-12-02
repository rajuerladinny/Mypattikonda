"""Town editors: local volunteers for Tuggali, Maddikera, Devanakonda… who can only manage their own
town's notices, events, local news and community board posts.

A town editor is an AdminUser with role "town" and a town_id. Two layers keep them in their lane:
1. auth.require_editor lets a town editor reach only the editor paths in TOWN_EDITOR_PATHS.
2. The notice / event / local news / board endpoints use the helpers below: lists show only their
   town, new items are tied to their town, and editing another town's item is refused.
"""

from __future__ import annotations

import re

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AdminUser, Town

TOWN_ROLE = "town"
TOWN_EDITOR_PATHS = re.compile(
    r"^/api/admin/(me(/password)?|two-step(/.*)?|notices(/.*)?|events(/.*)?|local-news(/.*)?|board(/.*)?|towns/mine)$")


def is_town_editor(user: AdminUser) -> bool:
    return user.role == TOWN_ROLE


def scope(query, model, user: AdminUser):
    """Limit a list query to the town editor's town (no change for full editors)."""
    return query.where(model.town_id == user.town_id) if is_town_editor(user) else query


def check(user: AdminUser, row) -> None:
    """Refuse to touch an item from another town."""
    if is_town_editor(user) and row.town_id != user.town_id:
        raise HTTPException(403, "This belongs to another town. Ask the main editors.")


def town_id_for(db: Session, user: AdminUser, slug: str | None) -> int | None:
    """Which town a new or edited item belongs to: always the town editor's own town; for full editors
    the town they chose (empty = Pattikonda)."""
    if is_town_editor(user):
        return user.town_id
    if not slug:
        return None
    t = db.scalar(select(Town).where(Town.slug == slug))
    if not t:
        raise HTTPException(422, "Unknown town.")
    return t.id


def area_id(db: Session, slug: str | None) -> int | None:
    """The village or city area a listing is in (empty = the main town). Drafts allowed: editors may
    place shops in an area before the area itself is published."""
    if not slug:
        return None
    t = db.scalar(select(Town).where(Town.slug == slug))
    if not t:
        raise HTTPException(422, "Unknown area or village.")
    return t.id


def public_town_id(db: Session, slug: str | None) -> int | None:
    """Town chosen on a public form (board post, local news). Only published towns."""
    if not slug:
        return None
    t = db.scalar(select(Town).where(Town.slug == slug, Town.status == "published"))
    if not t:
        raise HTTPException(422, "Unknown town.")
    return t.id


def town_ref(t: Town | None) -> dict | None:
    return {"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te} if t else None
