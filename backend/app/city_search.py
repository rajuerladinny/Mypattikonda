"""On-demand search of published city listings. Keep the phone's offline index small."""
import json
import math
import unicodedata
from typing import Literal

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from . import area_places, locations, place_aliases, soundkey
from .models import AreaPlace, ShopPosition


class CityQuery(BaseModel):
    q: str = Field(min_length=2, max_length=120, pattern=r"^[^\x00]*$")
    lat: float | None = Field(None, ge=-90, le=90)
    lon: float | None = Field(None, ge=-180, le=180)
    km: Literal[1, 2, 3, 5, 10] | None = None
    with_hours: bool = False
    lang: Literal["en", "te", "kn"] = "en"

    @model_validator(mode="after")
    def check_origin(self):
        if (self.lat is None) != (self.lon is None) or (self.km and self.lat is None):
            raise ValueError("Distance filters require an origin")
        return self


# The browser uses the same vocabulary for the bundled neighbourhood list.
VOCAB = json.loads((area_places.DATA.parent / "search-keywords.json").read_text(encoding="utf-8"))


def keywords(term: str) -> list[str]:
    # Match whole phrases only. Keep literal names, numbers and SQL wildcard escaping.
    padded = f" {term} "
    for phrase in VOCAB["ignore"]:
        padded = padded.replace(f" {phrase} ", " ")
    for phrase, key in VOCAB["phrases"].items():
        padded = padded.replace(f" {phrase} ", f" {key} ")
    words = list(dict.fromkeys(padded.split()))
    # "barber shop", "mandula dukanam": the word for shop says nothing once another word names the kind of place.
    known = {w for keys in VOCAB["categories"].values() for w in keys}
    if any(w in known for w in words):
        words = [w for w in words if w not in VOCAB["shop"]] or words
    return words


def _close(word: str, key: str) -> bool:
    """One substitution, insertion, deletion or adjacent swap in a long category."""
    if not (word.isascii() and word.isalpha() and key.isascii() and key.isalpha()):
        return False
    if min(len(word), len(key)) < 5 or max(len(word), len(key)) < 6 or abs(len(word) - len(key)) > 1:
        return False
    i = next((i for i, (a, b) in enumerate(zip(word, key)) if a != b), min(len(word), len(key)))
    if len(word) != len(key):
        longer, shorter = sorted((word, key), key=len, reverse=True)
        return longer[i + 1:] == shorter[i:]
    return word[i + 1:] == key[i + 1:] or (
        word[i:i + 2] == key[i:i + 2][::-1] and word[i + 2:] == key[i + 2:])


def categories(word: str) -> list[str]:
    aliases = VOCAB["categories"]
    matches = {key for key, words in aliases.items() if word in words}
    for key, labels in area_places.CATEGORY_LABELS.items():
        label = " ".join((key, *labels, area_places.CATEGORY_TE.get(key, ""))).casefold()
        if word in label.replace("-", " ").replace(",", " ").split() or (len(word) >= 3 and word in label):
            matches.add(key)
    if not matches:
        matches.update(key for key, words in aliases.items() if any(_close(word, w) for w in words))
    return sorted(matches)


# Keep one parser for raw OSM hours in the browser, shared with the map.
def _posted_hours() -> dict[str, str]:
    source = area_places.DATA / "details" / "kodigehalli.json"
    return {ref: item["hours"] for ref, item in json.loads(source.read_text(encoding="utf-8")).items()
            if item.get("hours")}


BENGALURU_HOURS = _posted_hours()


def _sounds(a, word: str):
    """The name has a word that sounds like this one, or starts like it. None for a word too short to tell."""
    k = soundkey.key(word)
    if len(k.replace(" ", "")) < 3:
        return None
    names = " " + func.coalesce(a.name_key, "") + " "
    return names.contains(f" {k}" if len(k) >= 4 else f" {k} ", autoescape=True)


def search(db: Session, query: CityQuery) -> list[dict]:
    """Names, areas and kinds as they are spelled. Only when that finds nothing, names that sound alike ("similar")."""
    return _search(db, query) or [r | {"similar": True} for r in _search(db, query, by_sound=True)]


