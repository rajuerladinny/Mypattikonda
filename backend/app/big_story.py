"""Spot the one big story of the moment from the general headlines.

When the same unusual word turns up in headlines from many different publishers over the last two days
(for example "Nipah" during an outbreak, or a cyclone's name), it is the story everyone is following.
The Trending tab and the town ticker pin it at the top so it isn't buried under newer, smaller headlines.

Only English headlines are counted (Telugu words change their endings, so the same word looks different),
but the result is shown in both languages. The word must be a name: most Indian publishers write headlines
in sentence case, where only names get a capital letter, so a word that is capitalised in the middle of those
headlines ("Nipah", a cyclone's name) counts and an everyday word ("wins", "rises") does not, whatever it is.
Place names and politicians who are in the news every day are ignored too, so the pin appears only for a
real spike and goes away by itself.
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import NewsFeed, NewsItem

WINDOW = timedelta(hours=48)
MIN_SOURCES = 6  # different publishers that must carry the word
SECTIONS = ("trending",)  # the general feeds only: a topic feed (like Nipah) would always look big

_STOP = set("""
about above after again against ahead also amid among around asks away back been before being below between both
calls came come comes could crore day days december does done down during each early ends even ever every
first five four from full further gets give given goes going good great have having here high into issues just
know last late latest lakh like live made make makes many march more most much near need news next night only
other over part people photos plan plans power read report reports said same says seen sees should show shows
since some soon still such take takes than that their them then there these they things this those three today
told under until updates very video videos want watch week weeks well were what when where which while will
with within without women world would year years your youth amid check here know rise rises held hold holds
major minor big small huge city town village state states country nation national district districts govt
government minister ministers chief official officials police court high case cases centre central union
january february april june july august september october november
monday tuesday wednesday thursday friday saturday sunday
india indian indians andhra pradesh telangana karnataka kerala tamil nadu maharashtra delhi mumbai hyderabad
bengaluru bangalore chennai kolkata kurnool anantapur vijayawada visakhapatnam vizag tirupati guntur nellore
odisha bihar gujarat punjab haryana rajasthan bengal assam goa jharkhand chhattisgarh uttar uttarakhand
modi naidu chandrababu jagan revanth pawan kalyan rahul gandhi trump putin congress ysrcp tdp brs bjp
cricket test match series team kohli rohit gill bcci world cup film movie star actor actress box office
""".split())
_WORD = re.compile(r"[A-Za-z][A-Za-z'-]{3,}")


def _words(title: str) -> list[str]:
    return [w.lower().strip("'-") for w in _WORD.findall(title)]


def _names(titles: list[str]) -> set[str]:
    """Words written with a capital letter in the middle of sentence-case headlines, nearly every time.
    Headlines In Title Case capitalise every word, so they tell us nothing and are skipped."""
    caps: Counter = Counter()
    lower: Counter = Counter()
    for title in titles:
        raw = _WORD.findall(title)
        if len(raw) < 3 or sum(w[0].isupper() for w in raw) * 10 >= len(raw) * 7:
            continue
        for w in raw[1:]:  # the first word is capitalised anyway
            (caps if w[0].isupper() else lower)[w.lower().strip("'-")] += 1
    return {w for w, n in caps.items() if n >= 2 and n * 5 >= (n + lower[w]) * 4}


def _partner(word: str, hits: list[NewsItem], known: set[str]) -> tuple[str, str] | None:
    """"Nipah virus" or "Cyclone Montha" reads better than one word: the word just before or after it, when most of
    its headlines use the two together and that word is a name too, or itself carried by enough publishers."""
    before, after = Counter(), Counter()
    for r in hits:
        ws = _words(r.title)
        before.update({ws[i - 1] for i, w in enumerate(ws) if w == word and i > 0})
        after.update({ws[i + 1] for i, w in enumerate(ws[:-1]) if w == word})
    for side, counts in (("before", before), ("after", after)):
        if counts:
            other, n = counts.most_common(1)[0]
            if n * 5 >= len(hits) * 3 and other in known:
                return side, other
    return None


def find(db: Session, now: datetime | None = None) -> dict | None:
    """The big story right now, or None. Uses only the feeds shown in the current town (state scoping)."""
    now = now or datetime.now(timezone.utc)
    rows = db.scalars(select(NewsItem).join(NewsItem.feed)
                      .where(NewsItem.section.in_(SECTIONS), NewsItem.hidden.is_(False), NewsFeed.enabled.is_(True),
                             NewsItem.language == "en", NewsItem.published_at >= now - WINDOW)).all()
    names = _names([r.title for r in rows])
    sources: dict[str, set[str]] = defaultdict(set)
    for r in rows:
        for w in set(_words(r.title)):
            if w not in _STOP:
                sources[w].add((r.source_name or "").lower())
    ranked = sorted(((len(s), w) for w, s in sources.items() if len(s) >= MIN_SOURCES and w in names), reverse=True)
    known = {w for w, src in sources.items() if len(src) >= MIN_SOURCES or w in names}
    for count, word in ranked:
        hits = sorted((r for r in rows if word in _words(r.title)), key=lambda r: r.published_at, reverse=True)
        label, other = word.capitalize(), _partner(word, hits, known)
        if other:
            # "Sheikh Hasina" is the story, not every Sheikh: only headlines with both words belong to it, and on their
            # own they must come from enough publishers. Otherwise no pin is better than a wrong one.
            hits = [r for r in hits if other[1] in _words(r.title)]
            count = len({(r.source_name or "").lower() for r in hits})
            if count < MIN_SOURCES:
                continue
            second = other[1].capitalize() if other[1] in names else other[1]
            label = f"{other[1].capitalize()} {label}" if other[0] == "before" else f"{label} {second}"
        break
    else:
        return None
    seen, items = set(), []
    for r in hits:  # one headline per publisher, newest first
        key = (r.source_name or "").lower()
        if key in seen:
            continue
        seen.add(key)
        items.append(r)
        if len(items) == 4:
            break
    return {"label": label, "sources": count, "items": items}
