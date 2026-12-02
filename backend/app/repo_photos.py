"""Photos kept in the repository (frontend/public/assets/photos), listed in photos.json.

They ship with the website, so they survive restarts and redeploys (useful on hosts without a
permanent disk). On every start, app.bootstrap calls sync() to register them; the rest of the site
then uses them like uploaded photos: covers, galleries, the Home slider and About Us old photos.

The repository is the source of truth for these photos: edit photos.json and redeploy to change
captions, credits or slides. A photo is shown only when its "permission" note is filled in.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from .config import get_settings
from .models import HistoryEntry, Photo, Place, Slide

log = logging.getLogger("manaooru.photos")
URL_PREFIX = "assets/photos/"
KINDS = {"landmark", "storefront", "product", "archive"}


def photos_dir() -> Path | None:
    s = get_settings()
    candidates = [s.repo_photos_dir] if s.repo_photos_dir else []
    if s.frontend_dist:
        candidates.append(Path(s.frontend_dist) / "assets" / "photos")
    candidates.append(Path(__file__).resolve().parents[2] / "frontend" / "public" / "assets" / "photos")
    return next((c for c in candidates if c and (c / "photos.json").is_file()), None)


def _size(path: Path) -> tuple[int, int] | None:
    try:
        from PIL import Image

        with Image.open(path) as img:
            return img.size
    except Exception:  # noqa: BLE001
        return None


def sync(db: Session, folder: Path | None = None) -> list[str]:
    """Register every town's repository photos. Each entry names its town ("town": "bengaluru");
    entries without one are Pattikonda's. A photo, its listing and its slide all belong to that town,
    so Bengaluru's slider only ever shows Bengaluru."""

    folder = folder or photos_dir()
    if folder is None:
        return ["no photos.json found; repository photos skipped"]
    entries = json.loads((folder / "photos.json").read_text(encoding="utf-8")).get("photos", [])
    locations.ensure_starter_locations(db)
    db.commit()
    locations.refresh(db)
    out: list[str] = []
    known = {h.slug for h in locations.everywhere()}
    for e in entries:
        if (e.get("town") or locations.DEFAULT_SLUG) not in known:
            out.append(f"{e.get('file')}: unknown town {e.get('town')!r}; skipped")
    for town in locations.everywhere():
        mine = [e for e in entries if (e.get("town") or locations.DEFAULT_SLUG) == town.slug]
        with locations.using(town):
            out += _sync_town(db, folder, mine)
    return out


def _sync_town(db: Session, folder: Path, entries: list[dict]) -> list[str]:
    """One town's photos (runs with that town selected, so every lookup and new row is that town's)."""
    out, seen = [], set()
    # Files named as another entry's "now" photo may stand alone without a listing.
    now_files = {(e.get("now") or "").strip().lstrip("/") for e in entries if e.get("now")}
    pairs: list[tuple[str, str]] = []
    for i, e in enumerate(entries):
        file = (e.get("file") or "").strip().lstrip("/")
        if not file or ".." in file:
            out.append(f"entry {i}: missing or invalid file")
            continue
        kind = e.get("kind", "landmark")
        if kind not in KINDS:
            out.append(f"{file}: unknown kind {kind!r}")
            continue
        place = None
        if e.get("place"):
            place = db.scalar(select(Place).where(Place.slug == e["place"]))
            if place is None:
                out.append(f"{file}: no listing with slug {e['place']!r}; skipped")
                continue
        elif kind != "archive" and file not in now_files and not e.get("history"):
            out.append(f"{file}: needs a 'place' (only archive photos can stand alone); skipped")
            continue
        width, height = e.get("width"), e.get("height")
        if not (width and height):
            size = _size(folder / file)
            if size is None:
                out.append(f"{file}: image file not found or unreadable; skipped")
                continue
            width, height = size
        key = URL_PREFIX + file
        seen.add(key)
        variants = [{"width": v["width"], "height": v["height"], "key": URL_PREFIX + v["file"]} for v in e.get("variants", [])]
        variants = sorted(variants or [{"width": width, "height": height, "key": key}], key=lambda v: v["width"])
        permission = (e.get("permission") or "").strip()
        focal = e.get("focal") or [0.5, 0.5]
        photo = db.scalar(select(Photo).where(Photo.is_static.is_(True), Photo.storage_key == key))
        if photo is None:
            photo = Photo(is_static=True, storage_key=key)
            db.add(photo)
        photo.place = place
        photo.kind = kind
        photo.width, photo.height, photo.variants = width, height, variants
        photo.alt_text = (e.get("alt") or "").strip() or (place.name_en if place else f"Photograph of {locations.here().name_en}")
        photo.caption = e.get("caption")
        photo.credit = (e.get("credit") or "").strip() or "Unknown"
        photo.permission_note = permission or None
        photo.permission_recorded = bool(permission)
        photo.taken_label = e.get("taken")
        photo.source_url = e.get("source_url")
        photo.focal_x, photo.focal_y = float(focal[0]), float(focal[1])
        photo.sort_order = int(e.get("order", 100 + i))
        photo.status = "published" if permission else "draft"
        db.flush()
        if e.get("history"):
            entry = db.scalar(select(HistoryEntry).where(HistoryEntry.title_en == e["history"]))
            if entry is None:
                out.append(f"{file}: no history entry or story titled {e['history']!r}")
            elif photo.status == "published":
                entry.photo_id = photo.id
        if e.get("now"):
            pairs.append((key, URL_PREFIX + e["now"].strip().lstrip("/")))
        elif photo.now_photo_id is not None:
            photo.now_photo_id = None
        if e.get("slide") and place is not None:
            sd = e["slide"]
            slide = db.scalar(select(Slide).where(Slide.photo_id == photo.id))
            if slide is None:
                slide = Slide(photo=photo, place=place)
                db.add(slide)
            slide.place = place
            slide.title_en = sd.get("title_en") or place.name_en
            slide.title_te = sd.get("title_te") or place.name_te
            slide.caption = sd.get("caption") or photo.caption
            slide.action_label = sd.get("action_label") or "View place"
            slide.sort_order = int(sd.get("order", i))
            slide.status = "published" if photo.status == "published" else "draft"
        out.append(f"{file}: {'shown' if permission else 'hidden until a permission note is added'}")
    for old_key, now_key in pairs:
        old = db.scalar(select(Photo).where(Photo.is_static.is_(True), Photo.storage_key == old_key))
        now = db.scalar(select(Photo).where(Photo.is_static.is_(True), Photo.storage_key == now_key))
        if now is None or now_key not in seen:
            out.append(f"{old_key}: its 'now' photo {now_key!r} isn't in photos.json; pair skipped")
            continue
        old.now_photo_id = now.id
    # Photos removed from photos.json are hidden (not deleted), along with their slides.
    for old in db.scalars(select(Photo).where(Photo.is_static.is_(True))).all():
        if old.storage_key not in seen and old.status != "archived":
            old.status = "archived"
            for sl in db.scalars(select(Slide).where(Slide.photo_id == old.id)).all():
                sl.status = "archived"
            out.append(f"{old.storage_key}: no longer in photos.json; hidden")
    db.commit()
    return out
