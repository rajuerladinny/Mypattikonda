"""What a temple's or sight's page says first, to people and search engines: when it opens, how far it is, how to call.
Hours from the temple itself or a government site go in the title. Hours only travel guides give are said to be that,
and stay out of the title. The card on the page (TempleTop.tsx) follows the same rule."""

from __future__ import annotations

import html

from sqlalchemy.orm import Session

from . import city_days, distances, locations, trip_roads
from .models import Place
from .titles import ROOM, width
from .visit_checked import from_government
from .visit_te import SUMMARY

e = html.escape
EVERY_DAY = list(range(7))
DAYS = {"en": ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"),
        "te": ("సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం", "ఆదివారం"),
        "kn": ("ಸೋಮವಾರ", "ಮಂಗಳವಾರ", "ಬುಧವಾರ", "ಗುರುವಾರ", "ಶುಕ್ರವಾರ", "ಶನಿವಾರ", "ಭಾನುವಾರ")}
# The part of the day before a time, as the app says it (i18n.tsx formatTime): (until this hour, Telugu, Kannada).
PARTS = ((5, "తెల్లవారుజాము", "ಮುಂಜಾನೆ"), (12, "ఉదయం", "ಬೆಳಿಗ್ಗೆ"), (16, "మధ్యాహ్నం", "ಮಧ್ಯಾಹ್ನ"), (19, "సాయంత్రం", "ಸಂಜೆ"), (24, "రాత్రి", "ರಾತ್ರಿ"))

# What people call a place whose full name leaves no room in a title.
SHORT = {"simhachalam": ("Simhachalam temple", "సింహాచలం ఆలయం"), "visakhapatnam-zoo": ("Vizag Zoo", "వైజాగ్ జూ")}


def _t(lang: str, en: str, te: str, kn: str) -> str:
    return {"te": te, "kn": kn}.get(lang, en)


def summary_te(place: Place) -> str | None:
    """The Telugu of the summary we wrote, while an editor hasn't changed the English."""
    en, te = SUMMARY.get(place.slug, (None, None))
    return te if en and en == place.summary else None


def sure(place: Place) -> bool:
    """Whether the hours come from the people who run it or a government site."""
    tr = place.travel or {}
    return bool(tr.get("timings_official") or tr.get("timings_told") or from_government((tr.get("timings_source") or {}).get("url")))


def clock(hhmm: str, lang: str, bare: bool = False) -> str:
    h, m = map(int, hhmm.split(":"))
    at = f"{h % 12 or 12}" + (f":{m:02}" if m else "")
    if lang in ("te", "kn"):
        part = next(p for p in PARTS if h < p[0])
        return f"{part[1 if lang == 'te' else 2]} {at}"
    return at if bare else f"{at} {'am' if h < 12 else 'pm'}"


def _groups(rules: list[dict]) -> list[tuple[list[int], list[tuple[str, str]]]]:
    out: dict[tuple[int, ...], list[tuple[str, str]]] = {}
    for r in rules:
        out.setdefault(tuple(sorted(r.get("days", []))), []).append((r["opens"], r["closes"]))
    return [(list(d), spans) for d, spans in out.items()]


def _days(days: list[int], lang: str) -> str:
    if days == EVERY_DAY:
        return _t(lang, "every day", "ప్రతి రోజూ", "ಪ್ರತಿದಿನ")
    names = [DAYS.get(lang, DAYS["en"])[d] for d in days]
    if len(days) > 2 and days == list(range(days[0], days[-1] + 1)):
        return _t(lang, f"{names[0]} to {names[-1]}", f"{names[0]} నుండి {names[-1]} వరకు", f"{names[0]}ದಿಂದ {names[-1]}ದವರೆಗೆ")
    return _and(names, lang)


def _and(items: list[str], lang: str) -> str:
    if lang in ("te", "kn") or len(items) < 2:
        return ", ".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def hours_text(rules: list[dict] | None, lang: str) -> str:
    """"every day 4:30 am to 12:30 pm and 2 pm to 8:30 pm", one part for each group of days."""
    def span(a: str, b: str) -> str:
        if lang not in ("te", "kn"):
            return f"{clock(a, lang)} to {clock(b, lang)}"
        start, end = clock(a, lang), clock(b, lang)
        same = start.split()[0] == end.split()[0]
        return f"{start} – {end.split()[1] if same else end}"

    return "; ".join(f"{_days(days, lang)} " + _and([span(a, b) for a, b in spans], lang)
                     for days, spans in _groups(rules or []))


