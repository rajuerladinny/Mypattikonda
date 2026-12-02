"""Bengaluru: a city with areas, Kannada as its second language, and Karnataka's own schemes and guides."""

from sqlalchemy import update

from app import locations, mandi, push
from app import services as svc
from app.guides_content import GUIDES
from app.models import Guide, Location
from app.services import local_today

BLR = {"X-Location": "bengaluru"}


def _publish(db, slug="bengaluru"):
    db.execute(update(Location).where(Location.slug == slug).values(status="published"))
    db.commit()
    locations.refresh(db)


def test_bengaluru_is_a_kannada_city_draft(client):
    b = client.get("/api/location", headers=BLR).json()
    assert (b["kind"], b["second_lang"], b["name_te"], b["state"], b["status"]) == ("city", "kn", "ಬೆಂಗಳೂರು", "Karnataka", "draft")
    # Town centres are public so the phone can suggest the nearest town.
    p = client.get("/api/locations").json()[0]
    assert p["latitude"] == 15.40 and p["second_lang"] == "te"


def test_state_schemes_and_guides_stay_in_their_state(client, editor, db):
    for g in GUIDES:
        db.add(Guide(**g, status="published"))
    db.commit()
    assert len(client.get("/api/guides").json()) == len(GUIDES)
    assert client.get("/api/guides", headers=BLR).json() == []  # Andhra Pradesh's MeeSeva guides
    ap = client.get("/api/schemes").json()
    blr = client.get("/api/schemes", headers=BLR).json()
    assert {s["level"] for s in blr} <= {"central"} and len(blr) < len(ap)
    # A state scheme added while working on Bengaluru is Karnataka's.
    body = {"slug": "gruha-jyothi", "level": "state", "topic": "housing", "name_en": "Gruha Jyothi",
            "benefit_en": "Free electricity up to a monthly limit.", "who_en": "Households in Karnataka.",
            "how_en": "Apply on the Seva Sindhu portal.", "official_url": "https://sevasindhu.karnataka.gov.in",
            "checked_on": str(local_today())}
    sid = client.post("/api/admin/schemes", headers={**editor, **BLR}, json=body).json()["id"]
    client.post(f"/api/admin/schemes/{sid}/status/published", headers={**editor, **BLR})
    assert "gruha-jyothi" in [s["slug"] for s in client.get("/api/schemes", headers=BLR).json()]
    assert "gruha-jyothi" not in [s["slug"] for s in client.get("/api/schemes").json()]
    # Slugs are still unique across states.
    assert client.post("/api/admin/schemes", headers=editor, json=body).status_code == 409


def test_facts_in_kannada(client):
    facts = client.get("/api/directory", headers=BLR).json()["facts"]
    assert [(f["label_te"], f["value_te"]) for f in facts] == [("ಜಿಲ್ಲೆ", "ಬೆಂಗಳೂರು ನಗರ"), ("ರಾಜ್ಯ", "ಕರ್ನಾಟಕ")]


def test_city_pages_for_search_engines_are_english(client, db, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    _publish(db)
    page = client.get("/bengaluru/buses?lang=te").text
    assert '<html lang="en"' in page and 'hreflang="te-IN"' not in page and "తెలుగు" not in page
    assert "Bengaluru · ಬೆಂಗಳೂರು · Mana Ooru" in page
    xml = client.get("/sitemap.xml").text
    assert "/bengaluru/buses</loc>" in xml and "/bengaluru/buses?lang=te" not in xml


def test_prices_are_imported_for_every_towns_district():
    assert mandi.districts() == ["Bangalore", "Kurnool"]
    assert mandi.market_name("Bangalore") == "Bangalore"


def test_alerts_in_english_for_kannada_towns(db, monkeypatch):
    got = []
    monkeypatch.setattr(push, "_deliver", lambda sub, vapid, subject, payload: got.append(payload["title"]) or "sent")
    with locations.using("bengaluru"):
        db.add(push.PushSubscription(endpoint="https://fcm.googleapis.com/b", p256dh="k", auth="a", topics=["notices"], lang="te"))
        db.commit()
        push.send_topic(db, "notices", {"en": "Water cut", "te": "నీటి సరఫరా"}, {"en": "x"}, url="/notices")
    assert got == ["Water cut"]


def test_admins_can_add_a_city(client, editor):
    r = client.post("/api/admin/locations", headers=editor, json={
        "slug": "mysuru", "name_en": "Mysuru", "name_te": "ಮೈಸೂರು", "district": "Mysuru", "state": "Karnataka",
        "latitude": 12.30, "longitude": 76.64, "mandi_market": "Mysore", "mandi_district": "Mysore", "kind": "city", "second_lang": "kn"})
    assert r.status_code == 201 and (r.json()["kind"], r.json()["second_lang"]) == ("city", "kn")
    bad = client.post("/api/admin/locations", headers=editor, json={**r.json(), "slug": "x2", "second_lang": "hi"})
    assert bad.status_code == 422