def _search(db: Session, query: CityQuery, by_sound: bool = False) -> list[dict]:
    town = locations.here()
    if town.status != "published" or area_places.city_of(town.slug) is None:  # a place without a list yet
        return []
    term = " ".join(unicodedata.normalize("NFKC", query.q).casefold().split())
    if sum(c.isalnum() for c in term) < 2 or len(term.split()) > 12:
        return []
    # Translate exact local-script area names using the city file's own aliases.
    if not term.isascii():
        city = area_places.city_of(town.slug) or {}
        for loc in city.get("localities", []):
            local = loc.get("name_local") or loc.get("name_kn")
            if local and local in term.split():
                term = term.replace(local, loc["name"].casefold())
    elif by_sound:  # "ameerpeta" for Ameerpet
        heard = {soundkey.key(loc["name"]): loc["name"].casefold() for loc in (area_places.city_of(town.slug) or {}).get("localities", [])}
        term = " ".join(heard.get(soundkey.key(w), w) if len(w) >= 5 else w for w in term.split())
    words = keywords(term)
    if sum(c.isalnum() for word in words for c in word) < 2:
        return []
    a, pin = AreaPlace, ShopPosition
    lat, lon = func.coalesce(pin.lat, a.lat), func.coalesce(pin.lon, a.lon)
    conditions = [
        a.location_id == town.id, a.active.is_(True), a.gone_on.is_(None),
        or_(a.check.is_(False), a.decided == "confirmed"),
        a.decided.is_distinct_from("hidden"), lat.is_not(None), lon.is_not(None),
    ]
    hours = BENGALURU_HOURS if town.slug == "bengaluru" else {}
    if query.with_hours:
        if not hours:
            return []
        conditions.append(a.ref_id.in_(hours))
    # Bind all input and escape SQL wildcards. Every word must match a name, area, type or category.
    word_hits = []
    category_hits = []
    for word in words:
        cats = categories(word) if len(word) > 1 else []
        if cats:
            category_hits.append(a.category.in_(cats))
        hits = [func.lower(a.name).contains(word, autoescape=True), func.lower(a.locality).contains(word, autoescape=True),
                func.lower(a.type).contains(word, autoescape=True), a.category.in_(cats)]
        if by_sound and (heard_name := _sounds(a, word)) is not None:
            hits.append(heard_name)
        word_hits.append(or_(*hits))
    aliases = place_aliases.names(town.slug, term)
    match = and_(*word_hits)
    conditions.append(or_(match, func.lower(a.name).in_(aliases)) if aliases else match)
    rank = case((func.lower(a.name) == term, 0),
                (func.lower(a.name).startswith(term + " ", autoescape=True), 1), else_=2)
    order = [rank]
    # Prefer category matches over incidental words, e.g. pharmacy before college of pharmacy.
    if category_hits:
        order.append(case((and_(*category_hits), 0), else_=1))
    # Then names that begin with what was typed, half a word too: "ratna" for Ratnadeep, but not "atm" for Atma.
    order.append(case((func.lower(a.name).startswith(term, autoescape=True), 0), else_=1))
    if query.lat is None:
        order.append(case((func.lower(a.name).contains(term, autoescape=True), 0), else_=1))
    if query.lat is not None:
        # Haversine's intermediate value is monotone in distance. Filter before limiting.
        h = (func.power(func.sin(func.radians(lat - query.lat) / 2), 2) +
             math.cos(math.radians(query.lat)) * func.cos(func.radians(lat)) *
             func.power(func.sin(func.radians(lon - query.lon) / 2), 2))
        if query.km:
            conditions.append(h <= math.sin(query.km / (2 * 6371)) ** 2)
        order.append(h)
    stmt = (select(a, lat.label("y"), lon.label("x"))
            .outerjoin(pin, and_(pin.location_id == a.location_id, pin.ref_id == a.ref_id))
            .where(*conditions).order_by(*order, a.name, a.id).limit(96))
    # Prefer the local record over a nearby imported copy. Keep distant branches.
    rows = db.execute(stmt).all()
    kept = {}
    for index, (row, y, x) in sorted(enumerate(rows), key=lambda item: item[1][0].area.endswith("-city")):
        key = area_places._norm(row.name) or row.name.casefold()
        if any(old["id"] == row.ref_id or
               (old["key"] == key and area_places._metres(y, x, old["lat"], old["lon"]) <= 100)
               for old in kept.values()):
            continue
        distance = None if query.lat is None else round(area_places._metres(query.lat, query.lon, y, x))
        kept[index] = dict(key=key, id=row.ref_id, name=row.name, area=row.locality,
                           category=area_places.category_label(row.category, query.lang),
                           kind=row.category,  # the Android app leaves some out (frontend/src/inApp.ts)
                           lat=y, lon=x, metres=distance, hours=hours.get(row.ref_id))
    # Let the browser evaluate all posted candidates before taking the first 24.
    limit = 96 if query.with_hours else 24
    return [{k: v for k, v in kept[i].items() if k != "key"} for i in sorted(kept)[:limit]]
