"""The villages around a town: how far, what is there (data/places/villages/<town>.json, made by scripts/village_places.py).

The names, and everything an editor writes about a village, are in the database (Town) and win over the file. A town
without a file works as before: its villages show what their editors added."""

from __future__ import annotations

import json
import math
from functools import cache
from html import escape as e
from pathlib import Path

from . import distances, locations
from .models import Town

NEAR_KM = 30  # by road: what the home page's row calls near

# kind -> (English, Telugu, how the one-line text names it in English and Telugu, or None where it says little)
KINDS: dict[str, tuple[str, str, tuple[str, str] | None]] = {
    "hospital": ("Hospital", "ఆసుపత్రి", ("hospital", "ఆసుపత్రి")),
    "clinic": ("Clinic", "క్లినిక్", None),
    "pharmacy": ("Medical shop", "మందుల షాపు", None),
    "school": ("School", "పాఠశాల", ("school", "పాఠశాల")),
    "temple": ("Temple", "గుడి", ("temples", "గుళ్లు")),
    "worship": ("Place of worship", "ప్రార్థనా స్థలం", None),
    "heritage": ("Historic place", "చారిత్రక స్థలం", ("historic place", "చారిత్రక స్థలం")),
    "train": ("Railway station", "రైల్వే స్టేషన్", ("railway station", "రైల్వే స్టేషన్")),
    "bus": ("Bus stop", "బస్ స్టాప్", ("bus stop", "బస్ స్టాప్")),
    "bank": ("Bank", "బ్యాంకు", ("banks", "బ్యాంకులు")),
    "atm": ("ATM", "ఏటీఎం", None),
    "loan": ("Gold loans", "బంగారు రుణాలు", None),
    "fuel": ("Petrol bunk", "పెట్రోల్ బంకు", ("petrol bunk", "పెట్రోల్ బంకు")),
    "gas": ("Cooking gas", "వంట గ్యాస్", None),
    "grocery": ("Groceries", "కిరాణా", None),
    "food": ("Food", "భోజనం", None),
    "vehicles": ("Vehicles and tyres", "వాహనాలు, టైర్లు", None),
    "hall": ("Function hall", "ఫంక్షన్ హాల్", None),
    "office": ("Public office", "ప్రజా కార్యాలయం", None),
}
# The Android app leaves health entries out by their category (frontend inApp.ts).
HEALTH = {"hospital": "hospitals", "clinic": "hospitals", "pharmacy": "pharmacies"}


@cache
def _file(town: str) -> dict:
    path = Path(__file__).resolve().parents[2] / "data" / "places" / "villages" / f"{town}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"villages": {}}


def _own(slug: str) -> dict:
    return _file(locations.here().slug)["villages"].get(slug, {})


def checked() -> str | None:
    return _file(locations.here().slug).get("checked")


def site(slug: str) -> str | None:
    """The address of the village's or town's own site, once that is published."""
    other = _own(slug).get("site")
    town = next((h for h in locations.published() if h.slug == other), None) if other else None
    return locations.path("/", town) if town else None


def road_km(t: Town) -> float | None:
    if t.road_km:
        return t.road_km
    v = _own(t.slug)
    if "site" in v:  # measured with the site's other distances
        here = locations.here().slug
        return next((p["km"] for p in distances.of_town(here) if {p["a"], p["b"]} == {here, v["site"]} and p.get("km")), None)
    return v.get("km")


def spot(t: Town) -> tuple[float, float] | None:
    v = _own(t.slug)
    lat, lon = (t.latitude, t.longitude) if t.latitude is not None and t.longitude is not None else (v.get("lat"), v.get("lon"))
    return (lat, lon) if lat is not None and lon is not None else None


def places(t: Town) -> list[dict]:
    """Nearest to the village's centre first."""
    at = spot(t)
    if not at:
        return []
    out = [{"id": p["id"], "name": p["name"], "kind": p["kind"], "kind_en": KINDS[p["kind"]][0], "kind_te": KINDS[p["kind"]][1],
            "category": HEALTH.get(p["kind"]), "lat": p["lat"], "lon": p["lon"],
            "dist": round(1000 * _km(at, (p["lat"], p["lon"])))} for p in _own(t.slug).get("places", [])]
    return sorted(out, key=lambda p: p["dist"])


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    return 111.32 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))


def about(t: Town) -> tuple[str | None, str | None]:
    """An editor's words, or else one plain line made from what is known (nothing for an area of a city)."""
    if t.summary_en or t.summary_te:
        return t.summary_en or t.summary_te, t.summary_te or t.summary_en
    v = _own(t.slug)
    if not v or not t.mandal:
        return None, None
    train = any(p["kind"] == "train" for p in v.get("places", []))
    return (f"A {'town' if t.kind == 'town' else 'village'} in {t.mandal} mandal{', with its own railway station' if train else ''}.",
            f"{v.get('mandal_te') or t.mandal} మండలంలోని {'పట్టణం' if t.kind == 'town' else 'ఊరు'}.{' ఇక్కడ రైల్వే స్టేషన్ ఉంది.' if train else ''}")


def facts(t: Town) -> dict:
    """What a list of villages shows about one of them, besides what the database holds."""
    kinds = [p["kind"] for p in _own(t.slug).get("places", [])]
    km, at, (en, te) = road_km(t), spot(t), about(t)
    own = site(t.slug)
    district = _own(t.slug).get("district") or [None, None]
    return {"road_km": km, "latitude": at[0] if at else None, "longitude": at[1] if at else None, "summary_en": en, "summary_te": te,
            "mandal_te": _own(t.slug).get("mandal_te"), "district_en": district[0], "district_te": district[1], "kinds": [k for k in KINDS if k in kinds], "site": own, "stories": bool(_own(t.slug).get("stories")),
            "near": bool(km and km <= NEAR_KM and kinds and not own)}


def words(t: Town, lang: str) -> str:
    """"hospital, school, temples": what the map knows is there, for search engines."""
    kinds = {p["kind"] for p in _own(t.slug).get("places", [])}
    return ", ".join(w[1 if lang == "te" else 0] for k, (_, _, w) in KINDS.items() if w and k in kinds)


def description(t: Town, lang: str) -> str:
    """The line under the page's name in Google: an editor's (or the plain) line, the distance and what is there."""
    en, te = about(t)
    km, there, here = road_km(t), words(t, lang), locations.here()
    if lang == "te":
        return " ".join(x for x in (te, f"{here.name_te} నుండి రోడ్డు దూరం {km:g} కి.మీ." if km else "", f"ఇక్కడ: {there}." if there else "") if x)
    return " ".join(x for x in (en, f"{km:g} km by road from {here.name_en}." if km else "", f"Find: {there}." if there else "") if x)


def body(t: Town, lang: str) -> str:
    """The same list as on the page, for readers without the app."""
    te = lang == "te"
    items = "".join(f"<li>{e(p['name'])} ({e(p['kind_te'] if te else p['kind_en'])})</li>" for p in places(t))
    return f"<p>{e(description(t, lang))}</p>" + (f"<ul>{items}</ul>" if items else "")
