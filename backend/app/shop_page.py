"""What a town's Shops page opens with: the kinds of shops there are, the nearest few of the main ones, and in a town
the map knows little about every one of them, with the towns nearby that have more.

Nothing is written for one town: it all comes from the open map lists (area_places), measured from the town's centre or
from where the reader is."""

from __future__ import annotations

from html import escape

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_answers, area_places, distances, locations
from .models import AreaPlace, Location

# In the order people look for them. Medical shops and petrol bunks have lists of their own elsewhere, but someone
# looking for a shop expects them here too.
KINDS = ("kirana", "restaurants", "pharmacies", "bakeries", "home-hardware", "stationery-gifts", "cafes-juice",
         "fruit-veg-flowers", "hotels-lodges", "petrol-bunks")
ELSEWHERE = ("pharmacies", "petrol-bunks")  # not part of "all shops"
AMONG = 15  # the names are looked at among this many nearest, so a clear name far away never replaces a near shop
GROUPS, IN_GROUP = 4, 3  # the page shows three groups; the Android app leaves out medical shops and needs a fourth
# Said in the page's title when a town has them: (English, Telugu).
SAID = {"kirana": ("groceries", "కిరాణా"), "restaurants": ("restaurants", "హోటళ్లు"), "bakeries": ("bakeries", "బేకరీలు"),
        "home-hardware": ("hardware", "హార్డ్‌వేర్"), "hotels-lodges": ("hotels to stay", "లాడ్జీలు"), "cafes-juice": ("tea and coffee", "టీ, కాఫీ")}
FEW = 12  # up to this many are simply all shown
TOWNS = 4


def _public(t: tuple) -> dict:
    p = area_places._public(t)
    return {k: p[k] for k in ("id", "name", "category", "area", "lat", "lon", "pos", "dist")}


def _nearest(category: str, found: list[tuple]) -> list[tuple]:
    """The nearest few to show by name: those whose own name says what they are first (the map calls a paper mart a grocery
    too), and one of each name."""
    seen: set[str] = set()
    one = [t for t in found if not ((k := area_places._norm(t[2].name)) in seen or seen.add(k))][:AMONG]
    sure = [t for t in one if area_answers.says_so(category, t[2].name)] if category in area_answers.RULES else one
    return sorted((sure + [t for t in one if t not in sure])[:IN_GROUP], key=lambda t: t[0])


def towns(db: Session, more_than: int) -> list[dict]:
    """Published towns on a measured road from here that have more shops on their map, nearest first."""
    here, out = locations.here().slug, []
    live = set(db.scalars(select(Location.slug).where(Location.status == "published")))
    for p in sorted(distances.of_town(here), key=lambda p: p.get("km") or 0):
        other = p["b"] if p["a"] == here else p["a"]
        city = area_places.city_of(other)
        if here not in (p["a"], p["b"]) or distances.is_station(p) or other not in live or city is None:
            continue
        n = db.scalar(select(func.count()).select_from(AreaPlace).where(
            AreaPlace.area == city["area"], AreaPlace.category.in_(area_places.TOWN_SECTIONS["shops"]), AreaPlace.active.is_(True),
            AreaPlace.gone_on.is_(None), AreaPlace.decided.is_distinct_from("hidden"),
            AreaPlace.check.is_(False) | (AreaPlace.decided == "confirmed")).execution_options(all_locations=True)) or 0
        if n > more_than:
            name = distances.place(other)["name"]
            out.append({"slug": other, "name_en": name[0], "name_te": name[1], "km": p["km"], "shops": n})
    return out[:TOWNS]


def data(db: Session, lat: float | None = None, lon: float | None = None) -> dict:
    """``kinds``: [{category, count, places}], places only for the first few kinds. ``few``: every shop, where there are few."""
    city = area_places.city_of(locations.here().slug)
    if city is None:
        return {"kinds": [], "few": None, "total": 0, "towns": []}
    if lat is None or lon is None:
        lat, lon = city["anchor"]["lat"], city["anchor"]["lon"]
    found = area_places._unique(area_places._around(db, lat, lon, area_places.reach(area_places.TOWN_MAX_M), list(KINDS)))
    by: dict[str, list[tuple]] = {}
    for t in found:
        by.setdefault(t[2].category, []).append(t)
    shops = [t for t in found if t[2].category != "petrol-bunks"]
    few = len(shops) <= FEW
    kinds = [{"category": c, "count": len(by[c]), "places": []} for c in KINDS if c in by]
    if not few:
        for k in kinds[:GROUPS]:
            k["places"] = [_public(t) for t in _nearest(k["category"], by[k["category"]])]
    return {"kinds": kinds, "few": [_public(t) for t in shops] if few else None,
            "total": sum(len(ts) for c, ts in by.items() if c not in ELSEWHERE), "towns": towns(db, len(shops)) if few else []}


def words(kinds: list[tuple[str, int]], total: int, lang: str) -> tuple[str, str]:
    """The page's title and description for search engines: what the town has, said only when it has it."""
    here, te = locations.here(), lang == "te"
    name = here.name_te if te else here.name_en
    has = dict(kinds)
    said = [SAID[c][te] for c in SAID if has.get(c)][:3]
    if te:
        return f"{name} షాపులు: {', '.join(said)}" if said else f"{name} షాపులు", (
            f"{name}లో మ్యాప్‌లో ఉన్న {total} షాపులు, హోటళ్లు, లాడ్జీలు: ఏవి దగ్గరో పేరు, దూరం, మ్యాప్ లింక్‌తో చూడండి. ఉచితం.")
    listed = said[0] if len(said) == 1 else f"{', '.join(said[:-1])} and {said[-1]}" if said else ""
    return f"Shops in {name}" + (f": {listed}" if said else ""), (
        f"{total:,} shops, places to eat and places to stay in {name}. See the ones closest to you by name, with distance and a map link. Free.")


def links(near: list[dict], lang: str) -> str:
    """The towns nearby with more shops, as text with links, for search engines."""
    if not near:
        return ""
    te = lang == "te"
    rows = "".join(f'<li><a href="{locations.path("/shops", locations.get(x["slug"]))}{"?lang=te" if te else ""}">{escape(x["name_te"] if te else x["name_en"])}</a>: '
                   + (f'{x["km"]} కి.మీ., {x["shops"]} షాపులు' if te else f'{x["km"]} km, {x["shops"]} shops') + "</li>" for x in near)
    return f"<h2>{'దగ్గరి ఊళ్లలో మరిన్ని షాపులు' if te else 'More shops in nearby towns'}</h2><ul>{rows}</ul>"
