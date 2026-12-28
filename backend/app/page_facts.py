"""What the server writes into a page before the app loads, from information the site already has. A search engine reads
this first, and some read nothing else. Without it, "Rahu kalam today" had one sentence and no times.

Also which pages are left out of the sitemap: those with nothing in them yet, and those that are only a form or a tool."""

from __future__ import annotations

import html
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .models import BankBranch, BloodDonor, Classified, Holiday, Memory, Notice, Poll, Property, ServiceWorker, Train, WeeklyDigest

e = html.escape
DAYS = (("Monday", "సోమవారం", "ಸೋಮವಾರ"), ("Tuesday", "మంగళవారం", "ಮಂಗಳವಾರ"), ("Wednesday", "బుధవారం", "ಬುಧವಾರ"),
        ("Thursday", "గురువారం", "ಗುರುವಾರ"), ("Friday", "శుక్రవారం", "ಶುಕ್ರವಾರ"), ("Saturday", "శనివారం", "ಶನಿವಾರ"),
        ("Sunday", "ఆదివారం", "ಭಾನುವಾರ"))


def _t(lang: str, en: str, te: str, kn: str) -> str:
    return {"te": te, "kn": kn}.get(lang, en)


def _own(lang: str, en: str | None, local: str | None) -> str:
    """The text in the reader's language where we have it. (The ``_te`` fields hold the town's own language.)"""
    return (local or en or "") if lang != "en" else (en or "")


def _ul(items: list[str]) -> str:
    return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>" if items else ""


def _section(title: str, body: str) -> str:
    return f"<h2>{e(title)}</h2>{body}" if body else ""


def _day(d: date, lang: str) -> str:
    return f"{DAYS[d.weekday()][{'te': 1, 'kn': 2}.get(lang, 0)]} {d:%d-%m-%Y}"


# ---------- section pages ----------

def _timings(db: Session, lang: str) -> str:
    from . import suntimes

    here = locations.here()
    heads = [_t(lang, *x) for x in (("Day", "రోజు", "ದಿನ"), ("Rahu kalam", "రాహుకాలం", "ರಾಹುಕಾಲ"), ("Yamagandam", "యమగండం", "ಯಮಗಂಡ"),
                                   ("Gulika kalam", "గుళిక కాలం", "ಗುಳಿಕ ಕಾಲ"), ("Sunrise", "సూర్యోదయం", "ಸೂರ್ಯೋದಯ"), ("Sunset", "సూర్యాస్తమయం", "ಸೂರ್ಯಾಸ್ತ"))]
    rows = []
    for d in suntimes.week(svc.local_today(), here.latitude, here.longitude, 7):
        cells = [_day(date.fromisoformat(str(d["date"])), lang), *(f"{d[k]['start']}–{d[k]['end']}" for k in ("rahu", "yamagandam", "gulika")), d["sunrise"], d["sunset"]]
        rows.append("<tr>" + "".join(f"<td>{e(c)}</td>" for c in cells) + "</tr>")
    how = _t(lang, f"Sunrise and sunset are calculated for the centre of {here.name_en}. The time between them is divided into eight equal parts, "
                   "and each weekday has a fixed part for Rahu kalam, Yamagandam and Gulika. Your local panchangam may differ by a few minutes.",
             f"సూర్యోదయం, సూర్యాస్తమయం {here.name_te} మధ్య భాగానికి లెక్కించాం. వాటి మధ్య సమయాన్ని ఎనిమిది సమాన భాగాలుగా చేసి, ప్రతి వారానికి "
             "రాహుకాలం, యమగండం, గుళికకు నిర్దిష్ట భాగం తీసుకుంటాం. మీ పంచాంగంతో కొన్ని నిమిషాలు తేడా ఉండవచ్చు.",
             f"ಸೂರ್ಯೋದಯ, ಸೂರ್ಯಾಸ್ತವನ್ನು {here.name_te} ಕೇಂದ್ರಕ್ಕೆ ಲೆಕ್ಕ ಹಾಕಲಾಗಿದೆ. ನಿಮ್ಮ ಪಂಚಾಂಗದೊಂದಿಗೆ ಕೆಲವು ನಿಮಿಷ ವ್ಯತ್ಯಾಸ ಇರಬಹುದು.")
    return _section(_t(lang, "This week", "ఈ వారం", "ಈ ವಾರ"),
                    "<table><tr>" + "".join(f"<th>{e(h)}</th>" for h in heads) + "</tr>" + "".join(rows) + f"</table><p>{e(how)}</p>")