def _short_hours(rules: list[dict]) -> str | None:
    """"6 am–2 pm, 4–8:30 pm" for a title, when the open days all have the same hours."""
    groups = _groups(rules)
    if len(groups) != 1:
        return None
    days, spans = groups[0]
    half = lambda x: int(x[:2]) < 12  # noqa: E731
    text = ", ".join(f"{clock(a, 'en', bare=half(a) == half(b))}–{clock(b, 'en')}" for a, b in spans)
    closed = [d for d in EVERY_DAY if d not in days]
    return text if not closed else f"{text}, closed {DAYS['en'][closed[0]]}" if len(closed) == 1 else None


def road_km(place: Place) -> int | float | None:
    """By road from the town being looked at, where it has been measured."""
    town = locations.here().slug
    for p in distances.touching([place.slug], town):
        if town in (p["a"], p["b"]) and not distances.is_station(p) and p.get("km"):
            return p["km"]
    if km := city_days.road_km(place.slug) or trip_roads.leg(town, place.slug):
        return km
    return (place.travel or {}).get("road_km") if town == locations.DEFAULT_SLUG else None


def _name(place: Place, lang: str) -> str:
    own = locations.here().second_lang or "te"
    return (place.name_te if lang == own and lang != "en" else None) or place.name_en


def title(place: Place, lang: str) -> str | None:
    """None keeps the plain title: a page with no hours promises none."""
    if not place.opening_hours:
        return None
    name, temple, known = _name(place, lang), place.category.slug == "temples", sure(place)
    far = road_km(place)
    if lang in ("te", "kn"):
        if lang == "te" and place.slug in SHORT:
            name = SHORT[place.slug][1]
        when = _t(lang, "", "దర్శన సమయాలు", "ದರ್ಶನ ಸಮಯ") if temple and known else _t(lang, "", "సమయాలు", "ಸಮಯ")
        return f"{name}: {when}, " + (_t(lang, "", "దూరం", "ದೂರ") if far else _t(lang, "", "దారి", "ದಾರಿ"))
    plain = SHORT[place.slug][0] if place.slug in SHORT else name.split(" (")[0]
    if temple and "temple" not in plain.lower():
        plain += " temple"
    if known and (at := _short_hours(place.opening_hours)) and width(full := f"{plain} timings: {at}") <= ROOM:
        return full
    return f"{plain}: timings and " + ("phone" if place.phone and not known else "distance" if far and width(f"{plain}: timings and distance") <= ROOM else "route")


def _source(place: Place, lang: str) -> str:
    tr = place.travel or {}
    if tr.get("timings_told"):
        return _t(lang, ", told to us by the people who run it", " (నిర్వాహకులు చెప్పినవి)", " (ನಡೆಸುವವರು ತಿಳಿಸಿದ್ದು)")
    if tr.get("timings_official"):
        if place.category.slug != "temples":
            return _t(lang, ", from its own website", " (అధికారిక వెబ్‌సైట్ నుండి)", " (ಅಧಿಕೃತ ಜಾಲತಾಣದಿಂದ)")
        return _t(lang, ", from the temple's own website", " (ఆలయ అధికారిక వెబ్‌సైట్ నుండి)", " (ದೇವಸ್ಥಾನದ ಅಧಿಕೃತ ಜಾಲತಾಣದಿಂದ)")
    return _t(lang, ", from a government website", " (ప్రభుత్వ వెబ్‌సైట్ నుండి)", " (ಸರ್ಕಾರಿ ಜಾಲತಾಣದಿಂದ)")


def distance_line(place: Place, lang: str, most: int = 3) -> str:
    """How far it is from the town being looked at, then from the nearest others: "gooty to kasapuram distance" is asked
    of every town's page."""
    from .visit_near import towns

    h = locations.here()
    rows = towns(place)[:most]
    if not rows:
        return ""
    far = [((r["name_te"] if lang in ("te", "kn") else None) or r["name_en"], f"{r['km']:g}") for r in rows]
    if lang == "te":
        return ", ".join(f"{n} నుండి " + ("రోడ్డు మార్గంలో సుమారు " if i == 0 else "") + f"{km} కి.మీ." for i, (n, km) in enumerate(far))
    if lang == "kn":
        first = f"{far[0][0]}ನಿಂದ ರಸ್ತೆಯಲ್ಲಿ ಸುಮಾರು {far[0][1]} ಕಿ.ಮೀ." if rows[0]["slug"] == h.slug else f"ರಸ್ತೆಯಲ್ಲಿ {far[0][0]}: {far[0][1]} ಕಿ.ಮೀ."
        return ", ".join([first, *(f"{n}: {km} ಕಿ.ಮೀ." for n, km in far[1:])])
    return "About " + _and([f"{km} km " + ("by road " if i == 0 else "") + f"from {n}" for i, (n, km) in enumerate(far)], lang) + "."


