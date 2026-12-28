"""What people look for when they search only a town's name: a short introduction, a few facts with their sources, and
the road to nearby towns. Shown on the town's home page and its About page. PIN and STD codes come from the directory's
facts (editors keep those); the facts here are added after them, unless an editor took one away."""

from __future__ import annotations

from html import escape as e

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import distances, locations
from .models import HistoryEntry, Photo, Slide
from .town_texts import CENSUS, WIKI, fact as _fact
from .town_texts import TOWNS as MORE_TOWNS

# title/about: (title_en, title_te, description_en, description_te) of the home page and the About page
TOWNS: dict[str, dict] = {
    "pattikonda": {
        "tagline": ("The tomato market town", "టమాటా మార్కెట్ పట్టణం"),
        "intro": ("Pattikonda (పత్తికొండ) is a market town in Kurnool district, Andhra Pradesh, best known for its tomato market. "
                  "It is the headquarters of Pattikonda mandal and, since April 2022, of Pattikonda revenue division.",
                  "పత్తికొండ (Pattikonda) ఆంధ్రప్రదేశ్‌లోని కర్నూలు జిల్లాలో ఉన్న మార్కెట్ పట్టణం. టమాటా మార్కెట్‌కు ప్రసిద్ధి. "
                  "పత్తికొండ మండలానికి, 2022 ఏప్రిల్ నుండి పత్తికొండ రెవెన్యూ డివిజన్‌కు కేంద్రం."),
        "facts": [_fact("population", "Population (Census 2011)", "జనాభా (2011 జనగణన)", "29,342", None,
                        f"Census of India 2011, as given on Wikipedia ({WIKI}Pattikonda)"),
                  _fact("division", "Revenue division", "రెవెన్యూ డివిజన్", "Pattikonda", "పత్తికొండ",
                        f"Wikipedia: Pattikonda revenue division, formed 4 April 2022 ({WIKI}Pattikonda_revenue_division)")],
        "home": ("Pattikonda (పత్తికొండ): tomato prices and shops · Mana Ooru",
                 "పత్తికొండ (Pattikonda): టమాటా ధరలు, దుకాణాలు · మన ఊరు",
                 "Pattikonda, Kurnool district, PIN 518380: today's tomato price, shops, temples, doctors, buses, emergency numbers, "
                 "notices and road distances, in English and Telugu.",
                 "పత్తికొండ, కర్నూలు జిల్లా, పిన్ 518380: నేటి టమాటా ధర, దుకాణాలు, దేవాలయాలు, వైద్యులు, బస్సులు, అత్యవసర నంబర్లు, "
                 "ప్రకటనలు, రోడ్డు దూరాలు."),
        "about": ("About Pattikonda: history, PIN code, population, old photos",
                  "పత్తికొండ గురించి: చరిత్ర, పిన్ కోడ్, జనాభా, పాత ఫోటోలు",
                  "Pattikonda, Kurnool district: PIN code, STD code, population and distances, how the name came, a sourced timeline "
                  "from the Vijayanagara era to the 2022 revenue division, and old photographs.",
                  "పత్తికొండ, కర్నూలు జిల్లా: పిన్ కోడ్, STD కోడ్, జనాభా, దూరాలు, పేరు ఎలా వచ్చింది, విజయనగర కాలం నుండి 2022 రెవెన్యూ "
                  "డివిజన్ వరకు ఆధారాలతో కాలక్రమం, పాత ఫోటోలు."),
        "same_as": [WIKI + "Pattikonda"],
    },
    "guntakal": {
        "tagline": ("The railway junction town", "రైల్వే జంక్షన్ పట్టణం"),
        "intro": ("Guntakal (గుంతకల్లు) is a railway junction town in Anantapur district, Andhra Pradesh. It is the headquarters of "
                  "Guntakal mandal, Guntakal revenue division and the Guntakal railway division. The Nettikanti Anjaneya Swamy temple "
                  "at Kasapuram is close to the town.",
                  "గుంతకల్లు (Guntakal) ఆంధ్రప్రదేశ్‌లోని అనంతపురం జిల్లాలో ఉన్న రైల్వే జంక్షన్ పట్టణం. గుంతకల్లు మండలానికి, రెవెన్యూ "
                  "డివిజన్‌కు, రైల్వే డివిజన్‌కు కేంద్రం. కసాపురం నెట్టికంటి ఆంజనేయ స్వామి ఆలయం పట్టణానికి దగ్గరలో ఉంది."),
        "facts": [_fact("population", "Population (Census 2011)", "జనాభా (2011 జనగణన)", "126,270", None, CENSUS),
                  _fact("division", "Revenue division", "రెవెన్యూ డివిజన్", "Guntakal", "గుంతకల్లు",
                        "Ananthapuramu district website (ananthapuramu.ap.gov.in/subdivision-blocks)"),
                  _fact("station", "Railway station", "రైల్వే స్టేషన్", "Guntakal Junction (GTL)", "గుంతకల్లు జంక్షన్ (GTL)",
                        "OpenStreetMap node 2671230617")],
        "home": ("Guntakal (గుంతకల్లు): shops, doctors, buses · Mana Ooru",
                 "గుంతకల్లు (Guntakal): దుకాణాలు, వైద్యులు · మన ఊరు",
                 "Guntakal, the railway junction town in Anantapur district, PIN 515801: shops, doctors, temples, buses, emergency numbers, "
                 "notices and the distance to Kasapuram, in English and Telugu.",
                 "గుంతకల్లు, అనంతపురం జిల్లాలోని రైల్వే జంక్షన్ పట్టణం, పిన్ 515801: దుకాణాలు, వైద్యులు, దేవాలయాలు, బస్సులు, అత్యవసర "
                 "నంబర్లు, ప్రకటనలు, కసాపురం దూరం."),
        "about": ("About Guntakal: railway junction, PIN code, population",
                  "గుంతకల్లు గురించి: రైల్వే జంక్షన్, పిన్ కోడ్, జనాభా",
                  "Guntakal, Anantapur district: PIN code, STD code, population, railway junction and division, distances to Kasapuram "
                  "and Pattikonda, and a sourced timeline.",
                  "గుంతకల్లు, అనంతపురం జిల్లా: పిన్ కోడ్, STD కోడ్, జనాభా, రైల్వే జంక్షన్, డివిజన్, కసాపురం, పత్తికొండ దూరాలు, "
                  "ఆధారాలతో కాలక్రమం."),
        "same_as": [WIKI + "Guntakal"],
        "history": [
            dict(section="timeline", sort_order=10, confidence="recorded", period_label="1892–1893",
                 title_en="The railway line to Bengaluru opens", title_te="బెంగళూరు రైలు మార్గం ప్రారంభం",
                 body_en="The Guntakal–Bangalore railway line was opened in 1892–93, making Guntakal a meeting point of several lines.",
                 body_te="గుంతకల్లు–బెంగళూరు రైలు మార్గం 1892–93లో ప్రారంభమైంది. దీంతో గుంతకల్లు అనేక రైలు మార్గాలు కలిసే చోటుగా మారింది.",
                 sources=[{"title": "Guntakal Junction railway station — Wikipedia", "url": WIKI + "Guntakal_Junction_railway_station"}]),
            dict(section="timeline", sort_order=20, confidence="recorded", period_label="1956",
                 title_en="Guntakal railway division", title_te="గుంతకల్లు రైల్వే డివిజన్",
                 body_en="The Guntakal railway division was created in 1956, with its headquarters in the town.",
                 body_te="1956లో గుంతకల్లు కేంద్రంగా గుంతకల్లు రైల్వే డివిజన్ ఏర్పడింది.",
                 sources=[{"title": "Guntakal railway division — Wikipedia", "url": WIKI + "Guntakal_railway_division"}]),
        ],
    },
}
TOWNS |= MORE_TOWNS