def _forecast(db: Session) -> tuple[dict | None, dict | None]:
    """The kept forecast without days that are over, and its sentence. Every page already asks for it (page_data.py)."""
    from . import weather

    today = svc.local_today().isoformat()
    data = weather.get_forecast(db)
    if data is None:
        return None, None
    return {**data, "days": [d for d in data["days"] if d["date"] >= today]}, weather.week_line(data, today)


def _weather(db: Session, lang: str) -> str:
    data, line = _forecast(db)
    if data is None:
        return ""
    here, today = locations.here(), svc.local_today()
    # Late in the day the forecast no longer holds today's high, so the table starts tomorrow.
    late = datetime.fromisoformat(data["fetched_at"]).astimezone(svc.local_now().tzinfo).hour >= 15
    rows = [d for d in data["days"] if not (late and d["date"] == today.isoformat())]
    heads = [_t(lang, *x) for x in (("Day", "రోజు", "ದಿನ"), ("High", "గరిష్ఠం", "ಗರಿಷ್ಠ"), ("Low", "కనిష్ఠం", "ಕನಿಷ್ಠ"), ("Rain", "వర్షం", "ಮಳೆ"))]
    mm = _t(lang, "mm", "మి.మీ", "ಮಿ.ಮೀ")
    table = "<table><tr>" + "".join(f"<th>{e(h)}</th>" for h in heads) + "</tr>" + "".join(
        "<tr>" + "".join(f"<td>{e(c)}</td>" for c in (_day(date.fromisoformat(d["date"]), lang), f"{d['max_c']}°C", f"{d['min_c']}°C", f"{d['rain_mm']:g} {mm}")) + "</tr>"
        for d in rows) + "</table>"
    return _section(_t(lang, f"{here.name_en}: the days ahead", f"{here.name_te}: రాబోయే రోజులు", f"{here.name_te}: ಮುಂದಿನ ದಿನಗಳು"),
                    (f"<p>{e(line['kn' if lang == 'kn' else 'te' if lang == 'te' else 'en'])}</p>" if line else "") + table + f"<p>{e(data['attribution'])}</p>")


def _emergency(db: Session, lang: str) -> str:
    """The town's own police stations and hospitals. The phone numbers themselves come from seo.py."""
    from .models import Category, Place
    from .seo import _link

    here, out = locations.here(), ""
    for slug, *title in (("police", f"Police stations in {here.name_en}", f"{here.name_te} పోలీస్ స్టేషన్లు", f"{here.name_te} ಪೊಲೀಸ್ ಠಾಣೆಗಳು"),
                         ("hospitals", f"Hospitals in {here.name_en}", f"{here.name_te} ఆసుపత్రులు", f"{here.name_te} ಆಸ್ಪತ್ರೆಗಳು")):
        rows = db.scalars(svc.public_places_query().where(Category.slug == slug).order_by(Place.name_en).limit(30)).all()
        out += _section(_t(lang, *title), _ul([_link(f"/places/{p.slug}", _own(lang, p.name_en, p.name_te), lang)
                                              + (f": {e(p.address)}" if p.address else "") for p in rows]))
    return out


def description(head: str, db: Session, lang: str) -> str | None:
    """Today's own answer as the page's description, with its date: a search engine may show it a day later."""
    here, today = locations.here(), svc.local_today()
    town = _own(lang, here.name_en, here.name_te)
    if head == "weather" and (line := _forecast(db)[1]):
        return f"{_day(today, lang)}: {line[lang if lang in line else 'en']}"
    if head == "timings":
        from . import suntimes
        d = suntimes.week(today, here.latitude, here.longitude, 1)[0]
        r, y, g = ((f"{d[k]['start']}–{d[k]['end']}") for k in ("rahu", "yamagandam", "gulika"))
        return _t(lang, f"{town}, {_day(today, lang)}: Rahu kalam {r}, Yamagandam {y}, Gulika {g}. Sunrise {d['sunrise']}, sunset {d['sunset']}. Times for the week.",
                  f"{town}, {_day(today, lang)}: రాహుకాలం {r}, యమగండం {y}, గుళిక {g}. సూర్యోదయం {d['sunrise']}, సూర్యాస్తమయం {d['sunset']}.",
                  f"{town}, {_day(today, lang)}: ರಾಹುಕಾಲ {r}, ಯಮಗಂಡ {y}, ಗುಳಿಕ {g}. ಸೂರ್ಯೋದಯ {d['sunrise']}, ಸೂರ್ಯಾಸ್ತ {d['sunset']}.")
    return None


