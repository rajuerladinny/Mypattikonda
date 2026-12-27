"""The family trips and the Sankranti page as plain text for search engines: the same places, hours and prices as on the
page itself (data/trips.json, written by scripts/export_trips.mjs)."""

from __future__ import annotations

import json
from functools import lru_cache
from html import escape as e
from pathlib import Path

LANG = {"en": 0, "te": 1, "kn": 2}
SHUT = (("Closed on Sundays", "ఆదివారం మూసివేత", "ಭಾನುವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"),
        ("Closed on Mondays", "సోమవారం మూసివేత", "ಸೋಮವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"),
        ("Closed on Tuesdays", "మంగళవారం మూసివేత", "ಮಂಗಳವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"),
        ("Closed on Wednesdays", "బుధవారం మూసివేత", "ಬುಧವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"),
        ("Closed on Thursdays", "గురువారం మూసివేత", "ಗುರುವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"),
        ("Closed on Fridays", "శుక్రవారం మూసివేత", "ಶುಕ್ರವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"),
        ("Closed on Saturdays", "శనివారం మూసివేత", "ಶನಿವಾರ ಮುಚ್ಚಿರುತ್ತದೆ"))
OPEN = ("Open", "తెరిచే వేళలు", "ತೆರೆದಿರುವ ಸಮಯ")
WEEKEND = ("Saturday and Sunday", "శని, ఆదివారాల్లో", "ಶನಿವಾರ, ಭಾನುವಾರ")
SUNDAY = ("Sunday", "ఆదివారం", "ಭಾನುವಾರ")
DAY = ("Day {}", "{}వ రోజు", "ದಿನ {}")
IF_TIME = ("If you have time", "సమయం ఉంటే", "ಸಮಯವಿದ್ದರೆ")


@lru_cache
def trips() -> dict:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "trips.json").read_text(encoding="utf-8"))


def clock(m: int) -> str:
    h = m // 60 % 24
    return f"{h % 12 or 12}:{m % 60:02d} {'am' if h < 12 else 'pm'}"


def _hours(spans: list) -> str:
    return ", ".join(f"{clock(a)} – {clock(b)}" for a, b in spans)


def _facts(s: dict, i: int) -> list[str]:
    out = []
    if s.get("hours"):
        text = f"{OPEN[i]} {_hours(s['hours'])}"
        for key, label in (("weekend", WEEKEND), ("sunday", SUNDAY)):
            if s.get(key):
                text += f"; {label[i]} {_hours(s[key])}"
        out.append(text)
    if s.get("closedOn") is not None:
        out.append(SHUT[s["closedOn"]][i])
    if t := s.get("ticket"):
        out.append((f"Adult ₹{t['adult']:,} · child ₹{t['child']:,}", f"పెద్దలు ₹{t['adult']:,} · పిల్లలు ₹{t['child']:,}",
                    f"ವಯಸ್ಕರು ₹{t['adult']:,} · ಮಕ್ಕಳು ₹{t['child']:,}")[i] + (" " + ("onwards", "నుంచి", "ರಿಂದ")[i] if t.get("onwards") else ""))
    if s.get("note"):
        out.append(s["note"][i])
    return out


def itinerary(city: str, lang: str) -> str:
    """Every day of one trip: its places in order, with hours, closed days and ticket prices from official pages."""
    i, trip, out = LANG.get(lang, 0), trips()[city], []
    for n, day in enumerate(trip["days"], 1):
        out.append(f"<h2>{e(DAY[i].format(n))}: {e(day['title'][i])}</h2><p>{e(day['tip'][i])}</p>")
        for extra in (False, True):
            stops = [s for s in day["stops"] if bool(s.get("optional")) == extra]
            if stops:
                out.append((f"<p>{e(IF_TIME[i])}:</p>" if extra else "") + "<ul>" + "".join(
                    f"<li><strong>{e(s['name'][i])}</strong>{''.join('. ' + e(f.rstrip('.')) for f in _facts(s, i))}</li>" for s in stops) + "</ul>")
    return "".join(out) + f"<p><small>{e(trip['sources'][i])}</small></p>"


def structured(city: str, title: str, description: str, url: str) -> dict:
    """schema.org TouristTrip: the trip and its places, for search engines."""
    stops = [s for d in trips()[city]["days"] for s in d["stops"] if not s.get("optional")]
    return {"@context": "https://schema.org", "@type": "TouristTrip", "name": title, "description": description, "url": url,
            "itinerary": {"@type": "ItemList", "itemListElement": [
                {"@type": "ListItem", "position": n, "item": {
                    "@type": "TouristAttraction", "name": s["name"][0],
                    "geo": {"@type": "GeoCoordinates", "latitude": s["point"][0], "longitude": s["point"][1]}}}
                for n, s in enumerate(stops, 1)]}}


def places(city: str, lang: str) -> str:
    """The names of one trip's places, for the page where a family makes its own trip."""
    i = LANG.get(lang, 0)
    return e(", ".join(s["name"][i] for d in trips()[city]["days"] for s in d["stops"]))


def sankranti(lang: str, kannada_town: bool) -> str:
    """The three days as the page shows them, and the photo contest."""
    from . import sankranti as s

    i = LANG.get(lang, 0)
    month = ("January", "జనవరి", "ಜನವರಿ")[i]
    week = (("Thursday", "గురువారం", "ಗುರುವಾರ"), ("Friday", "శుక్రవారం", "ಶುಕ್ರವಾರ"), ("Saturday", "శనివారం", "ಶನಿವಾರ"))
    rangoli = ("Rangoli at the door, and ellu-bella and sugarcane shared with neighbours.", "", "ಮನೆ ಮುಂದೆ ರಂಗೋಲಿ, ನೆರೆಹೊರೆಯವರೊಂದಿಗೆ ಎಳ್ಳು ಬೆಲ್ಲ, ಕಬ್ಬು.")
    muggulu = ("Muggulu and gobbemmalu at the door, and new rice cooked as pongali.", "ఇంటి ముందు ముగ్గులు, గొబ్బెమ్మలు, కొత్త బియ్యంతో పొంగలి.", "")
    days = (("bhogi", ("Bhogi", "భోగి", "ಭೋಗಿ"), ("Bonfire before sunrise, and old things make way for new.", "తెల్లవారుజామున భోగి మంటలు, సాయంత్రం పిల్లలకు భోగి పళ్లు.", "ಹಬ್ಬದ ಹಿಂದಿನ ದಿನ: ಮನೆ ಸ್ವಚ್ಛತೆ, ಹಬ್ಬದ ತಯಾರಿ.")),
            ("sankranti", ("Sankranti", "సంక్రాంతి", "ಸಂಕ್ರಾಂತಿ"), rangoli if kannada_town else muggulu),
            ("kanuma", ("Kanuma", "కనుమ", "ಕನುಮ"), ("The day to thank and decorate the cattle.", "పశువులను అలంకరించి పూజించే రోజు.", "ದನಕರುಗಳನ್ನು ಅಲಂಕರಿಸಿ ಪೂಜಿಸುವ ದಿನ.")))
    out = []
    for key, name, text in days:
        d = s.DAYS[key]
        day = week[d.weekday() - 3][i]
        when = f"{day}, {d.day} {month} {d.year}" if i == 0 else f"{d.year} {month} {d.day}, {day}" if i == 1 else f"{day}, {d.day} {month} {d.year}"
        out.append(f"<h2>{e(name[i])}: {e(when)}</h2><p>{e(text[i])}</p>")
    return "".join(out)