def here() -> dict | None:
    return TOWNS.get(locations.here().slug)


def text(head: str) -> tuple[str, str, str, str] | None:
    """The town's own title and description of its home page ("") or its About page."""
    t = (here() or {}).get({"": "home", "about": "about"}.get(head, ""))
    if t and locations.here().second_lang == "kn":  # the second fields are for ?lang=te; Kannada pages take kannada()
        return t[0], t[0], t[2], t[2]
    return t


def kannada(head: str) -> tuple[str, str] | None:
    """(title, description) of a Kannada town's home or About page."""
    t = (here() or {}).get({"": "home", "about": "about"}.get(head, ""))
    return (t[1], t[3]) if t and locations.here().second_lang == "kn" else None


def extra(have: set[str], removed: list[str]) -> list[dict]:
    return [f for f in (here() or {}).get("facts", []) if f["key"] not in have and f["key"] not in removed]


def cover(db: Session) -> dict | None:
    """The town's picture on its About page: its first approved slide, also of a place whose own page is still a draft."""
    from . import services as svc

    sl = db.scalar(select(Slide).join(Slide.photo).where(Slide.status == "published", Photo.status == "published",
                                                         Photo.permission_recorded.is_(True)).order_by(Slide.sort_order, Slide.id))
    return {"title_en": sl.title_en, "title_te": sl.title_te, "photo": svc.photo_out(sl.photo).model_dump(mode="json")} if sl else None


