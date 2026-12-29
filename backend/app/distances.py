"""Road distances between places people search for ("Gooty to Kasapuram distance"): data/distances.json, measured on
OpenStreetMap roads by scripts/road_distances.py and written only where two route planners agree. Each pair has one
main page, in the town that has it in the file; it opens in every town.

A pair with its own "slug" is a railway station and the bus stand of the same town: short, so to 100 metres, and also
on foot. Where the planners agree on the walk but not on the road, "road" holds the range they found."""

from __future__ import annotations

import json
import math
from datetime import date
from functools import cache
from html import escape as e
from pathlib import Path

from . import locations

SPEED = 40  # km an hour, for the plain sum "how long would it take"
WALK = 5


@cache
def _data() -> dict:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "distances.json").read_text(encoding="utf-8"))


def place(key: str) -> dict:
    return _data()["places"][key]


def town_place(town: str) -> dict | None:
    """The bus stand a town's roads are measured from; None for a town not measured yet."""
    p = _data()["places"].get(town)
    return p if p and p.get("town") == town else None


def is_town(name: str) -> bool:
    """Is this the road between two towns (not to a temple)?"""
    p = get(name)
    return bool(p) and all(town_place(p[x]) for x in "ab")


def slug(pair: dict) -> str:
    return pair.get("slug") or f"{pair['a']}-to-{pair['b']}"


def is_station(pair: dict) -> bool:
    return "slug" in pair


def pairs() -> list[dict]:
    return _data()["pairs"]


def get(name: str) -> dict | None:
    return next((p for p in pairs() if slug(p) == name), None)


def turned(name: str) -> str | None:
    """The page's own address when somebody asks for it the other way round (kasapuram-to-gooty)."""
    return next((slug(p) for p in pairs() if name in (f"{p['b']}-to-{p['a']}", *p.get("also", ()))), None)


def of_town(town: str) -> list[dict]:
    """The distances a town's list shows: from or to the town, nearest first, then the others kept there, its stations last."""
    mine = [p for p in pairs() if town in (p["a"], p["b"])]
    return sorted(mine + [p for p in pairs() if p["town"] == town and p not in mine],
                  key=lambda p: (is_station(p), town not in (p["a"], p["b"]), p.get("km") or 0))


def near(pair: dict) -> list[dict]:
    """Other distances from or to the same places: the first place's own come first, nearest first."""
    found = [p for p in pairs() if p is not pair and {p["a"], p["b"]} & {pair["a"], pair["b"]}]
    return sorted(found, key=lambda p: (is_station(p), pair["a"] not in (p["a"], p["b"]), p.get("km") or 0))


def other(pair: dict, town: str) -> str:
    return pair["b"] if pair["a"] == town else pair["a"]


def local_name(key: str) -> str:
    """The place's name in the current town's own language; English where that isn't known."""
    en, te, *kn = place(key)["name"]
    lang = locations.here().second_lang
    return te if lang == "te" else (kn or [en])[0] if lang == "kn" else en


def stations(town: str) -> list[dict]:
    """The town's railway stations, each with the way to its bus stand."""
    return [p for p in pairs() if is_station(p) and p["town"] == town]


def touching(visits: list[str], town: str) -> list[dict]:
    """Distances to or from these places to visit, the town's own first."""
    found = [p for p in pairs() if any(_data()["places"][p[x]].get("visit") in visits for x in "ab")]
    return sorted(found, key=lambda p: town not in (p["a"], p["b"]))


def _word(place: str, lang: str, key: str = "name") -> str:
    words = _data()["places"][place][key]
    return words[{"en": 0, "te": 1}.get(lang, 2)] if lang != "kn" or len(words) > 2 else words[0]


def kannada(pair: dict) -> bool:
    return all(len(_data()["places"][pair[x]]["name"]) > 2 for x in "ab")


def title(pair: dict, lang: str) -> str:
    if is_station(pair):
        return _station_title(pair, lang)
    a, b, km = _word(pair["a"], lang), _word(pair["b"], lang), pair["km"]
    return {"te": f"{a} నుండి {b} దూరం: సుమారు {km} కి.మీ.", "kn": f"{a} – {b} ದೂರ: ಸುಮಾರು {km} ಕಿ.ಮೀ."}.get(
        lang, f"{a} to {b} distance: about {km} km by road")


