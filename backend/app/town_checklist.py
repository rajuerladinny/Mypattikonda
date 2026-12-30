"""What a town needs beyond its editors' own entries (Admin → Mana Ooru towns): name and logo, place list, area names,
pages for search engines and distances. Each line says whether it is a must before people are told about the town, and
who can do it: an editor ("tab"), or a change in the code. Advice only: publishing is never blocked."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_places, city_check, distances, locations, logos, seo, town_facts
from .area_answers import TOWN_STATION
from .models import Location, TripPlan

GROUPS = {"editors": "local", "numbers": "local", "places": "local", "published_places": "local", "buses": "local", "pin": "local", "prices": "local",
          "channel": "local", "areas": "places", "metro": "travel"}  # the lines of routers/ooru._readiness
MUST = {"numbers", "places"}  # a town can start without an editor of its own


def lines(db: Session, row: Location) -> list[dict]:
    """For the town in ``row``, which must be the current one."""
    slug, city, big = row.slug, area_places.city_of(row.slug), row.kind == "city"
    names = city_check.names(db)
    areas = city["localities"] if city else []
    named = sum(bool(a.get("name_local")) for a in areas)
    popular = area_places.popular_areas(db, slug) if city else []
    chosen = slug in area_places.NEAR_PREFER or slug in area_places._POPULAR_MORE
    stations = len(distances.stations(slug)) or int(slug in TOWN_STATION)
    roads = len(town_facts.roads(99))
    trips = db.scalar(select(func.count()).select_from(TripPlan).where(TripPlan.status == "published")) or 0

    def line(group: str, key: str, ok: object, label: str, have: object, must: bool = False, tab: str | None = None,
             note: str | None = None) -> dict:
        return {"group": group, "key": key, "ok": bool(ok), "label_en": label, "have": str(have), "must": must, "tab": tab, "note": note}

    out = [
        line("basics", "name", city_check.SCRIPT[row.second_lang].search(row.name_te or ""), "Name in the town's language", row.name_te or "–", True),
        line("basics", "logo", slug in logos.BUILT_IN or row.logo, "Its own logo", "yes" if slug in logos.BUILT_IN or row.logo else "a letter", True),
        line("places", "list", city and city["count"], "List of places from the open maps", f"{city['count']:,}" if city else "none", True),
        line("places", "popular", popular, "Popular areas to choose from", len(popular) or "none",
             note=("chosen by hand" if chosen else "chosen automatically") if popular else None),
        line("language", "area_names", areas and 2 * named >= len(areas), "Areas named in the town's language (half or more)", f"{named:,} / {len(areas):,}"),
        line("pages", "intro", town_facts.text("about") and town_facts.text(""), "Its own introduction for Google", "yes" if town_facts.text("about") else "none", True),
        line("pages", "photo", town_facts.cover(db), "A photo of the town", "yes" if town_facts.cover(db) else "none", True, "Photos & slides"),
        line("travel", "roads", roads, "Road distances to towns and temples", roads or "none"),
        line("travel", "trips", trips, "Suggested trips", trips or "none", tab="Trips"),
    ]
    if slug != "bengaluru":  # its area pages give the nearest metro station instead
        out.append(line("travel", "station", stations, "Railway station for distances", stations or "none"))
    if names["pages"]:
        out.append(line("language", "names_checked", names["pages_checked"] == names["pages"], "Names on area pages checked by a native reader",
                        f"{names['pages_checked']} / {names['pages']}", tab="Area names"))
    if big:
        out.append(line("pages", "area_pages", names["pages"] >= city_check.MIN_PAGES, "Areas with their own page (10 or more)", names["pages"]))
        out.append(line("travel", "planner", slug in seo.TRIPS, "Trip planner for visitors", "yes" if slug in seo.TRIPS else "none"))
    return out