def _trains(db: Session, lang: str) -> str:
    from .routers.trains import _at, station

    rows = sorted(db.scalars(select(Train).where(Train.status == "published")), key=lambda t: (_at(t), t.number))
    st = station(db)
    items = []
    for t in rows:
        days = ", ".join(DAYS[d][{"te": 1, "kn": 2}.get(lang, 0)] for d in t.days) or _t(lang, "Daily", "ప్రతిరోజూ", "ಪ್ರತಿದಿನ")
        items.append(e(f"{_at(t):%H:%M} · {t.number} {_own(lang, t.name, t.name_te)} · {t.origin} → {t.destination} · {days}"))
    return _section(_own(lang, st["name"], st.get("name_te")) if st else _t(lang, "Trains", "రైళ్లు", "ರೈಲುಗಳು"), _ul(items))


def _deadlines(db: Session, lang: str) -> str:
    from .routers.deadlines import local_text, upcoming

    return _ul([f"<strong>{e(_own(lang, d.title_en, local_text(d)[0]))}</strong>: {e(_t(lang, 'last date', 'చివరి తేదీ', 'ಕೊನೆಯ ದಿನ'))} {d.last_day:%d-%m-%Y}. "
                f"{e(_own(lang, d.body_en, local_text(d)[1]))}" for d in upcoming(db, svc.local_today())])


def _directory(db: Session, lang: str) -> str:
    from .routers.directory import DIRECTORY, facts
    from .models import Category, Place
    from .seo import _link

    known = "<dl>" + "".join(f"<dt>{e(_own(lang, f['label_en'], f.get('label_te')))}</dt><dd>{e(_own(lang, f['value'], f.get('value_te')))}</dd>" for f in facts(db)) + "</dl>"
    groups: dict[str, list[Place]] = {}
    for p in db.scalars(svc.public_places_query().where(Category.slug.in_(DIRECTORY)).order_by(Place.name_en)):
        if not p.is_fictional:
            groups.setdefault(p.category.slug, []).append(p)
    lists = ""
    for slug in DIRECTORY:
        if places := groups.get(slug):
            c = places[0].category
            lists += _section(_own(lang, c.name_en, c.name_te), _ul([_link(svc.place_path(p), _own(lang, p.name_en, p.name_te), lang) for p in places[:40]]))
    return known + lists


def _issues(db: Session, lang: str) -> str:
    """Only where to complain: the reports are residents' own words, and are taken down later."""
    from .routers.civic import offices

    return _section(_t(lang, "Official complaint offices", "అధికారిక ఫిర్యాదు కార్యాలయాలు", "ಅಧಿಕೃತ ದೂರು ಕಚೇರಿಗಳು"),
                    _ul([f'<a href="{e(o["url"])}" rel="noopener">{e(_t(lang, o["name_en"], o.get("name_te") or o["name_en"], o.get("name_kn") or o["name_en"]))}</a>'
                         for o in offices() if o.get("url")]))


def _this_week(db: Session, lang: str) -> str:
    d = _digest(db)
    return "".join(f"<p>{e(p.strip())}</p>" for p in _own(lang, d.text_en, d.text_te).splitlines() if p.strip()) if d else ""


def _digest(db: Session) -> WeeklyDigest | None:
    return db.scalar(select(WeeklyDigest).where(WeeklyDigest.status == "published").order_by(WeeklyDigest.week_start.desc()).limit(1))


SECTIONS = {"weather": _weather, "emergency": _emergency, "timings": _timings, "trains": _trains, "deadlines": _deadlines, "directory": _directory, "issues": _issues, "this-week": _this_week}


def section(head: str, db: Session, lang: str) -> str:
    return SECTIONS[head](db, lang) if head in SECTIONS else ""


# ---------- one trip, guide, bank branch, nearby town ----------