def answer(pair: dict, lang: str) -> str:
    if is_station(pair):
        return _station_answer(pair, lang)
    a, b = _word(pair["a"], lang, "from"), _word(pair["b"], lang, "from")
    n, m, km = _word(pair["a"], lang), _word(pair["b"], lang), pair["km"]
    return {"te": f"{n} నుండి {m} రోడ్డు మార్గంలో సుమారు {km} కి.మీ. ({a} నుండి {b} వరకు).",
            "kn": f"{n} ಮತ್ತು {m} ನಡುವೆ ರಸ್ತೆ ದೂರ ಸುಮಾರು {km} ಕಿ.ಮೀ. ({a} – {b})."}.get(
        lang, f"{n} to {m} is about {km} km by road, from {a} to {b}.")


def _station_title(pair: dict, lang: str) -> str:
    a = _word(pair["a"], lang)
    if km := pair.get("km"):
        return {"te": f"{a} నుండి బస్టాండ్ దూరం: {km} కి.మీ.", "kn": f"{a} – ಬಸ್ ನಿಲ್ದಾಣ ದೂರ: {km} ಕಿ.ಮೀ."}.get(
            lang, f"{a} to bus stand distance: {km} km")
    km = pair["walk_km"]
    return {"te": f"{a} నుండి బస్టాండ్: నడకలో {km} కి.మీ.", "kn": f"{a} – ಬಸ್ ನಿಲ್ದಾಣ: ನಡಿಗೆ {km} ಕಿ.ಮೀ."}.get(
        lang, f"{a} to bus stand: {km} km on foot")


def _station_answer(pair: dict, lang: str) -> str:
    a, km, walk = _word(pair["a"], lang), pair.get("km"), pair.get("walk_km")
    if km and walk:
        return {"te": f"{a} నుండి బస్టాండ్ వరకు రోడ్డు మార్గంలో సుమారు {km} కి.మీ., నడిచి వెళ్తే సుమారు {walk} కి.మీ.",
                "kn": f"{a} ಇಂದ ಬಸ್ ನಿಲ್ದಾಣಕ್ಕೆ ರಸ್ತೆಯಲ್ಲಿ ಸುಮಾರು {km} ಕಿ.ಮೀ., ನಡೆದು ಹೋದರೆ ಸುಮಾರು {walk} ಕಿ.ಮೀ."}.get(
            lang, f"{a} to the bus stand is about {km} km by road and about {walk} km on foot.")
    if km:
        return {"te": f"{a} నుండి బస్టాండ్ వరకు రోడ్డు మార్గంలో సుమారు {km} కి.మీ.",
                "kn": f"{a} ಇಂದ ಬಸ್ ನಿಲ್ದಾಣಕ್ಕೆ ರಸ್ತೆಯಲ್ಲಿ ಸುಮಾರು {km} ಕಿ.ಮೀ."}.get(lang, f"{a} to the bus stand is about {km} km by road.")
    low, high = pair["road"]
    return {"te": f"{a} నుండి బస్టాండ్ వరకు నడిచి వెళ్తే సుమారు {walk} కి.మీ. వాహనంలో వెళ్లే దారిని బట్టి {low} నుండి {high} కి.మీ.",
            "kn": f"{a} ಇಂದ ಬಸ್ ನಿಲ್ದಾಣಕ್ಕೆ ನಡೆದು ಹೋದರೆ ಸುಮಾರು {walk} ಕಿ.ಮೀ. ವಾಹನದಲ್ಲಿ ಹೋಗುವ ದಾರಿಯಂತೆ {low} ರಿಂದ {high} ಕಿ.ಮೀ."}.get(
        lang, f"{a} to the bus stand is about {walk} km on foot. By vehicle it is {low} to {high} km, depending on the road taken.")


def walk_minutes(pair: dict) -> int:
    """At an ordinary walk, rounded up to 5 minutes."""
    return math.ceil(pair["walk_km"] / WALK * 12) * 5


