"""A page per metro station of Bengaluru, /metro/<station>: "Indiranagar metro station: hospitals, ATMs, food nearby".

The stations and lines come from data/metro-stations.json (scripts/metro_stations.py makes it from two sources that agree).
What is around a station is the same open map data as the area pages (area_places.py), within a short walk. No train times.
The page itself is frontend/src/pages/metroStation.
"""

from __future__ import annotations

import json
from functools import cache
from html import escape as e
from pathlib import Path

from sqlalchemy.orm import Session

from . import locations

TOWN = "bengaluru"
WALK_M = 1000
SHOWN = 8  # places of each kind on the page
KINDS = ("restaurants", "cafes-juice", "banks-atms", "hospitals", "pharmacies", "hotels-lodges", "kirana", "malls-entertainment",
         "schools", "colleges", "bakeries", "salons", "gyms-yoga", "parks", "places-of-worship")
MIN_ANSWERS = 3  # of the five named at the top; with fewer, the page is not offered to search engines ("few" in the data)

TEXT = {
    "en": {"station": "{name} metro station", "title": "{name} metro station: hospitals, ATMs, food nearby · Bengaluru",
           "desc": "{name} metro station, Bengaluru, {line}: food, ATMs, hospitals and hotels within 1 km, nearest first, and the stations before and after.",
           "before_after": "Stations before and after", "change": "Change trains here: {lines}.", "within": "Within 1 km of the station", "areas": "Areas around the station",
           "all": "All metro stations", "credit": "Places and positions: OpenStreetMap contributors and Overture Maps. Straight-line distances; the walk is longer. Check before you go."},
    "kn": {"station": "{name} ಮೆಟ್ರೋ ನಿಲ್ದಾಣ", "title": "{name} ಮೆಟ್ರೋ ನಿಲ್ದಾಣ: ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆ, ಎಟಿಎಂ, ಹೋಟೆಲ್ · ಬೆಂಗಳೂರು",
           "desc": "{name} ಮೆಟ್ರೋ ನಿಲ್ದಾಣ, ಬೆಂಗಳೂರು, {line}: 1 ಕಿಮೀ ಒಳಗಿನ ಹೋಟೆಲ್, ಎಟಿಎಂ, ಆಸ್ಪತ್ರೆ, ವಸತಿ ಗೃಹಗಳು, ಹತ್ತಿರದವು ಮೊದಲು, ಮತ್ತು ಹಿಂದಿನ, ಮುಂದಿನ ನಿಲ್ದಾಣಗಳು.",
           "before_after": "ಹಿಂದಿನ ಮತ್ತು ಮುಂದಿನ ನಿಲ್ದಾಣಗಳು", "change": "ಇಲ್ಲಿ ರೈಲು ಬದಲಿಸಿ: {lines}.", "within": "ನಿಲ್ದಾಣದಿಂದ 1 ಕಿಮೀ ಒಳಗೆ", "areas": "ನಿಲ್ದಾಣದ ಸುತ್ತಲಿನ ಪ್ರದೇಶಗಳು",
           "all": "ಎಲ್ಲ ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು", "credit": "ಸ್ಥಳಗಳ ಮಾಹಿತಿ: OpenStreetMap ಮತ್ತು Overture Maps. ನೇರ ದೂರ; ನಡೆಯುವ ದೂರ ಹೆಚ್ಚು. ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."},
}
INDEX = {
    "en": ("Namma Metro stations: what is near each one · Bengaluru",
           "All 88 Namma Metro stations by line, Purple, Green, Yellow and Pink: open yours to see food, ATMs, hospitals and hotels within 1 km."),
    "kn": ("ನಮ್ಮ ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು: ಪ್ರತಿ ನಿಲ್ದಾಣದ ಬಳಿ ಏನಿದೆ · ಬೆಂಗಳೂರು",
           "ಮಾರ್ಗದ ಪ್ರಕಾರ ಎಲ್ಲ 88 ನಮ್ಮ ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು: ನಿಮ್ಮ ನಿಲ್ದಾಣ ತೆರೆದು 1 ಕಿಮೀ ಒಳಗಿನ ಹೋಟೆಲ್, ಎಟಿಎಂ, ಆಸ್ಪತ್ರೆ, ವಸತಿ ಗೃಹಗಳನ್ನು ನೋಡಿ."),
}


@cache
def data() -> dict:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "metro-stations.json").read_text(encoding="utf-8"))


@cache
def _by_slug() -> dict[str, dict]:
    return {s["slug"]: s for s in data()["stations"]}


def here() -> bool:
    return locations.here().slug == TOWN


def get(slug: str) -> dict | None:
    return _by_slug().get(slug) if here() else None


def paths() -> list[str]:
    """The station pages for search engines."""
    return [f"/metro/{s['slug']}" for s in data()["stations"] if not s.get("few")] if here() else []


