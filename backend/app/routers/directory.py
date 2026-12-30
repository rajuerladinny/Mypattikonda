"""Milestone 6: the town directory ("Pattikonda at a glance"), and Milestone 7: how-to guides.

Directory: a few key facts (PIN, STD code, district…), each with where it comes from, and every
essential service in one place (post office, secretariats, MeeSeva/Aadhaar, ration shops, gas,
petrol, government offices, police, hospitals, pharmacies, banks). Facts are kept by editors; only
facts that can be shown from an official source are filled in to start with.

Guides: where to apply, what to bring and the steps for common certificates and documents.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import locations, seo, town_facts
from .. import services as svc
from ..auth import check_shared, require_editor, shared_admin
from ..db import get_db
from ..models import AdminUser, AreaPlace, Category, Guide, Place, SiteSetting

router = APIRouter(prefix="/api", tags=["directory"])
editor = Depends(require_editor)
shared = Depends(shared_admin)
FACTS_KEY = "town_facts"

# Order of the directory sections (category slugs). Banks have their own page, linked from here.
SOUTH_OFFICES = frozenset({"sachivalayam", "meeseva-aadhaar"})  # Andhra Pradesh's and Telangana's own
DIRECTORY = ("government-offices", "police", "post-offices", "sachivalayam", "meeseva-aadhaar", "hospitals", "pharmacies",
             "ration-shops", "gas-agencies", "petrol-bunks", "banks-atms", "agri-services", "veterinary")

RBI = "RBI list of bank branch IFSC codes (branch addresses and phone numbers), 2 Dec 2026"
DEFAULT_FACTS = [
    {"key": "pin", "label_en": "PIN code", "label_te": "పిన్ కోడ్", "value": "518380", "source": RBI},
    {"key": "std", "label_en": "Phone (STD) code", "label_te": "ఫోన్ (STD) కోడ్", "value": "08520", "source": RBI},
    {"key": "district", "label_en": "District", "label_te": "జిల్లా", "value": "Kurnool", "value_te": "కర్నూలు", "source": RBI},
    {"key": "state", "label_en": "State", "label_te": "రాష్ట్రం", "value": "Andhra Pradesh", "value_te": "ఆంధ్రప్రదేశ్", "source": RBI},
]


def default_facts() -> list[dict]:
    """Until editors add checked facts, a town shows only its district and state (from its town record).
    Pattikonda's PIN and STD codes were checked against RBI's list, so it starts with those."""
    h = locations.here()
    if h.slug == "pattikonda":
        return DEFAULT_FACTS
    words = LOCAL_WORDS[h.second_lang]
    return [{"key": "district", "label_en": "District", "label_te": words["district"], "value": h.district,
             "value_te": h.district_te, "source": "Town record"},
            {"key": "state", "label_en": "State", "label_te": words["state"], "value": h.state,
             "value_te": STATE_NAMES.get(h.state, {}).get(h.second_lang), "source": "Town record"}]


# Labels in each town's own language (the *_te fields hold Kannada for Bengaluru).
LOCAL_WORDS = {"te": {"district": "జిల్లా", "state": "రాష్ట్రం"}, "kn": {"district": "ಜಿಲ್ಲೆ", "state": "ರಾಜ್ಯ"},
               "hi": {"district": "ज़िला", "state": "राज्य"}}
STATE_NAMES = {"Andhra Pradesh": {"te": "ఆంధ్రప్రదేశ్", "kn": "ಆಂಧ್ರ ಪ್ರದೇಶ"}, "Karnataka": {"te": "కర్ణాటక", "kn": "ಕರ್ನಾಟಕ"},
               "Haryana": {"hi": "हरियाणा"}}


def facts(db: Session) -> list[dict]:
    row = db.get(SiteSetting, locations.key(FACTS_KEY))
    saved = (row.value or {}) if row else {}
    own = saved.get("facts") or default_facts()
    return own + town_facts.extra({f["key"] for f in own}, saved.get("removed", []))


@router.get("/directory")
def directory(response: Response, db: Session = Depends(get_db)):
    from .banks import count_published

    cats = {c.slug: c for c in db.scalars(select(Category).where(Category.slug.in_(DIRECTORY))).all()}
    places = db.scalars(svc.public_places_query().where(Category.slug.in_(DIRECTORY)).order_by(Place.name_en)).all()
    on_map = set(db.scalars(select(AreaPlace.category).where(AreaPlace.active, AreaPlace.category.in_(DIRECTORY)).distinct()))
    groups = []
    for slug in DIRECTORY:
        c = cats.get(slug)
        if not c or (seo.far() and slug in SOUTH_OFFICES):
            continue
        items = [svc.place_card(p).model_dump(mode="json") for p in places if p.category_id == c.id]
        groups.append({"slug": slug, "name_en": c.name_en, "name_te": c.name_te, "places": items,
                       "on_map": slug in on_map})  # the town's own list has some, so they aren't "still being collected"
    response.headers["Cache-Control"] = "public, max-age=300"
    return {"facts": facts(db), "bank_branches": count_published(db), "groups": groups,
            "guides": [guide_card(g) for g in db.scalars(select(Guide).where(Guide.status == "published").order_by(Guide.sort_order)).all()]}


@router.get("/town-facts")
def at_a_glance(response: Response, db: Session = Depends(get_db)):
    """The introduction, facts and road distances on the home and About pages; intro is null for a town without them yet."""
    response.headers["Cache-Control"] = "public, max-age=300"
    if not (t := town_facts.here()):
        return {"intro_en": None, "intro_te": None, "tagline_en": None, "tagline_te": None, "facts": [], "roads": [], "lists": [],
                "cover": town_facts.cover(db)}
    return {"intro_en": t["intro"][0], "intro_te": t["intro"][1], "tagline_en": t["tagline"][0], "tagline_te": t["tagline"][1],
            "facts": facts(db), "roads": town_facts.roads(), "lists": town_facts.lists(db),
            "cover": town_facts.cover(db)}


class FactIn(BaseModel):
    key: str = Field(pattern=r"^[a-z0-9-]{2,40}$")
    label_en: str = Field(min_length=2, max_length=60)
    label_te: str | None = Field(default=None, max_length=80)
    value: str = Field(min_length=1, max_length=120)
    value_te: str | None = Field(default=None, max_length=160)
    source: str = Field(min_length=3, max_length=300)  # every fact says where it comes from


class FactsIn(BaseModel):
    facts: list[FactIn] = Field(max_length=30)


@router.get("/admin/directory/facts", dependencies=[editor])
def get_facts(db: Session = Depends(get_db)):
    return {"facts": facts(db)}


@router.put("/admin/directory/facts", dependencies=[editor])
def set_facts(data: FactsIn, db: Session = Depends(get_db)):
    if len({f.key for f in data.facts}) != len(data.facts):
        raise HTTPException(422, "Two facts have the same key.")
    db.merge(SiteSetting(key=locations.key(FACTS_KEY), value={
        "facts": [f.model_dump() for f in data.facts],
        "removed": [f["key"] for f in town_facts.extra({f.key for f in data.facts}, [])]}))  # one an editor took away stays away
    db.commit()
    return {"facts": facts(db)}


# ======================= guides =======================

def guide_card(g: Guide) -> dict:
    return {"slug": g.slug, "icon": g.icon, "title_en": g.title_en, "title_te": g.title_te, "summary_en": g.summary_en, "summary_te": g.summary_te}


def guide_out(g: Guide) -> dict:
    from ..guides_content import CHECK_EN, CHECK_TE, HOWTO_CHECK
    check_en, check_te = HOWTO_CHECK.get(g.slug, (CHECK_EN, CHECK_TE))
    return {**guide_card(g), "kind": "howto" if g.slug in HOWTO_CHECK else "certificate", "where_en": g.where_en, "where_te": g.where_te, "documents": g.documents, "steps": g.steps,
            "tips_en": g.tips_en, "tips_te": g.tips_te, "online_url": g.online_url, "online_label": g.online_label,
            "directory_category": g.directory_category, "checked_on": g.checked_on, "check_en": check_en, "check_te": check_te}


@router.get("/guides")
def guides(db: Session = Depends(get_db)):
    return [guide_card(g) for g in db.scalars(select(Guide).where(Guide.status == "published").order_by(Guide.sort_order)).all()]


@router.get("/guides/{slug}")
def guide(slug: str, db: Session = Depends(get_db)):
    g = db.scalar(select(Guide).where(Guide.slug == slug, Guide.status == "published"))
    if not g:
        raise HTTPException(404, "Guide not found.")
    return guide_out(g)


class Line(BaseModel):
    en: str = Field(min_length=2, max_length=400)
    te: str | None = Field(default=None, max_length=600)


class GuideIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]{3,120}$")
    icon: str = Field(default="📄", max_length=8)
    title_en: str = Field(min_length=3, max_length=160)
    title_te: str | None = Field(default=None, max_length=200)
    summary_en: str = Field(min_length=10, max_length=600)
    summary_te: str | None = Field(default=None, max_length=900)
    where_en: str = Field(min_length=5, max_length=600)
    where_te: str | None = Field(default=None, max_length=900)
    documents: list[Line] = Field(default=[], max_length=20)
    steps: list[Line] = Field(default=[], max_length=20)
    tips_en: str | None = Field(default=None, max_length=600)
    tips_te: str | None = Field(default=None, max_length=900)
    online_url: str | None = Field(default=None, max_length=300, pattern=r"^$|^https://")
    online_label: str | None = Field(default=None, max_length=120)
    directory_category: str | None = Field(default=None, max_length=120)
    sort_order: int = 0


def _guide_admin(g: Guide) -> dict:
    return {**guide_out(g), "id": g.id, "status": g.status, "sort_order": g.sort_order}


@router.get("/admin/guides", dependencies=[editor])
def admin_guides(db: Session = Depends(get_db)):
    return [_guide_admin(g) for g in db.scalars(select(Guide).order_by(Guide.sort_order)).all()]


def _apply(g: Guide, data: GuideIn) -> None:
    for k, v in data.model_dump().items():
        setattr(g, k, (v.strip() or None) if isinstance(v, str) and k not in ("slug", "icon", "title_en", "summary_en", "where_en") else v)
    g.checked_on = svc.local_today()


@router.post("/admin/guides", status_code=201, dependencies=[editor])
def add_guide(data: GuideIn, db: Session = Depends(get_db)):
    if db.scalar(select(Guide).where(Guide.slug == data.slug).execution_options(all_locations=True)):
        raise HTTPException(409, "That address (slug) is already used.")
    g = Guide(status="draft")  # belongs to this town's state (offices and websites differ by state)
    _apply(g, data)
    db.add(g)
    db.commit()
    return _guide_admin(g)


@router.put("/admin/guides/{gid}")
def edit_guide(gid: int, data: GuideIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    g = db.get(Guide, gid)
    if not g:
        raise HTTPException(404, "Guide not found.")
    check_shared(user, g)
    if data.slug != g.slug and db.scalar(select(Guide).where(Guide.slug == data.slug).execution_options(all_locations=True)):
        raise HTTPException(409, "That address (slug) is already used.")
    _apply(g, data)
    db.commit()
    return _guide_admin(g)


@router.post("/admin/guides/{gid}/status/{value}", dependencies=[shared])
def guide_status(gid: int, value: str, db: Session = Depends(get_db)):
    g = db.get(Guide, gid)
    if not g:
        raise HTTPException(404, "Guide not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    g.status = value
    db.commit()
    return {"status": g.status}