def _station_more(pair: dict, lang: str) -> list[str]:
    out = []
    if pair.get("walk_km"):
        m = walk_minutes(pair)
        out.append({"te": f"నడకకు సుమారు {m} నిమిషాలు.", "kn": f"ನಡಿಗೆಗೆ ಸುಮಾರು {m} ನಿಮಿಷ."}.get(lang, f"The walk takes about {m} minutes."))
    out.append({"te": "బస్టాండ్ నుండి రైల్వే స్టేషన్‌కు కూడా దాదాపు ఇంతే దూరం.", "kn": "ಬಸ್ ನಿಲ್ದಾಣದಿಂದ ರೈಲು ನಿಲ್ದಾಣಕ್ಕೂ ಸುಮಾರು ಇಷ್ಟೇ ದೂರ."}.get(
        lang, "It is about the same from the bus stand to the railway station."))
    return out


def minutes(pair: dict) -> int:
    return round(pair["km"] / SPEED * 12) * 5


def _time(pair: dict, lang: str) -> str:
    h, m = divmod(minutes(pair), 60)
    if lang == "en":
        return " ".join(x for x in (f"{h} hour" + ("s" if h > 1 else "") if h else "", f"{m} minutes" if m else "") if x)
    hour, minute = ("గంట" if h == 1 else "గంటల", "నిమిషాలు") if lang == "te" else ("ಗಂಟೆ", "ನಿಮಿಷ")
    if lang == "te" and h and not m:
        hour = "గంట" if h == 1 else "గంటలు"
    return " ".join(x for x in (f"{h} {hour}" if h else "", f"{m} {minute}" if m else "") if x)


def description(pair: dict, lang: str) -> str:
    if is_station(pair):
        return " ".join([answer(pair, lang), *_station_more(pair, lang)])
    both, t = 2 * pair["km"], _time(pair, lang)
    return answer(pair, lang) + {
        "te": f" వెళ్లి రావడానికి సుమారు {both} కి.మీ. గంటకు {SPEED} కి.మీ. వేగంతో {t}.",
        "kn": f" ಹೋಗಿ ಬರಲು ಸುಮಾರು {both} ಕಿ.ಮೀ. ಗಂಟೆಗೆ {SPEED} ಕಿ.ಮೀ. ವೇಗದಲ್ಲಿ {t}.",
    }.get(lang, f" There and back: about {both} km. At {SPEED} km an hour: {t}.")


def details(pair: dict, lang: str) -> list[str]:
    """What the page says besides the answer: another road, the road it was measured on, and how."""
    out = []
    if is_station(pair):
        a, b = _word(pair["a"], lang, "from"), _word(pair["b"], lang, "from")
        out.append({"te": f"{a} నుండి {b} వరకు కొలిచినది.", "kn": f"{a} ಇಂದ {b} ವರೆಗೆ ಅಳೆದದ್ದು."}.get(lang, f"Measured from {a} to {b}."))
        if len(stations(pair["town"])) > 1:
            out.append(TWO[{"te": 1, "kn": 2}.get(lang, 0)])
    if km := pair.get("other_km"):
        out.append({"te": f"మరో ప్రధాన రోడ్డులో సుమారు {km} కి.మీ.", "kn": f"ಇನ್ನೊಂದು ಮುಖ್ಯ ರಸ್ತೆಯಲ್ಲಿ ಸುಮಾರು {km} ಕಿ.ಮೀ."}.get(
            lang, f"By another main road it is about {km} km."))
    for via in pair.get("through", ()):
        if via in THROUGH:
            out.append(THROUGH[via][{"te": 1, "kn": 2}.get(lang, 0)])
    day = date.fromisoformat(_data()["measured"])
    out.append({"te": f"ఓపెన్‌స్ట్రీట్‌మ్యాప్ రోడ్ల మీద {day:%d-%m-%Y} న కొలిచినది. మీరు వెళ్లే దారిని బట్టి కొంచెం మారవచ్చు.",
                "kn": f"ಓಪನ್‌ಸ್ಟ್ರೀಟ್‌ಮ್ಯಾಪ್ ರಸ್ತೆಗಳಲ್ಲಿ {day:%d-%m-%Y} ರಂದು ಅಳೆದದ್ದು. ನೀವು ಹೋಗುವ ದಾರಿಯಿಂದ ಸ್ವಲ್ಪ ಬದಲಾಗಬಹುದು."}.get(
        lang, f"Measured on OpenStreetMap roads on {day.day} {day:%B %Y}. It can change a little with the road you take."))
    return out