def trip(tp, out, lang: str) -> str:
    """The stops of a trip, each with what it is and how far from the one before."""
    from .seo import _link

    town = _own(lang, locations.here().name_en, locations.here().name_te)
    items = []
    for i, leg in enumerate(out.stops):
        p = leg.place
        bits = [_link(f"/visit/{p.slug}", _own(lang, p.name_en, p.name_te), lang), e(_own(lang, p.category.name_en, p.category.name_te))]
        if lang == "en" and p.summary:  # summaries are written in English only
            bits.append(e(p.summary))
        if leg.road_km or leg.km_from_previous:
            prev = town if i == 0 else _own(lang, out.stops[i - 1].place.name_en, out.stops[i - 1].place.name_te)
            km = f"{leg.road_km or leg.km_from_previous:g}"
            bits.append(e(_t(lang, f"{km} km from {prev} by road", f"{prev} నుండి రోడ్డు మార్గంలో {km} కి.మీ.", f"{prev} ಇಂದ ರಸ್ತೆಯಲ್ಲಿ {km} ಕಿ.ಮೀ.") if leg.road_km else _t(lang, f"{km} km from {prev} in a straight line", f"{prev} నుండి నేరుగా {km} కి.మీ.", f"{prev} ಇಂದ ನೇರವಾಗಿ {km} ಕಿ.ಮೀ.")))
        items.append(" · ".join(bits))
    body = "<ol>" + "".join(f"<li>{i}</li>" for i in items) + "</ol>"
    if out.total_km and not out.road_total_km:
        body += "<p>" + e(_t(lang, f"About {out.total_km:g} km in all, there and back, measured in straight lines; the road is longer.",
                             f"వెళ్లి రావడానికి మొత్తం సుమారు {out.total_km:g} కి.మీ. (నేరుగా కొలిచినది; రోడ్డు దూరం ఎక్కువ ఉంటుంది).",
                             f"ಹೋಗಿ ಬರಲು ಒಟ್ಟು ಸುಮಾರು {out.total_km:g} ಕಿ.ಮೀ. (ನೇರ ದೂರ; ರಸ್ತೆ ದೂರ ಹೆಚ್ಚು).")) + "</p>"
    if note := (tp.notes_en if lang == "en" else tp.notes_te):
        body += f"<p>{e(note)}</p>"
    return body


def trip_elsewhere(towns: list[dict], lang: str) -> str:
    """Links to the same trip from the other towns."""
    rows = []
    for t in towns:
        te = lang == "te" and t["name_te"]
        name = t["name_te"] if te else t["name_en"]
        km = "" if not t["km"] else f": {t['km']:g} " + ("కి.మీ." if lang == "te" else "ಕಿ.ಮೀ." if lang == "kn" else "km")
        rows.append(f'<li><a href="{e(t["path"])}{"?lang=te" if te else ""}">{e(name)}</a>{e(km)}</li>')
    if not rows:
        return ""
    return f"<h2>{e(_t(lang, 'Starting from another town?', 'వేరే ఊరి నుండి బయలుదేరుతున్నారా?', 'ಬೇರೆ ಊರಿನಿಂದ ಹೊರಡುತ್ತೀರಾ?'))}</h2><ul>{''.join(rows)}</ul>"


def guide(g, lang: str) -> str:
    from .guides_content import HOWTO_CHECK

    howto = g.slug in HOWTO_CHECK
    te = lang == "te"
    lines = lambda rows: [e(_own(lang, r["en"], r.get("te"))) for r in rows]  # noqa: E731
    steps = "<ol>" + "".join(f"<li>{x}</li>" for x in lines(g.steps)) + "</ol>" if g.steps else ""
    title = (("Where to look", "ఎక్కడ చూడాలి"), ("Keep ready", "సిద్ధంగా ఉంచుకోండి")) if howto else (("Where to apply", "ఎక్కడ దరఖాస్తు చేయాలి"), ("Take with you", "తీసుకెళ్లవలసినవి"))
    tips = _own(lang, g.tips_en, g.tips_te)
    return (_section(title[0][te], f"<p>{e(_own(lang, g.where_en, g.where_te))}</p>") + _section(title[1][te], _ul(lines(g.documents)))
            + _section("దశలు" if te else "Steps", steps) + (f"<p>{e(tips)}</p>" if tips else "")
            + (f'<p><a href="{e(g.online_url)}" rel="noopener">{e(g.online_label or g.online_url)}</a></p>' if g.online_url else ""))


