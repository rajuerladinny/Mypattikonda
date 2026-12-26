"""Each town's emblem, app icons, share picture and installable-app details.

The pages point here (see render_index), so Adoni's browser tab, home-screen icon, installed-app name
and WhatsApp preview show Adoni, not Pattikonda. Addresses carry ?v=<version>, so they can be cached
for a long time and still change the moment an admin picks a new emblem.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import locations, logos
from ..auth import require_admin
from ..db import Here, get_db
from ..models import Location
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["brand"])
LONG = {"Cache-Control": "public, max-age=604800"}
ICONS = {"icon-192": (192, "any"), "icon-512": (512, "any"), "maskable-512": (512, "maskable"), "apple-touch-icon": (180, "apple")}
LANGUAGE = {"te": "Telugu", "kn": "Kannada"}


def _town(slug: str) -> Here:
    h = locations.get(slug)
    if h is None:
        raise HTTPException(404, "Unknown town.")
    return h


def logo_of(h: Here) -> tuple[str, str]:
    return logos.choice(h.slug, h.logo)


def version(h: Here) -> str:
    return logos.version(h.slug, h.logo, h.name_en)


def urls(h: Here) -> dict[str, str]:
    """Addresses of a town's pictures and app details, for the page head."""
    v = version(h)
    base = f"/api/brand/{h.slug}"
    return {"logo": f"{base}/logo.svg?v={v}", "manifest": f"{base}/manifest.webmanifest?v={v}",
            "apple": f"{base}/apple-touch-icon.png?v={v}", "share": f"{base}/share.png?v={v}", "version": v}


def tagline(h: Here) -> str:
    return f"Market prices, buses, notices, doctors and shops in {h.name_en}, in {LANGUAGE.get(h.second_lang, 'Telugu')} and English."


@router.get("/brand/{slug}/logo.svg")
def logo_svg(slug: str):
    h = _town(slug)
    motif, colour = logo_of(h)
    return Response(logos.svg(motif, colour, h.name_en), media_type="image/svg+xml", headers=LONG)


@router.get("/brand/{slug}/share.png")
def share_png(slug: str, lang: str = Query("en", max_length=5), card: str = ""):
    """The picture shown when a link is shared: in the town's own language for a link in that language."""
    h = _town(slug)
    motif, colour = logo_of(h)
    if card in logos.TRIP_CARDS or card == "trips":
        return Response(logos.trip_card(card, lang if lang in ("te", "kn") else "en"), media_type="image/png", headers=LONG)
    if lang == h.second_lang and h.name_te and (png := logos.share_png_local(motif, colour, h.name_en, h.name_te, lang)):
        return Response(png, media_type="image/png", headers=LONG)
    return Response(logos.share_png(motif, colour, h.name_en, h.name_en, tagline(h)), media_type="image/png", headers=LONG)


@router.get("/brand/{slug}/manifest.webmanifest")
def manifest(slug: str):
    """The installable app for this town: its own name, icons, start page and address range."""
    h = _town(slug)
    v = version(h)
    home = locations.path("/", h)
    icon = lambda name: f"/api/brand/{h.slug}/{name}.png?v={v}"  # noqa: E731
    shortcut = lambda en, te, short, page: {  # noqa: E731
        "name": f"{en} · {te}", "short_name": short, "url": locations.path(page, h),
        "icons": [{"src": icon("icon-192"), "sizes": "192x192"}]}
    kn = h.second_lang == "kn"
    data = {
        "id": home, "name": f"Mana Ooru {h.name_en} · {h.name_te}", "short_name": h.name_en[:12],
        "description": tagline(h), "lang": "en-IN", "dir": "ltr",
        "start_url": f"{home}?source=app", "scope": home, "display": "standalone", "orientation": "portrait",
        "background_color": logos.CREAM, "theme_color": logos.GREEN_DARK,
        "categories": ["news", "lifestyle", "shopping", "travel"],
        "icons": [{"src": icon("icon-192"), "sizes": "192x192", "type": "image/png"},
                  {"src": icon("icon-512"), "sizes": "512x512", "type": "image/png"},
                  {"src": icon("maskable-512"), "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
                  {"src": f"/api/brand/{h.slug}/logo.svg?v={v}", "sizes": "any", "type": "image/svg+xml"}],
        "shortcuts": [shortcut("Market prices", "ಮಾರುಕಟ್ಟೆ ಬೆಲೆ" if kn else "మార్కెట్ ధరలు", "Prices", "/market-prices"),
                      shortcut("Buses", "ಬಸ್ಸುಗಳು" if kn else "బస్సులు", "Buses", "/buses"),
                      shortcut("Good morning card", "ಶುಭೋದಯ" if kn else "శుభోదయం", "Today", "/today"),
                      shortcut("Doctors", "ವೈದ್ಯರು" if kn else "వైద్యులు", "Doctors", "/doctors")],
    }
    return JSONResponse(data, media_type="application/manifest+json", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/brand/{slug}/{name}.png")
def icon(slug: str, name: str):
    if name not in ICONS:
        raise HTTPException(404)
    h = _town(slug)
    motif, colour = logo_of(h)
    size, kind = ICONS[name]
    return Response(logos.icon_png(motif, colour, h.name_en, size, kind), media_type="image/png", headers=LONG)


# ---------- admins: choose a town's emblem ----------

admin = [Depends(require_admin)]
COLOUR = r"^#[0-9A-Fa-f]{6}$"


@router.get("/admin/logo-motifs", dependencies=admin)
def motifs():
    return [{"motif": k, "label": v[0], "why": v[1]} for k, v in logos.MOTIFS.items()]


@router.get("/brand-preview.svg", dependencies=[Depends(limit("logo-preview", 300, 3600))])
def preview(motif: str = Query(max_length=20), colour: str = Query(pattern=COLOUR), name: str = Query(default="", max_length=80)):
    if motif not in logos.MOTIFS:
        raise HTTPException(422, "Unknown picture.")
    return Response(logos.svg(motif, colour, name), media_type="image/svg+xml")


class LogoIn(BaseModel):
    motif: Literal[tuple(logos.MOTIFS)]  # type: ignore[valid-type]
    colour: str = Field(pattern=COLOUR)


@router.put("/admin/locations/{slug}/logo", dependencies=admin)
def set_logo(slug: str, data: LogoIn | None = None, db: Session = Depends(get_db)):
    """Choose the town's picture and colour; send nothing to go back to the built-in emblem."""
    row = db.scalar(select(Location).where(Location.slug == slug))
    if row is None:
        raise HTTPException(404, "Unknown town.")
    row.logo = {"motif": data.motif, "colour": data.colour.upper()} if data else None
    db.commit()
    locations.refresh(db)
    h = _town(slug)
    motif, colour = logo_of(h)
    return {"motif": motif, "colour": colour, "custom": row.logo is not None, **urls(h)}


