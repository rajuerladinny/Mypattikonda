"""What a town's Trains page shows: the stations to use, the trains that stop at one of them and where they go.

A town with a station opens on its own. A town without one (Pattikonda) opens on a station near it, by road. Nothing is
written for one town: stations and roads come from data/distances.json, trains from each published town's own list."""

from __future__ import annotations

import re
from html import escape as e

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import distances, locations, town_facts
from . import services as svc
from .models import Train
from .routers import trains as trains_api

NEAR_KM = 100  # by road: farther than this is no help to somebody going by train
NEAR_STATIONS = 4

# A city's stations, as timetables write them: somebody going to Hyderabad may get down at any of these.
CITY_STATIONS = {
    "hyderabad": ("secunderabad", "kacheguda", "nampally", "hyderabad deccan", "lingampally", "begumpet", "charlapalli", "cherlapalli"),
    "bengaluru": ("bangalore", "ksr bengaluru", "ksr bangalore", "krantivira sangolli rayanna", "bengaluru cantonment", "bangalore cantonment",
                  "yesvantpur", "yeshwantpur", "yelahanka", "krishnarajapuram", "smvt bengaluru", "smvb bengaluru", "sir m visvesvaraya terminal"),
}
_CITY = {name: city for city, names in CITY_STATIONS.items() for name in names}


def place_key(name: str) -> str:
    """"Kurnool City" and "Kurnool" are one place to go to, and so are Kacheguda and Hyderabad."""
    plain = re.sub(r"[^a-z0-9 ]", " ", name.lower())
    plain = re.sub(r"\s+(junction|jn|city|town|main|central|terminal|terminus)$", "", " ".join(plain.split()))
    whole = " ".join(re.sub(r"[^a-z0-9 ]", " ", name.lower()).split())
    return (_CITY.get(whole) or _CITY.get(plain) or plain).replace(" ", "-")


def _place(key: str, written: str) -> dict:
    try:
        return {"key": key, "name_en": distances.place(key)["name"][0], "name_te": distances.local_name(key)}
    except KeyError:
        return {"key": key, "name_en": written, "name_te": written}


def _station(pair: dict) -> dict:
    """A measured station; its code is part of its name in the file: "Guntakal Junction (GTL)"."""
    words = [re.sub(r" (railway station|రైల్వే స్టేషన్)$", "", re.sub(r" \([A-Z]+\)$", "", n)) for n in distances.place(pair["a"])["from"]]
    lat, lon = distances.place(pair["a"])["point"]
    return {"code": re.search(r"\(([A-Z]+)\)$", distances.place(pair["a"])["from"][0])[1], "slug": distances.slug(pair), "name_en": words[0],
            "name_te": words[1] if locations.here().second_lang == "te" else words[2] if len(words) > 2 else words[0], "lat": lat, "lon": lon}


def _rows(db: Session, town: str, codes: list[str]) -> dict[str, list[Train]]:
    """The town's published trains at each of these stations. One that names no station is at the town's main one."""
    where = locations.get(town)
    if where is None or (where.status != "published" and town != locations.here().slug):
        return {}
    with locations.using(town):
        rows = db.scalars(select(Train).where(Train.status == "published")).all()
        main = (trains_api.station(db) or {}).get("code") if rows else None
    main = main if main in codes else codes[0]
    out: dict[str, list[Train]] = {}
    for t in rows:
        out.setdefault(t.station if t.station in codes else main, []).append(t)
    return out


def stations(db: Session) -> list[tuple[dict, list[Train]]]:
    """The town's own stations, then those near it by road, each with its trains."""
    here = locations.here().slug
    out = []
    own = [{**_station(p), "own": True, "km": p.get("km"), "walk_km": p.get("walk_km"), "from_road": None, "town_en": None, "town_te": None}
           for p in distances.stations(here)]
    if not own and ((st := trains_api.station(db)) or db.scalar(select(Train.id).where(Train.status == "published").limit(1))):
        town = locations.here()  # not measured: as an editor named it, or trains entered without naming it
        st = st or {"name": town.name_en, "name_te": town.name_te}
        km = st.get("km_from_town")
        own = [{"code": st.get("code") or "", "slug": None, "name_en": st["name"], "name_te": st.get("name_te") or st["name"], "lat": None, "lon": None,
                "own": not km, "km": km, "walk_km": None, "from_road": None, "town_en": None, "town_te": None}]
    if own:
        rows = _rows(db, here, [s["code"] for s in own])
        out += [(s, rows.get(s["code"], [])) for s in own]
        out.sort(key=lambda x: -len(x[1]))
    near = []
    for r in town_facts.roads(limit=99):
        if r["km"] > NEAR_KM:
            break
        there = distances.other(distances.get(r["slug"]), here)
        found = [(p, _station(p)) for p in distances.stations(there)]
        if not found or any(s["code"] == st["code"] for s, _ in out for _, st in found):
            continue
        rows = _rows(db, there, [s["code"] for _, s in found])
        pair, best = max(found, key=lambda x: len(rows.get(x[1]["code"], [])))  # one station for each town around
        near.append(({**best, "slug": r["slug"], "own": False, "km": r["km"], "walk_km": None, "from_road": pair.get("km") or pair.get("walk_km"),
                      "town_en": r["name_en"], "town_te": r["name_te"]}, rows.get(best["code"], [])))
        if len(near) == NEAR_STATIONS:
            break
    return out + near


