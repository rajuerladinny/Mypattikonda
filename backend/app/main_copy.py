"""Pages that are the same in several towns (a scheme, a how-to guide, Srisailam): one of them is the main copy.
They all keep opening, but search engines are told which one to show. Otherwise they pick one themselves, or put none
high up. A copy counts as the same only while its text is: a town whose editor changes it gets its own page back."""

import math
from time import monotonic

from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from . import distances, locations
from . import services as svc
from .models import Category, Guide, Place, Scheme
from .seo import TRIPS

# Section pages with the same text in every town of a state. Pages with town news, listings or prices are never here.
SHARED = ("agri", "tech", "nipah", "pilgrimage", "temple-trip", "tirumala", "sankranti", "whatsapp-sim", "privacy", "terms")
TRIP_PAGES = ("trips", "trips/my", *(f"journey/{trip}" for trip in TRIPS))  # the same in every state
KEEP_S = 600  # every page view asks; the answer changes when an editor changes a page
_kept: tuple[float, tuple[str, ...], dict[tuple[str, str], locations.Here]] | None = None

# What a place's page doesn't show, or what differs between towns without making another page of it.
_ROW_ONLY = {"id", "location_id", "category_id", "import_key", "field_reviews", "source", "verified_at", "created_at", "updated_at"}


def main_town(db: Session, path: str) -> locations.Here | None:
    """The town whose copy of this page is the main one, or None when the current town's own page is."""
    global _kept
    towns = locations.published()
    key = tuple(t.slug for t in towns)
    if _kept is None or _kept[1] != key or monotonic() - _kept[0] > KEEP_S:
        _kept = (monotonic(), key, _copies(db, towns))
    return _kept[2].get((locations.here().slug, "/" + path.strip("/")))


def is_shared(path: str) -> bool:
    """A page about something wider than the current town, in the towns that share a main copy (the first town's state)."""
    if path.strip("/") in TRIP_PAGES or path.startswith("/distance/"):
        return True
    section, _, rest = path.strip("/").partition("/")
    return locations.here().state == locations.default().state and (
        (section in SHARED and not rest) or (section in ("guides", "schemes", "visit") and bool(rest) and "/" not in rest))


def _copies(db: Session, towns: list[locations.Here]) -> dict[tuple[str, str], locations.Here]:
    """(town, path) -> the town with the main copy, for every page that isn't the main copy itself."""
    towns = sorted(towns, key=lambda t: t.slug != locations.DEFAULT_SLUG)  # the first town comes first, the others in their order
    same: dict[tuple, list[locations.Here]] = {}
    spot: dict[tuple, tuple[float | None, float | None]] = {}
    fields = [c.key for c in inspect(Place).column_attrs if c.key not in _ROW_ONLY]
    for t in towns:
        with locations.using(t):
            for p in TRIP_PAGES:
                if t.second_lang == "hi":  # in English only, so the first town's English page is the same; its own trips aren't
                    if p == "trips":
                        continue
                    same.setdefault((f"/{p}", "te"), []).append(t)
                else:
                    same.setdefault((f"/{p}", t.second_lang), []).append(t)
            for p in SHARED:
                same.setdefault((f"/{p}", t.state), []).append(t)
            for model, section in ((Guide, "guides"), (Scheme, "schemes")):  # one row for a whole state, or for all
                for slug in db.scalars(select(model.slug).where(model.status == "published")):
                    same.setdefault((f"/{section}/{slug}", ""), []).append(t)
            for p in db.scalars(select(Place).join(Place.category).where(svc.public_place_filter(), Category.group_key == "visit",
                                                                         Place.is_fictional.is_(False))):
                k = (svc.place_path(p), repr([getattr(p, f) for f in fields]))
                same.setdefault(k, []).append(t)
                spot[k] = (p.latitude, p.longitude)
    out = {}
    for k, group in same.items():
        main = group[0]
        lat, lon = spot.get(k, (None, None))
        if lat is not None and lon is not None:  # a place belongs to the town nearest to it: Gooty Fort to Gooty
            main = min(group, key=lambda t: math.hypot(t.latitude - lat, (t.longitude - lon) * math.cos(math.radians(lat))))
        out.update({(t.slug, k[0]): main for t in group if t is not main})
    for pair in distances.pairs():
        if home := next((t for t in towns if t.slug == pair["town"]), None):
            out.update({(t.slug, f"/distance/{distances.slug(pair)}"): home for t in towns if t is not home})
    return out