TWO = ("Gooty has two railway stations, Gooty Junction (GY) and Gooty Fort (GYF). Check the name on your ticket.",
       "గుత్తికి రెండు రైల్వే స్టేషన్లు ఉన్నాయి: గుత్తి జంక్షన్ (GY), గుత్తి ఫోర్ట్ (GYF). మీ టికెట్‌పై ఉన్న పేరు చూసుకోండి.",
       "ಗುತ್ತಿಯಲ್ಲಿ ಎರಡು ರೈಲು ನಿಲ್ದಾಣಗಳಿವೆ: ಗುತ್ತಿ ಜಂಕ್ಷನ್ (GY) ಮತ್ತು ಗುತ್ತಿ ಫೋರ್ಟ್ (GYF). ನಿಮ್ಮ ಟಿಕೆಟ್‌ನಲ್ಲಿರುವ ಹೆಸರು ನೋಡಿ.")
THROUGH = {"dornala": ("Measured on the road through Dornala.", "దోర్నాల మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ದೋರ್ನಾಳ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."),
           "pattikonda": ("Measured on the road through Pattikonda.", "పత్తికొండ మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ಪತ್ತಿಕೊಂಡ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."),
           "gooty": ("Measured on the road through Gooty.", "గుత్తి మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ಗುತ್ತಿ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು.")}


def summary(lang: str) -> str | None:
    """What the town's list holds, for its description: the nearest places with their distance."""
    here = locations.here()
    mine = [p for p in of_town(here.slug) if not is_station(p) and here.slug in (p["a"], p["b"])]
    if len(mine) < 2:
        return None
    km = {"te": "కి.మీ.", "kn": "ಕಿ.ಮೀ."}.get(lang, "km")
    near_by = ", ".join(f"{_word(other(p, here.slug), lang)} {p['km']} {km}" for p in mine[:5])
    return {"te": f"{here.name_te} నుండి రోడ్డు దూరాలు: {near_by}.", "kn": f"{here.name_te} ಇಂದ ರಸ್ತೆ ದೂರ: {near_by}."}.get(
        lang, f"By road from {here.name_en}: {near_by}" + (f" and {len(mine) - 5} more." if len(mine) > 5 else "."))


def links(found: list[dict], lang: str, limit: int = 12) -> str:
    """A list for search engines, each distance linked to its main page."""
    from .seo import _link

    items = []
    for p in found[:limit]:
        home = locations.get(p["town"])
        with locations.using(home if home and home.status == "published" else locations.here()):
            items.append(f"<li>{_link('/distance/' + slug(p), title(p, lang), lang)}</li>")
    head = {"te": "రోడ్డు దూరాలు", "kn": "ರಸ್ತೆ ದೂರಗಳು"}.get(lang, "Road distances")
    return f"<h2>{head}</h2><ul>{''.join(items)}</ul>" if items else ""


def body(pair: dict, lang: str, visits: set[str]) -> str:
    from .seo import _link

    other = "te" if lang == "en" else "en"
    places = [_data()["places"][pair[x]] for x in "ab"]
    see = [_link(f"/visit/{p['visit']}", _word(pair[x], lang), lang) for x, p in zip("ab", places) if p.get("visit") in visits]
    return (f"<p><strong>{e(answer(pair, lang))}</strong></p><p>{e(description(pair, lang).removeprefix(answer(pair, lang)).strip())}</p>"
            + "".join(f"<p>{e(x)}</p>" for x in details(pair, lang))
            + (f'<p lang="{other}">{e(answer(pair, other))}</p>' if locations.here().second_lang == "te" else "")
            + (f"<p>{' · '.join(see)}</p>" if see else "") + links(near(pair), lang, 10))