def roads(limit: int = 6) -> list[dict]:
    """The nearest towns and temples with a distance page, nearest first."""
    town = locations.here().slug
    found = sorted((p for p in distances.pairs() if town in (p["a"], p["b"]) and not distances.is_station(p)), key=lambda p: p["km"])[:limit]
    out = []
    for p in found:
        other = distances.place(p["b"] if p["a"] == town else p["a"])
        out.append({"slug": distances.slug(p), "name_en": other["name"][0], "name_te": other["name"][1], "km": p["km"]})
    return out


# section page -> (English, Telugu), in the order shown: what the town's own list holds
LISTS = {"shops": ("Shops and restaurants", "దుకాణాలు, హోటళ్లు"), "doctors": ("Hospitals and pharmacies", "ఆసుపత్రులు, మందుల షాపులు"),
         "education": ("Schools and colleges", "పాఠశాలలు, కళాశాలలు"), "temples": ("Places of worship", "ప్రార్థనా స్థలాలు"),
         "services": ("Banks and services", "బ్యాంకులు, సేవలు")}


MIN_LIST = 5  # fewer says that the map data is thin, not what the town has


def lists(db: Session) -> list[dict]:
    from .area_places import SEO_AREA, section_counts

    if locations.here().slug in SEO_AREA:  # Bengaluru's lists are of one neighbourhood, not of the city
        return []
    n = section_counts(db)
    return [{"section": s, "label_en": en, "label_te": te, "count": n[s]} for s, (en, te) in LISTS.items() if n.get(s, 0) >= MIN_LIST]


def body(facts: list[dict], found: list[dict], lang: str, *, full: bool) -> str:
    """The same introduction and facts as text for search engines; the About page (full) also says where each comes from."""
    from .seo import _link

    if not (t := here()):
        return ""
    h = locations.here()
    kn = lang == "kn"

    def say(en: str, te: str | None, kannada: str | None = None) -> str:
        return e((kannada if kn else te if lang == "te" and h.second_lang == "te" else en) or en)

    def own(en: str, local: str | None) -> str:  # text kept in the town's own language
        return say(en, local, local)

    name = own(h.name_en, h.name_te)
    rows = "".join(f"<li>{own(f['label_en'], f['label_te'])}: <strong>{own(f['value'], f.get('value_te') or f['value'])}</strong>"
                   + (f" ({say('source', 'ఆధారం', 'ಆಧಾರ')}: {e(f['source'])})" if full else "") + "</li>" for f in facts)
    ways = "".join(f"<li>{_link('/distance/' + r['slug'], r['name_te'] if lang == 'te' else r['name_en'], lang)}: "
                   f"{say('about {} km', 'సుమారు {} కి.మీ.', 'ಸುಮಾರು {} ಕಿ.ಮೀ.').format(r['km'])}</li>" for r in roads())
    have = "".join(f"<li>{_link('/' + x['section'], x['label_te'] if lang == 'te' else x['label_en'], lang)}: {x['count']}</li>" for x in found)
    return (f"<p>{own(*t['intro'])}</p><h2>{say(f'{name} at a glance', f'{name} ఒక్క చూపులో', f'ಒಂದು ನೋಟದಲ್ಲಿ {name}')}</h2><ul>{rows}</ul>"
            + (f"<h2>{say(f'Road distances from {name}', f'{name} నుండి రోడ్డు దూరాలు', f'{name} ಇಂದ ರಸ್ತೆ ದೂರ')}</h2><ul>{ways}</ul>" if ways else "")
            + (f"<h2>{say(f'What {name} has', f'{name}లో ఉన్నవి')}</h2><ul>{have}</ul>" if have else ""))


def seed_history(db: Session) -> None:
    """The town's timeline entries that aren't there yet (matched by English title); call it inside locations.using."""
    entries = (here() or {}).get("history", [])
    have = set(db.scalars(select(HistoryEntry.title_en))) if entries else set()
    for x in entries:
        if x["title_en"] not in have:
            db.add(HistoryEntry(status="published", **x))
