"""The Autopay guide: a how-to guide for every town, in English and Telugu, with its own check note."""

from sqlalchemy import update

from app.guides_content import GUIDES, NATIONAL_GUIDES
from app.models import Guide

BLR = {"X-Location": "bengaluru"}


def _add(db):
    for g in GUIDES:
        db.add(Guide(**g, status="published"))
    for g in NATIONAL_GUIDES:
        db.add(Guide(**g, status="published"))
    db.flush()
    # As the migration stores them: no state, so every town sees them.
    db.execute(update(Guide).where(Guide.slug.in_([g["slug"] for g in NATIONAL_GUIDES])).values(state=None).execution_options(all_locations=True))
    db.commit()


def test_autopay_content_is_complete():
    g = next(x for x in NATIONAL_GUIDES if x["slug"] == "autopay")
    assert g["title_te"] and g["summary_te"] and g["where_te"] and g["tips_te"]
    assert all(d["en"] and d.get("te") for d in g["documents"] + g["steps"])
    assert g["online_url"] == "https://upihelp.npci.org.in"
    assert any("24 hours" in s["en"] for s in g["steps"])


def test_autopay_guide_shows_in_every_town_with_its_own_headings(client, db):
    _add(db)
    g = client.get("/api/guides/autopay").json()
    assert g["kind"] == "howto" and g["check_en"].startswith("App menus") and len(g["steps"]) == 7
    assert client.get("/api/guides/income-certificate").json()["kind"] == "certificate"
    # Andhra Pradesh's MeeSeva guides stay in Andhra Pradesh; the Autopay guide is for everyone.
    assert [x["slug"] for x in client.get("/api/guides", headers=BLR).json()] == ["autopay"]
    assert client.get("/api/guides").json()[-1]["slug"] == "autopay"
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as s:
        page = seo.build("/guides/autopay", s, "te")
    assert page.found and "ఆటోపే" in page.title and "ఎలా పొందాలి" not in page.title