def hours_line(place: Place, lang: str) -> str:
    """The hours as a sentence, with who says so."""
    if not place.opening_hours:
        return ""
    at = hours_text(place.opening_hours, lang)
    if sure(place):
        temple = place.category.slug == "temples"
        return _t(lang, f"{'Darshan' if temple else 'Open'} {at}{_source(place, lang)}.",
                  f"{'దర్శనం' if temple else 'తెరిచి ఉండేది'}: {at}{_source(place, lang)}.",
                  f"{'ದರ್ಶನ' if temple else 'ತೆರೆದಿರುವ ಸಮಯ'}: {at}{_source(place, lang)}.")
    call, temple = place.phone, place.category.slug == "temples"
    return _t(lang, f"Listed as open {at}; not confirmed by {'the temple' if temple else 'the place itself'}, so " + (f"call {call} before you go." if call else "check before you go."),
              f"{at} తెరిచి ఉంటుందని జాబితాల్లో ఉంది; {'ఆలయం' if temple else 'నిర్వాహకులు'} నిర్ధారించలేదు. " + (f"వెళ్లే ముందు {call}కి ఫోన్ చేయండి." if call else "వెళ్లే ముందు కనుక్కోండి."),
              f"{at} ತೆರೆದಿರುತ್ತದೆ ಎಂದು ಪಟ್ಟಿಗಳಲ್ಲಿದೆ; {'ದೇವಸ್ಥಾನ' if temple else 'ನಿರ್ವಾಹಕರು'} ಖಚಿತಪಡಿಸಿಲ್ಲ. " + (f"ಹೋಗುವ ಮೊದಲು {call}ಗೆ ಕರೆ ಮಾಡಿ." if call else "ಹೋಗುವ ಮೊದಲು ವಿಚಾರಿಸಿ."))


def description(place: Place, lang: str) -> str:
    about = (summary_te(place) if lang == "te" else None) or place.summary
    festival = _t(lang, "Festival days can differ.", "పండుగ రోజుల్లో మారవచ్చు.", "ಹಬ್ಬದ ದಿನಗಳಲ್ಲಿ ಬದಲಾಗಬಹುದು.") if place.opening_hours and place.category.slug == "temples" and sure(place) else ""
    parts = [hours_line(place, lang), distance_line(place, lang), festival, about] if place.opening_hours else [about, distance_line(place, lang)]
    return " ".join(p for p in parts if p)


def more(db: Session, place: Place, lang: str) -> str:
    """The way from every town, the closest places and the trips that stop here, with links: what the page shows."""
    from . import visit_near
    from .seo import _link

    out, km = "", _t(lang, "km", "కి.మీ.", "ಕಿ.ಮೀ.")
    own = lang == locations.here().second_lang
    if len(rows := visit_near.towns(place)) > 1:
        out += f"<h2>{_t(lang, 'How far from your town', 'మీ ఊరి నుండి ఎంత దూరం', 'ನಿಮ್ಮ ಊರಿನಿಂದ ಎಷ್ಟು ದೂರ')}</h2><ul>" + "".join(
            f"<li>{e((r['name_te'] if own else None) or r['name_en'])}: {_t(lang, f'{r["km"]:g} km by road', f'రోడ్డు మార్గంలో {r["km"]:g} {km}', f'ರಸ್ತೆಯಲ್ಲಿ {r["km"]:g} {km}')}</li>"
            for r in rows) + "</ul>"
    if near := visit_near.closest(db, place):
        out += f"<h2>{_t(lang, 'Where to go next', 'తర్వాత ఎక్కడికి వెళ్లవచ్చు', 'ಮುಂದೆ ಎಲ್ಲಿಗೆ ಹೋಗಬಹುದು')}</h2><ul>" + "".join(
            f"<li>{_link('/visit/' + p.slug, _name(p, lang), lang)}: "
            + (_t(lang, f"{road:g} km by road", f"రోడ్డు మార్గంలో {road:g} {km}", f"ರಸ್ತೆಯಲ್ಲಿ {road:g} {km}") if road else
               _t(lang, f"{max(1, round(far))} km in a straight line", f"నేరుగా {max(1, round(far))} {km}", f"ನೇರವಾಗಿ {max(1, round(far))} {km}"))
            + "</li>" for far, road, p in near) + "</ul>"
    if trips := visit_near.trips(db, place):
        out += f"<h2>{_t(lang, 'Trips that stop here', 'ఈ స్థలం ఉన్న యాత్రలు', 'ಇಲ್ಲಿ ನಿಲ್ಲುವ ಪ್ರವಾಸಗಳು')}</h2><ul>" + "".join(
            f"<li>{_link('/visit/trips/' + t['slug'], (t['title_te'] if own else None) or t['title_en'], lang)}"
            + (f" ({_t(lang, f'{t["km"]} km by road in all', f'రోడ్డు మార్గంలో మొత్తం {t["km"]} {km}', f'ರಸ್ತೆಯಲ್ಲಿ ಒಟ್ಟು {t["km"]} {km}')})" if t["km"] else "")
            + "</li>" for t in trips) + "</ul>"
    return out