def _short(s: dict) -> dict:
    return {k: s[k] for k in ("slug", "name", "name_local")}


@cache
def lines_of(slug: str) -> list[dict]:
    """The lines a station is on, with the stations before and after it on each."""
    by_name = {s["name"]: s for s in data()["stations"]}
    name, out = _by_slug()[slug]["name"], []
    for x in data()["lines"]:
        if name in x["stops"]:
            i = x["stops"].index(name)
            near = [by_name[x["stops"][n]] if 0 <= n < len(x["stops"]) else None for n in (i - 1, i + 1)]
            out.append({**{k: x[k] for k in ("id", "name", "name_local", "colour")},
                        "before": near[0] and _short(near[0]), "after": near[1] and _short(near[1])})
    return out


def around(db: Session, s: dict) -> dict:
    """How many places of each kind are within WALK_M, the nearest of each, and the ones named at the top."""
    from . import area_answers
    from .area_places import _around, _keep, _public, _unique

    def work() -> dict:
        by: dict[str, list[tuple]] = {c: [] for c in KINDS}
        for t in _around(db, s["lat"], s["lon"], WALK_M, list(KINDS)):
            by[t[2].category].append(t)
        near = {c: _unique(ts) for c, ts in by.items() if ts}
        first = [t for c in area_answers.ORDER if (t := next((t for t in near.get(c, ()) if area_answers.says_so(c, t[2].name)), None))]
        return {"kinds": [{"category": c, "n": len(ts), "places": [_public(t) for t in ts[:SHOWN]]} for c, ts in near.items()],
                "answers": [_public(t) for t in first]}
    return _keep(db, ("metro", s["slug"]), work)


def text(slug: str, lang: str) -> tuple[str, str] | None:
    """(title, description) of a station's page in English or Kannada."""
    if (s := get(slug)) is None:
        return None
    n = "name_local" if lang == "kn" else "name"
    t, line = TEXT["kn" if lang == "kn" else "en"], ", ".join(x[n] for x in lines_of(slug))
    return t["title"].format(name=s[n]), t["desc"].format(name=s[n], line=line)


def body(db: Session, s: dict, lang: str, link) -> tuple[str, str | None]:
    """The page as text, for readers without scripts and search engines, and its description with real names.
    ``link(path, words)`` makes a link."""
    from . import area_answers
    from .area_places import category_label, near_point

    lang = "kn" if lang == "kn" else "en"
    n, t = "name_local" if lang == "kn" else "name", TEXT[lang]
    station, lines, found = t["station"].format(name=s[n]), lines_of(s["slug"]), around(db, s)
    out = [f"<p>{e(', '.join(x[n] for x in lines))}. " + (e(t["change"].format(lines=", ".join(x[n] for x in lines))) if len(lines) > 1 else "") + "</p>"]
    out.append(f"<h2>{e(t['before_after'])}</h2><ul>" + "".join(
        f"<li>{e(x[n])}: " + " · ".join(link(f"/metro/{o['slug']}", o[n]) for o in (x["before"], x["after"]) if o) + "</li>" for x in lines) + "</ul>")
    if found["answers"]:
        out.append(f"<h2>{e(area_answers.HEAD[1 if lang == 'kn' else 0].format(area=station))}</h2><ul>" + "".join(
            f"<li>{e(area_answers.KIND[p['category']][1 if lang == 'kn' else 0])}: {e(p['name'])} · ≈ {area_answers.dist(p['dist'], lang)}</li>"
            for p in found["answers"]) + "</ul>")
    out.append(f"<h2>{e(t['within'])}</h2>")
    for k in found["kinds"]:
        out.append(f"<h3>{e(category_label(k['category'], lang))} ({k['n']})</h3><ul>" + "".join(
            f"<li>{e(p['name'])} · ≈ {area_answers.dist(p['dist'], lang)}</li>" for p in k["places"][:5]) + "</ul>")
    if areas := near_point(db, s["lat"], s["lon"], 6):
        out.append(f"<h2>{e(t['areas'])}</h2><ul>" + "".join(
            f"<li>{link('/near/' + a['slug'], a[n] or a['name'])} · ≈ {area_answers.dist(a['dist'], lang)}</li>" for a in areas) + "</ul>")
    out.append(f"<p>{link('/metro', t['all'])}</p><p>{e(t['credit'])}</p>")
    return "".join(out), area_answers.sentence(station, found["answers"], lang)


def index_body(lang: str, link) -> str:
    """Every station by line, for the metro page."""
    n = "name_local" if lang == "kn" else "name"
    by_name = {s["name"]: s for s in data()["stations"]}
    return "".join(f"<h2>{e(x[n])}</h2><ul>" + "".join(f"<li>{link('/metro/' + by_name[s]['slug'], by_name[s][n])}</li>" for s in x["stops"]) + "</ul>"
                   for x in data()["lines"])
