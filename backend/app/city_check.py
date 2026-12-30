"""Before a city opens: does its place list have enough data and coverage, is there room for it, and has a native
speaker checked the area names? And the area names themselves (M12).

The names come with the map data (data/places/city). A checked name is kept in the database (AreaName) and is used
instead of the file's everywhere the city list is read, so a correction needs no new file and survives a refresh."""

from __future__ import annotations

import re
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_places, locations, ops
from . import services as svc
from .models import AreaName, AreaPlace

MAX_AGE_DAYS = 120  # the monthly refresh (scripts/city_refresh.py) should have run by then
MIN_PAGES = 10
MIN_PER_CATEGORY = 10
SCRIPT = {"te": re.compile(r"[\u0C00-\u0C7F]"), "kn": re.compile(r"[\u0C80-\u0CFF]"), "hi": re.compile(r"[\u0900-\u097F]")}
LANGUAGE = {"te": "Telugu", "kn": "Kannada", "hi": "Hindi"}


def clean_name(text: str, lang: str) -> str:
    """The name tidied up. ValueError when it isn't written in the city's own language."""
    name = " ".join(text.split())
    if not SCRIPT[lang].search(name) or re.search(r"[A-Za-z<>{}]", name):
        raise ValueError(f"Write the name in {LANGUAGE[lang]} letters.")
    return name


def names(db: Session) -> dict:
    """Every area of the current city, the ones with their own page first: its name in the city's language, and whether
    a person has checked it."""
    city = area_places.city_of(locations.here().slug)
    if city is None:
        return {"items": [], "pages": 0, "pages_checked": 0, "lang": locations.here().second_lang}
    checked = {r.name: r for r in db.scalars(select(AreaName))}
    pages = {p["map_name"]: p for p in area_places.near_pages(db)}
    items, seen = [], set()
    for loc in city["localities"]:
        n = loc["name"]
        if n in seen:
            continue
        seen.add(n)
        row, page = checked.get(n), pages.get(n)
        items.append({"name": n, "name_local": loc.get("name_local"), "from_map": loc.get("name_map", loc.get("name_local")),
                      "page": page["slug"] if page else None, "places": page["total"] if page else 0,
                      "checked_on": row.checked_on.isoformat() if row else None})
    items.sort(key=lambda i: (-i["places"], i["name_local"] is None, i["name"].lower()))
    with_page = [i for i in items if i["page"]]
    # Use the same eligibility rules as the public pages. Include only real category links.
    samples = [{"title": i["name"], "path": "/near/" + i["page"]} for i in with_page[:5]]
    picked = set()
    for i in with_page:
        for category in pages[i["name"]]["counts"]:
            if category not in picked:
                samples.append({"title": i["name"] + " · " + area_places.category_label(category),
                                "path": "/near/" + i["page"] + "/" + category})
                picked.add(category)
                break
        if len(picked) == 2:
            break
    return {"items": items, "samples": samples, "pages": len(with_page), "pages_checked": sum(bool(i["checked_on"]) for i in with_page),
            "lang": locations.here().second_lang}


def check(db: Session) -> dict | None:
    """The four checks for the current city, or None for a town or a place without a city list. ``ok`` only when every line is."""
    here = locations.here()
    city = area_places.city_of(here.slug)
    if city is None or here.kind != "city":  # the sizes asked for below don't fit a small town
        return None
    live = (AreaPlace.area == city["area"], AreaPlace.active.is_(True))
    loaded = db.scalar(select(func.count()).select_from(AreaPlace).where(*live)) or 0
    per_cat = dict(db.execute(select(AreaPlace.category, func.count()).where(
        *live, AreaPlace.category.in_(area_places.NEAR_CATEGORIES)).group_by(AreaPlace.category)).all())
    thin = [c for c in area_places.NEAR_CATEGORIES if per_cat.get(c, 0) < MIN_PER_CATEGORY]
    age = _age(city.get("release"))
    room = ops.status(db)
    n = names(db)
    label, kinds = area_places.category_label, len(area_places.NEAR_CATEGORIES)

    def line(group, key, ok, label, have, more=None):
        return {"group": group, "key": key, "ok": bool(ok), "label": label, "have": have, "more": more}

    lines = [
        line("data", "loaded", loaded >= city["count"] > 0, "Every place in the list is on the server", f"{loaded:,} / {city['count']:,}"),
        line("data", "age", age is not None and age <= MAX_AGE_DAYS, f"Map data is less than {MAX_AGE_DAYS} days old", (city.get("release") or "?")[:10]),
        line("coverage", "pages", n["pages"] >= MIN_PAGES, f"At least {MIN_PAGES} areas have their own page", str(n["pages"])),
        line("coverage", "categories", not thin, f"At least {MIN_PER_CATEGORY} places of each everyday kind", f"{kinds - len(thin)} / {kinds}",
             ", ".join(label(c) for c in thin) or None),
        line("storage", "room", room["size_ok"], "The database has room", f"{room['db_used_pct']}%"),
        line("storage", "backup", room["backup_ok"], "Last night's backup worked", (room["last_backup_at"] or "?")[:10]),
        line("editorial", "names", 0 < n["pages"] == n["pages_checked"], "A native speaker checked the names of areas with a page",
             f"{n['pages_checked']} / {n['pages']}"),
    ]
    return {"ok": all(x["ok"] for x in lines), "lines": lines}


def _age(release: str | None) -> int | None:
    try:
        return (svc.local_today() - date.fromisoformat((release or "")[:10])).days
    except ValueError:
        return None


def review_queue(db: Session) -> list[dict]:
    """Candidates for editors, never automatic removals. Compare names only within a small map cell."""
    query = select(AreaPlace.ref_id, AreaPlace.name, AreaPlace.category, AreaPlace.locality,
                   AreaPlace.lat, AreaPlace.lon).where(
        AreaPlace.active.is_(True), AreaPlace.gone_on.is_(None), AreaPlace.decided.is_(None),
        AreaPlace.check.is_(False)
    ).order_by(AreaPlace.id).execution_options(yield_per=500)
    seen = {}
    issues = []
    for ref, name, category, locality, lat, lon in db.execute(query):
        words = re.findall(r"[^\W_]+", name.casefold())
        if (category == "tuition-preschools" and set(words).intersection({"media", "realty", "logistics", "motors"})
                and not set(words).intersection({"school", "academy", "tuition"})):
            issues.append({"reason": "Check category", "name": name, "area": locality, "category": category})
        elif words and len(words[0]) >= 4 and lat is not None and lon is not None:
            key = (category, round(lat, 3), round(lon, 3), words[0])
            other = seen.setdefault(key, (ref, name))
            if other[0] != ref:
                issues.append({"reason": "Possible duplicate", "name": f"{other[1]} / {name}",
                               "area": locality, "category": category})
        if len(issues) >= 30:
            break
    return issues
