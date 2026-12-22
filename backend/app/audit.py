"""Automatic activity log for editor changes, with undo.

`require_editor` stores the signed-in editor's id on the request's database session
(`session.info["editor_id"]`; FastAPI shares one session per request). A session hook then
records every create, update and delete of content tables made during that request, with the
values before and after. Public actions (submissions, applications) are not logged here.
"""

from __future__ import annotations

import contextvars
from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import event, inspect, insert
from sqlalchemy.orm import Session

from .db import Base, current_location

# Fallback for scripts: set this to attribute changes made outside a request.
current_editor_id: contextvars.ContextVar[int | None] = contextvars.ContextVar("current_editor_id", default=None)

# Tables whose changes are logged and can be undone.
AUDITED_TABLES = {
    "categories", "places", "photos", "slides", "history_entries", "bus_routes", "screenings",
    "market_prices", "news_feeds", "articles", "essential_numbers", "notices", "events", "jobs",
    "submissions", "listing_terms", "ads", "site_settings", "trip_plans", "doctors",
    "classifieds", "schemes", "towns", "bus_departures", "locations",
}
SKIP_COLUMNS = {"created_at", "updated_at"}
# Settings that hold secrets or machine-written caches: never copied into the activity log.
PRIVATE_SETTINGS = {"vapid", "weather_cache"}


def _audited(obj) -> bool:
    table = getattr(obj, "__tablename__", None)
    if table == "site_settings" and (getattr(obj, "key", None) or "").split("@")[0] in PRIVATE_SETTINGS:
        return False
    return table in AUDITED_TABLES
LABEL_FIELDS = ("name_en", "title_en", "title", "label_en", "name", "reference", "slug", "film_title", "price_date", "key")


def _json(v):
    if isinstance(v, (datetime, date, time)):
        return v.isoformat()
    if isinstance(v, Decimal):
        return float(v)
    return v


def snapshot(obj) -> dict:
    mapper = inspect(obj).mapper
    return {c.key: _json(getattr(obj, c.key)) for c in mapper.column_attrs if c.key not in SKIP_COLUMNS}


def _label(obj) -> str | None:
    for f in LABEL_FIELDS:
        v = getattr(obj, f, None)
        if v:
            return str(v)[:200]
    return None


@event.listens_for(Session, "after_flush")
def _record(session: Session, _ctx) -> None:
    user_id = session.info.get("editor_id") or current_editor_id.get()
    if user_id is None:
        return
    rows = []
    for obj in session.new:
        if _audited(obj):
            rows.append(dict(action="create", entity=obj.__tablename__, entity_id=getattr(obj, "id", None),
                             label=_label(obj), before=None, after=snapshot(obj)))
    for obj in session.dirty:
        if not _audited(obj) or not session.is_modified(obj):
            continue
        state = inspect(obj)
        before, after = {}, {}
        for attr in state.mapper.column_attrs:
            if attr.key in SKIP_COLUMNS:
                continue
            hist = state.attrs[attr.key].history
            if hist.has_changes():
                before[attr.key] = _json(hist.deleted[0]) if hist.deleted else None
                after[attr.key] = _json(hist.added[0]) if hist.added else None
        if after:
            rows.append(dict(action="update", entity=obj.__tablename__, entity_id=getattr(obj, "id", None), label=_label(obj),
                             before=before, after=after))
    for obj in session.deleted:
        if _audited(obj):
            rows.append(dict(action="delete", entity=obj.__tablename__, entity_id=getattr(obj, "id", None),
                             label=_label(obj), before=snapshot(obj), after=None))
    if rows:
        from .models import AuditLog

        here = current_location.get()
        session.connection().execute(insert(AuditLog), [{**r, "user_id": user_id, "location_id": here.id if here else None} for r in rows])


def model_for(table: str):
    for mapper in Base.registry.mappers:
        if getattr(mapper.class_, "__tablename__", None) == table:
            return mapper.class_
    return None


def _coerce(cls, values: dict) -> dict:
    """JSON values back to Python types for the model's columns."""
    out = {}
    cols = {c.key: c for c in inspect(cls).column_attrs}
    for k, v in values.items():
        if k not in cols or v is None:
            out[k] = v
            continue
        py = getattr(cols[k].columns[0].type, "python_type", None)
        try:
            if py is datetime and isinstance(v, str):
                v = datetime.fromisoformat(v)
            elif py is date and isinstance(v, str):
                v = date.fromisoformat(v)
            elif py is time and isinstance(v, str):
                v = time.fromisoformat(v)
        except NotImplementedError:
            pass
        out[k] = v
    return out


class UndoError(ValueError):
    pass


def undo(session: Session, entry) -> None:
    """Reverse one logged change. Raises UndoError when the record has changed since or is gone."""
    cls = model_for(entry.entity)
    if cls is None:
        raise UndoError("This kind of change can't be undone.")
    if entry.before is None and entry.after is None:  # app/retention_people.py: copies of what people sent go early
        raise UndoError("This is too old to undo: the copy of the item has been deleted to protect people's details.")
    if entry.action == "update":
        obj = session.get(cls, entry.entity_id)
        if obj is None:
            raise UndoError("That item no longer exists.")
        current = snapshot(obj)
        changed_since = [k for k, v in (entry.after or {}).items() if current.get(k) != v]
        if changed_since:
            raise UndoError("It has been edited again since; undo the later change first: " + ", ".join(changed_since))
        for k, v in _coerce(cls, entry.before or {}).items():
            setattr(obj, k, v)
    elif entry.action == "create":
        obj = session.get(cls, entry.entity_id)
        if obj is None:
            raise UndoError("That item was already removed.")
        session.delete(obj)
    elif entry.action == "delete":
        if session.get(cls, entry.entity_id) is not None:
            raise UndoError("An item with that id exists again.")
        session.add(cls(**_coerce(cls, entry.before or {})))
    else:
        raise UndoError("Unknown change.")