def _goes(t: Train, at: str) -> list[dict]:
    """The places a train goes to from here, in order, with the time where the timetable's was entered."""
    if t.departs is None:
        return []
    out = [{"to": place_key(c["place"]), "place": c["place"], "at": c["at"], "day": c["day"]} for c in sorted(t.calls or [], key=lambda c: (c["day"], c["at"]))]
    end = place_key(t.destination)
    if end != at and end not in {c["to"] for c in out}:
        out.append({"to": end, "place": t.destination, "at": None, "day": None})
    return out


def data(db: Session, code: str | None = None) -> dict:
    now = svc.local_now()
    found = stations(db)
    code = (code or "").upper()
    chosen = next((x for x in found if code and x[0]["code"] == code), None) or next((x for x in found if x[1]), found[0] if found else None)
    listed = []
    for s, rows in found:
        nxt = trains_api.next_trains([t for t in rows if t.departs], now, 1)
        listed.append({**s, "today": sum(trains_api._runs_on(t, now.date()) for t in rows), "next": nxt[0]["when"] if nxt else None})
    out = {"own_station": bool(found and found[0][0]["own"]), "station": None, "stations": listed, "trains": [], "places": [], "checked": None}
    if chosen is None:
        return out
    s, rows = chosen
    out["station"] = next(x for x in listed if x["code"] == s["code"])
    at = place_key(s["town_en"] or locations.here().name_en)
    places: dict[str, dict] = {}
    for t in sorted(rows, key=lambda t: (trains_api._at(t), t.number)):
        goes = _goes(t, at)
        for to, c in {c["to"]: c for c in goes}.items():
            places.setdefault(to, {**_place(to, c["place"]), "trains": 0})["trains"] += 1
        out["trains"].append(trains_api.out(t, now.date()) | {"goes": goes})
    out["places"] = sorted(places.values(), key=lambda p: (-p["trains"], p["name_en"]))
    out["checked"] = min((t.verified_at for t in rows if t.verified_at), default=None)
    return out


def any_trains(db: Session) -> bool:
    return any(rows for _, rows in stations(db))


def words(d: dict, lang: str) -> tuple[str, str]:
    """Title and description. Without any train they tell of the stations and promise no times."""
    te = lang == "te"
    key = "name_te" if te else "name_en"
    town = locations.here().name_te if te else locations.here().name_en
    names = [s[key] for s in d["stations"][:3]]
    if not d["trains"]:
        where = (f"{', '.join(names)}: దూరం, దారి. " if te else f"{', '.join(names)}: distance and the way there. ") if names else ""
        title = f"{town} రైళ్లు" if te else f"Trains from {town}"
        if names and d["own_station"]:
            title = f"{town} రైల్వే స్టేషన్: దూరం, దారి" if te else f"{town} railway station: distance and the way there"
        elif names:
            title = f"{town} దగ్గరి రైల్వే స్టేషన్లు: {', '.join(names)}" if te else f"Railway stations near {town}: {', '.join(names)}"
        return title, where + ("రైళ్ల సమయాలు ఇంకా చేర్చలేదు." if te else "Train times are not added yet.")
    to = ", ".join(p[key] for p in d["places"][:3])
    st, count = d["station"][key], len(d["trains"])
    if d["own_station"]:
        title = f"{town} రైళ్ల సమయాలు: {to}" if te else f"{town} train times: trains to {to}"
    else:
        title = f"{town} దగ్గరి రైల్వే స్టేషన్లు, రైళ్ల సమయాలు" if te else f"Trains near {town}: {', '.join(names)} stations"
    return title, (f"{st} స్టేషన్‌లో ఆగే {count} రైళ్లు: సమయాలు, నడిచే రోజులు. {to}కు వెళ్లే రైళ్లు చూడండి." if te
                   else f"{count} trains at {st}: times and running days. See the trains to {to}, from the railway timetable.")


def body(db: Session, lang: str) -> str:
    """The same stations and trains as text with links, for search engines."""
    from .page_facts import DAYS, _own, _t

    d = data(db)
    out = distances.links([p for s in d["stations"] if s["slug"] and (p := distances.get(s["slug"]))], lang)
    if not d["trains"]:
        return out
    items = []
    for t in d["trains"]:
        days = ", ".join(DAYS[x][{"te": 1, "kn": 2}.get(lang, 0)] for x in t["days"]) or _t(lang, "Daily", "ప్రతిరోజూ", "ಪ್ರತಿದಿನ")
        stops = "; ".join(f"{c['place']} {c['at']}" for c in t["goes"] if c["at"])
        items.append(e(f"{t['departs'] or t['arrives']} · {t['number']} {_own(lang, t['name'], t['name_te'])} · {t['origin']} → {t['destination']} · {days}"
                       + (f" · {stops}" if stops else "")))
    return f"<h2>{e(_own(lang, d['station']['name_en'], d['station']['name_te']))}</h2><ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>" + out