def bank(b: BankBranch, db: Session, lang: str) -> str:
    """The ways to send money there, and the other branches a person may have meant."""
    from .seo import _link

    ways = [name for name, on in (("NEFT", b.neft), ("RTGS", b.rtgs), ("IMPS", b.imps), ("UPI", b.upi)) if on]
    body = "<p>" + e(_t(lang, "Money can be sent to this branch by ", "ఈ శాఖకు డబ్బు పంపే మార్గాలు: ", "ಈ ಶಾಖೆಗೆ ಹಣ ಕಳುಹಿಸುವ ವಿಧಾನಗಳು: ") + ", ".join(ways)) + ".</p>" if ways else ""
    if b.source and b.checked_on:
        body += "<p>" + e(_t(lang, f"From the RBI's list of branch codes, checked on {b.checked_on:%d-%m-%Y}.", f"ఆర్‌బీఐ శాఖల కోడ్‌ల జాబితా నుండి, {b.checked_on:%d-%m-%Y} న సరిచూశాం.",
                             f"ಆರ್‌ಬಿಐ ಶಾಖೆಗಳ ಕೋಡ್ ಪಟ್ಟಿಯಿಂದ, {b.checked_on:%d-%m-%Y} ರಂದು ಪರಿಶೀಲಿಸಲಾಗಿದೆ.")) + "</p>" if "RBI" in b.source else ""
    q = select(BankBranch).where(BankBranch.status == "published", BankBranch.id != b.id).order_by(BankBranch.sort_order, BankBranch.id)
    row = lambda o: f"{_link('/banks/' + o.ifsc, f'{o.bank}, {o.branch}', lang)}: IFSC {e(o.ifsc)}"  # noqa: E731
    same = list(db.scalars(q.where(BankBranch.bank == b.bank).limit(10)))
    near = list(db.scalars(q.where(BankBranch.area == b.area, BankBranch.bank != b.bank).limit(8)))
    return (body + _section(_t(lang, f"Other branches of {b.bank}", f"{b.bank_te or b.bank} ఇతర శాఖలు", f"{b.bank_te or b.bank} ಇತರ ಶಾಖೆಗಳು"), _ul([row(o) for o in same]))
            + _section(_t(lang, f"Other banks in {b.area}", "దగ్గరలోని ఇతర బ్యాంకులు", "ಹತ್ತಿರದ ಇತರ ಬ್ಯಾಂಕುಗಳು"), _ul([row(o) for o in near])))


# ---------- what stays out of the sitemap ----------

# A form or a tool: useful to someone already here, but nothing to read, and the same in every town.
TOOLS = frozenset({"map", "share-photos", "list-your-shop", "advertise"})
# The same text in every town, so only the first town's is listed.
FIRST_TOWN = frozenset({"contact", "journey", "trips"})


def filled(db: Session) -> dict[str, bool]:
    """Whether each of these pages has something to show in the current town. The menus and the sitemap both ask here."""
    from .routers.area_updates import _clinics, _events, _notices, _posts
    from .routers.civic import CivicIssue, _listed
    from .routers.deadlines import upcoming

    now, today = svc.local_now(), svc.local_today()
    any_ = lambda q: db.scalar(q.limit(1)) is not None  # noqa: E731
    return {
        "trains": any_(select(Train.id).where(Train.status == "published")),
        "deadlines": bool(upcoming(db, today, limit=1)),
        "holidays": any_(select(Holiday.id).where(Holiday.status == "published", Holiday.day >= date(today.year, 1, 1))),
        "polls": any_(select(Poll.id).where(Poll.status == "published", Poll.closes_on >= today)),
        "issues": any_(select(CivicIssue.id).where(_listed(now))),
        "notices": any_(select(Notice.id).where(Notice.status == "published", (Notice.ends_at.is_(None)) | (Notice.ends_at > now),
                                                Notice.starts_at <= now + timedelta(days=14))),
        "updates": any(f(db, now) for f in (_notices, _events, _posts, _clinics)),
        "this-week": _digest(db) is not None,
        "board": any_(select(Classified.id).where(Classified.status == "published", Classified.resolved_at.is_(None), Classified.expires_on >= today)),
        "rentals": any_(select(Property.id).where(Property.status == "published", Property.deal == "rent", Property.expires_on >= today,
                                                  Property.resolved_at.is_(None))),
        "home-services": any_(select(ServiceWorker.id).where(ServiceWorker.status == "published")),
    }


# Listed in the sitemap even while empty, as before.
IN_SITEMAP_ANYWAY = frozenset({"holidays", "notices"})


def unlisted(db: Session) -> frozenset[str]:
    """Pages of the current town left out of the sitemap for now. They still open, and are listed once they have something."""
    any_ = lambda q: db.scalar(q.limit(1)) is not None  # noqa: E731
    first = locations.here().slug == locations.DEFAULT_SLUG
    full = {
        **{p: has for p, has in filled(db).items() if p not in IN_SITEMAP_ANYWAY},
        "blood": any_(select(BloodDonor.id).where(BloodDonor.available.is_(True))),
        "90s": first or any_(select(Memory.id).where(Memory.status == "published")),
    }
    return TOOLS | (frozenset() if first else FIRST_TOWN) | {p for p, has in full.items() if not has}
