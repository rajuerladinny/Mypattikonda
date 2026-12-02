"""Milestones 6 and 7: town directory and how-to guides."""

from sqlalchemy import select

from app.guides_content import GUIDES
from app.models import Category, Guide, Place
from app.services import local_today


def _guides(db):
    for g in GUIDES:
        db.add(Guide(**g, status="published"))
    db.commit()


def test_guide_content_is_complete_and_official():
    for g in GUIDES:
        assert g["title_te"] and g["summary_te"] and g["where_te"], g["slug"]
        assert all(d["en"] and d.get("te") for d in g["documents"] + g["steps"]), g["slug"]
        assert g["online_url"].startswith("https://") and g["online_url"].split("/")[2].endswith((".gov.in",)), g["slug"]


def test_directory_facts_have_sources_and_services_group(client, editor, db):
    cat = db.scalar(select(Category).where(Category.slug == "post-offices"))
    if not cat:
        cat = Category(slug="post-offices", group_key="services", name_en="Post offices", name_te="పోస్టాఫీసులు", status="published")
        db.add(cat)
        db.flush()
    db.add(Place(slug="pattikonda-post-office", category_id=cat.id, name_en="Pattikonda Post Office", status="published", verified_at=local_today()))
    db.commit()
    d = client.get("/api/directory").json()
    facts = {f["key"]: f for f in d["facts"]}
    assert facts["pin"]["value"] == "518380" and facts["std"]["value"] == "08520"
    assert all(f["source"] for f in d["facts"])
    post = next(g for g in d["groups"] if g["slug"] == "post-offices")
    assert post["places"][0]["slug"] == "pattikonda-post-office"
    # Editors keep the facts; every fact needs a source.
    bad = client.put("/api/admin/directory/facts", headers=editor, json={"facts": [{"key": "mandal", "label_en": "Mandal", "value": "Pattikonda", "source": ""}]})
    assert bad.status_code == 422
    ok = client.put("/api/admin/directory/facts", headers=editor, json={"facts": [*d["facts"], {"key": "mandal", "label_en": "Mandal", "value": "Pattikonda",
                                                                                                 "source": "Mandal office board, checked by an editor"}]})
    assert ok.status_code == 200 and ok.json()["facts"][-1]["key"] == "mandal"
    assert client.put("/api/admin/directory/facts", json={"facts": []}).status_code == 401


def test_guides_public_and_editor(client, editor, db):
    _guides(db)
    lst = client.get("/api/guides").json()
    assert [g["slug"] for g in lst][:2] == ["income-certificate", "caste-certificate"]
    g = client.get("/api/guides/aadhaar-update").json()
    assert g["online_url"] == "https://myaadhaar.uidai.gov.in" and g["check_en"].startswith("Fees") and len(g["steps"]) == 3
    assert client.get("/api/sections").json()["guides"] == len(GUIDES)
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as s:
        page = seo.build("/guides/income-certificate", s, "te")
    assert page.found and "ఆదాయ" in page.title
    gid = next(x["id"] for x in client.get("/api/admin/guides", headers=editor).json() if x["slug"] == "land-records")
    body = {**{k: g for k, g in client.get("/api/guides/land-records").json().items() if k in (
        "slug", "icon", "title_en", "title_te", "summary_en", "summary_te", "where_en", "where_te", "documents", "steps", "online_url", "online_label")},
            "online_url": "http://not-secure.example"}
    assert client.put(f"/api/admin/guides/{gid}", headers=editor, json=body).status_code == 422  # official https links only
    client.post(f"/api/admin/guides/{gid}/status/draft", headers=editor)
    assert client.get("/api/guides/land-records").status_code == 404


def test_bot_pin_and_guides(db):
    from app.whatsapp import reply_for
    assert "518380" in reply_for(db, "pin code")
    assert "/guides" in reply_for(db, "income certificate")
    assert "/guides" in reply_for(db, "ఆధార్ అప్‌డేట్")
