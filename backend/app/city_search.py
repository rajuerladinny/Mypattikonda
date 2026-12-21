"""On-demand search of published city listings. Keep the phone's offline index small."""
import math
import unicodedata
from typing import Literal

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from . import area_places, locations
from .models import AreaPlace, ShopPosition


class CityQuery(BaseModel):
    q: str = Field(min_length=2, max_length=120, pattern=r"^[^\x00]*$")
    lat: float | None = Field(None, ge=-90, le=90)
    lon: float | None = Field(None, ge=-180, le=180)
    km: Literal[1, 2, 3, 5, 10] | None = None
    lang: Literal["en", "te", "kn"] = "en"

    @model_validator(mode="after")
    def check_origin(self):
        if (self.lat is None) != (self.lon is None) or (self.km and self.lat is None):
            raise ValueError("Distance filters require an origin")
        return self


ALIASES = {
    "pharmacies": "pharmacy chemist medical shop మందుల దుకాణం ఫార్మసీ ಮೆಡಿಕಲ್",
    "kirana": "groceries supermarket కిరాణా ಸೂಪರ್ ಮಾರ್ಕೆಟ್",
    "schools": "school స్కూల్ పాఠశాల ಶಾಲೆ",
    "colleges": "college కళాశాల ಕಾಲೇಜು",
    "bakeries": "bakery బేకరీ ಬೇಕರಿ",
    "restaurants": "hotel food భోజనం ಹೋಟೆಲ್",
    "apartments": "apartment flats అపార్ట్మెంట్ ಅಪಾರ್ಟ್ಮೆಂಟ್",
}


def categories(word: str) -> list[str]:
    return [key for key in sorted(area_places.CATEGORY_LABELS.keys() | ALIASES.keys())
            if word in " ".join((key, *area_places.CATEGORY_LABELS.get(key, ()), area_places.CATEGORY_TE.get(key, ""), ALIASES.get(key, ""))).casefold()]


def search(db: Session, query: CityQuery) -> list[dict]:
    town = locations.here()
    if town.kind != "city" or town.status != "published":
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
    a, pin = AreaPlace, ShopPosition
    lat, lon = func.coalesce(pin.lat, a.lat), func.coalesce(pin.lon, a.lon)
    conditions = [
        a.location_id == town.id, a.active.is_(True), a.gone_on.is_(None),
        or_(a.check.is_(False), a.decided == "confirmed"),
        a.decided.is_distinct_from("hidden"), lat.is_not(None), lon.is_not(None),
    ]
    # Bind all input and escape SQL wildcards. Every word must match a name, area, type or category.
    for word in dict.fromkeys(term.split()):
        cats = categories(word) if len(word) > 1 else []
        conditions.append(or_(func.lower(a.name).contains(word, autoescape=True),
                              func.lower(a.locality).contains(word, autoescape=True),
                              func.lower(a.type).contains(word, autoescape=True),
                              a.category.in_(cats)))
    rank = case((func.lower(a.name) == term, 0),
                (func.lower(a.name).startswith(term, autoescape=True), 1), else_=2)
    order = [rank]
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
                           lat=y, lon=x, metres=distance)
    return [{k: v for k, v in kept[i].items() if k != "key"} for i in sorted(kept)[:24]]
