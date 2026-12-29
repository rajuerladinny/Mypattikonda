"""The news pages' own text: today's headlines, each leading to its publisher, with the ones that name this town first.
The app asks for the headlines after it has started, so the page a search engine first receives used to hold seven words,
the same in every town. Only the headline, publisher and time are written: never the story."""

from __future__ import annotations

import re
from datetime import timedelta
from html import escape as e

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from .models import NewsFeed, NewsItem

SHOWN = 20
TOWN_SHOWN = 5
TOWN_DAYS = 3
NAMES = {
    "cricket": ("Cricket news", "క్రికెట్ వార్తలు"), "cinema": ("Telugu cinema news", "తెలుగు సినిమా వార్తలు"),
    "trending": ("Trending news", "ట్రెండింగ్ వార్తలు"), "tech": ("AI and tech news", "ఏఐ, టెక్ వార్తలు"),
    "jobs": ("Job notifications", "ఉద్యోగ నోటిఫికేషన్లు"), "agri": ("Farming news", "వ్యవసాయ వార్తలు"),
    "health": ("Health alerts", "ఆరోగ్య హెచ్చరికలు"),
}
# A district named after a person: headlines with it are mostly about the person (or an actor).
PEOPLE = {"NTR", "ఎన్టీఆర్"}
ENDS = r"(?![A-Za-z]| వంకాయ)"  # whole English words; and "గుత్తి వంకాయ" is a brinjal curry, not the town of Gooty


def name(section: str, lang: str) -> str:
    if section == "cinema" and locations.here().second_lang == "kn":
        return "Kannada cinema news"  # what Karnataka's feed carries
    if section == "cinema" and locations.here().second_lang == "hi":
        return "Cinema news"
    en, te = NAMES[section]
    return te if lang == "te" else en


def _words() -> list[str]:
    h = locations.here()
    return [w for w in dict.fromkeys((h.name_en, h.name_te, h.district, h.district_te)) if w and w not in PEOPLE]


def once(items) -> list[NewsItem]:
    """Each headline once: feeds carry the same story again under another address."""
    kept: dict[str, NewsItem] = {}
    for i in items:
        kept.setdefault(" ".join(i.title.casefold().split()), i)
    return list(kept.values())


def of_town(db: Session, lang: str | None = None) -> list[NewsItem]:
    """Headlines of the last days, from any section but health, that name the town or its district; newest first."""
    from .services import local_now

    words = _words()
    q = (select(NewsItem).join(NewsItem.feed)
         .where(NewsItem.hidden.is_(False), NewsFeed.enabled.is_(True), NewsItem.published_at >= local_now() - timedelta(days=TOWN_DAYS),
                NewsItem.section != "health",  # the app shows this block too, and health news stays out of the app
                NewsItem.title.regexp_match("|".join(re.escape(w) for w in words)))
         .order_by(NewsItem.published_at.desc()).limit(60))
    if lang:
        q = q.where(NewsItem.language == lang)
    named = re.compile(r"(?<!\w)(?:" + "|".join(re.escape(w) for w in words) + ")" + ENDS)
    return once(i for i in db.scalars(q) if named.search(i.title))[:TOWN_SHOWN]


def town_title(lang: str) -> str:
    h = locations.here()
    town, district = (h.name_te, h.district_te) if lang == "te" else (h.name_en, h.district)
    if not district or district in PEOPLE or town in district:
        return f"వార్తల్లో {town}" if lang == "te" else f"{town} in the news"
    return f"వార్తల్లో {town}, {district} జిల్లా" if lang == "te" else f"{town} and {district} district in the news"


def _row(i: NewsItem) -> str:
    from .services import local_now

    when = i.published_at.astimezone(local_now().tzinfo)
    by = f"{e(i.source_name)}, " if i.source_name else ""
    return (f'<li lang="{e(i.language)}"><a href="{e(i.url)}" rel="noopener noreferrer nofollow">{e(i.title)}</a> · {by}'
            f'<time datetime="{when.isoformat()}">{when:%d-%m-%Y %H:%M}</time></li>')


def fill(page, db: Session, section: str, lang: str) -> None:
    """Title, description and text of /news/<section>."""
    from .routers.public import news
    from .services import local_now

    only = "te" if lang == "te" else None  # the same choice as the app's language buttons
    found = news(section, only, SHOWN, db)
    town = of_town(db, only)
    label = name(section, lang)
    page.title = label
    page.description = "అసలు ప్రచురణకర్తల సైట్లకు వెళ్లే వార్తా శీర్షికలు." if lang == "te" else "Headlines linking to the original publishers."
    if not found.items:
        page.body = f"<p>{e(page.description)}</p>"
        return
    if max(i.published_at for i in found.items) >= local_now() - timedelta(days=1):
        page.title = f"ఈరోజు {label}" if lang == "te" else f"{label} today"
    note = page.description
    # What the section is about: its own headlines, in the page's language where there are some.
    lead = sorted(found.items, key=lambda i: i.language != ("te" if lang == "te" else "en"))[:2]
    page.description = " · ".join(i.title.rstrip(" .") for i in lead) + ". " + note
    ours = f"<h2>{e(town_title(lang))}</h2><ul>{''.join(map(_row, town))}</ul>" if town else ""
    rows = f"<h2>{e(page.title)}</h2><ul>{''.join(map(_row, found.items))}</ul>"
    # The town comes first in general news; an accident on the highway doesn't belong above cinema or jobs.
    page.body = f"<p>{e(note)}</p>" + (ours + rows if section == "trending" else rows + ours)
