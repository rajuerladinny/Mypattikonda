"""Road distances between places people search for ("Gooty to Kasapuram distance"): data/distances.json, measured on
OpenStreetMap roads by scripts/road_distances.py and written only where two route planners agree. Each pair has one
main page, in the town that has it in the file; it opens in every town."""

from __future__ import annotations

import json
from datetime import date
from functools import cache
from html import escape as e
from pathlib import Path

from . import locations

SPEED = 40  # km an hour, for the plain sum "how long would it take"


@cache
def _data() -> dict:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "distances.json").read_text(encoding="utf-8"))


def place(key: str) -> dict:
    return _data()["places"][key]


def slug(pair: dict) -> str:
    return f"{pair['a']}-to-{pair['b']}"


def pairs() -> list[dict]:
    return _data()["pairs"]


def get(name: str) -> dict | None:
    return next((p for p in pairs() if slug(p) == name), None)


def turned(name: str) -> str | None:
    """The page's own address when somebody asks for it the other way round (kasapuram-to-gooty)."""
    return next((slug(p) for p in pairs() if f"{p['b']}-to-{p['a']}" == name), None)


def of_town(town: str) -> list[dict]:
    """The distances a town's list shows: from or to the town first, then the others kept there."""
    mine = [p for p in pairs() if town in (p["a"], p["b"])]
    return mine + [p for p in pairs() if p["town"] == town and p not in mine]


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
    a, b, km = _word(pair["a"], lang), _word(pair["b"], lang), pair["km"]
    return {"te": f"{a} నుండి {b} దూరం: సుమారు {km} కి.మీ.", "kn": f"{a} – {b} ದೂರ: ಸುಮಾರು {km} ಕಿ.ಮೀ."}.get(
        lang, f"{a} to {b} distance: about {km} km by road")


def answer(pair: dict, lang: str) -> str:
    a, b = _word(pair["a"], lang, "from"), _word(pair["b"], lang, "from")
    n, m, km = _word(pair["a"], lang), _word(pair["b"], lang), pair["km"]
    return {"te": f"{n} నుండి {m} రోడ్డు మార్గంలో సుమారు {km} కి.మీ. ({a} నుండి {b} వరకు).",
            "kn": f"{n} ಮತ್ತು {m} ನಡುವೆ ರಸ್ತೆ ದೂರ ಸುಮಾರು {km} ಕಿ.ಮೀ. ({a} – {b})."}.get(
        lang, f"{n} to {m} is about {km} km by road, from {a} to {b}.")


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
    both, t = 2 * pair["km"], _time(pair, lang)
    return answer(pair, lang) + {
        "te": f" వెళ్లి రావడానికి సుమారు {both} కి.మీ. గంటకు {SPEED} కి.మీ. వేగంతో {t}.",
        "kn": f" ಹೋಗಿ ಬರಲು ಸುಮಾರು {both} ಕಿ.ಮೀ. ಗಂಟೆಗೆ {SPEED} ಕಿ.ಮೀ. ವೇಗದಲ್ಲಿ {t}.",
    }.get(lang, f" There and back: about {both} km. At {SPEED} km an hour: {t}.")


def details(pair: dict, lang: str) -> list[str]:
    """What the page says besides the answer: another road, the road it was measured on, and how."""
    out = []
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


THROUGH = {"dornala": ("Measured on the road through Dornala.", "దోర్నాల మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ದೋರ್ನಾಳ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."),
           "gooty": ("Measured on the road through Gooty.", "గుత్తి మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ಗುತ್ತಿ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು.")}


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
    near = [p for p in pairs() if p is not pair and {p["a"], p["b"]} & {pair["a"], pair["b"]}]
    return (f"<p><strong>{e(answer(pair, lang))}</strong></p><p>{e(description(pair, lang).removeprefix(answer(pair, lang)).strip())}</p>"
            + "".join(f"<p>{e(x)}</p>" for x in details(pair, lang))
            + (f'<p lang="{other}">{e(answer(pair, other))}</p>' if locations.here().second_lang == "te" else "")
            + (f"<p>{' · '.join(see)}</p>" if see else "") + links(near, lang, 8))
