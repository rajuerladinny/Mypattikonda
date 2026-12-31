"""Round 8: community board, blood donors, schemes, exams, towns, owner self-service, UPI, WhatsApp."""

import hashlib
import hmac
import json
from datetime import date, timedelta

from sqlalchemy import select, text

from app import whatsapp
from app.config import get_settings
from app.models import BloodDonor, MarketPrice, Place
from app.services import local_today

POST = {"kind": "lost", "title": "Lost black purse near bus stand", "description": "Black leather purse with ID cards inside.",
        "area": "Bus stand", "contact_name": "Lakshmi", "contact_phone": "+91 98480 12345", "agree": True}


def test_board_post_needs_approval_and_poster_can_resolve(client, editor):
    r = client.post("/api/board", json=POST)
    assert r.status_code == 201
    ref, key = r.json()["reference"], r.json()["manage_key"]
    assert client.get("/api/board").json() == []  # hidden until approved
    row = next(c for c in client.get("/api/admin/board", headers=editor).json() if c["reference"] == ref)
    assert row["contact_phone"] == "9848012345"
    assert client.post(f"/api/admin/board/{row['id']}/status/published", headers=editor).status_code == 200
    pub = client.get("/api/board?kind=lost").json()
    assert len(pub) == 1 and pub[0]["title"].startswith("Lost") and "reference" not in pub[0]
    assert client.post("/api/board/manage", json={"reference": ref, "key": "wrong", "action": "resolve"}).status_code == 404
    assert client.post("/api/board/manage", json={"reference": ref, "key": key, "action": "resolve"}).status_code == 200
    assert client.get("/api/board").json()[0]["resolved_at"]
    client.post("/api/board/manage", json={"reference": ref, "key": key, "action": "remove"})
    assert client.get("/api/board").json() == []


def test_board_rejects_links_bad_phones_and_missing_consent(client):
    assert client.post("/api/board", json={**POST, "description": "Visit http://spam.example for prizes"}).status_code == 422
    assert client.post("/api/board", json={**POST, "contact_phone": "12345"}).status_code == 422
    assert client.post("/api/board", json={**POST, "agree": False}).status_code == 422
    assert client.post("/api/board", json={**POST, "kind": "scam"}).status_code == 422


def test_blood_donors_are_encrypted_and_never_public(client, editor, db):
    body = {"name": "Ravi Kumar", "phone": "9876543210", "blood_group": "O-", "area": "Ward 3", "age_ok": True, "consent": True}
    assert client.post("/api/blood/donors", json={**body, "consent": False}).status_code == 422
    assert client.post("/api/blood/donors", json=body).status_code == 201
    assert client.post("/api/blood/donors", json={**body, "blood_group": "O+"}).status_code == 201  # same phone: updates
    raw = db.execute(text("SELECT name_sealed, phone_sealed FROM blood_donors")).all()
    assert len(raw) == 1 and "Ravi" not in raw[0][0] and "9876543210" not in raw[0][1]
    summary = client.get("/api/blood/summary").json()
    assert summary["total"] == 1 and "Ravi" not in json.dumps(summary)
    # A patient with A+ can take O+ blood: the editor sees the donor.
    rows = client.get("/api/admin/blood/donors?group=A%2B&for_patient=true", headers=editor).json()
    assert rows[0]["name"] == "Ravi Kumar" and rows[0]["phone"] == "9876543210"
    assert client.get("/api/admin/blood/donors").status_code == 401
    # Leaving removes the donor completely.
    assert client.post("/api/blood/donors/leave", json={"phone": "+91 98765 43210"}).status_code == 200
    assert db.scalar(select(BloodDonor)) is None


def test_blood_request_reaches_editors_privately(client, editor):
    r = client.post("/api/blood/requests", json={"blood_group": "B+", "hospital": "Area Hospital, Pattikonda",
                                                 "needed_by": str(local_today()), "contact_name": "Suma", "contact_phone": "9123456780"})
    assert r.status_code == 201
    rows = client.get("/api/admin/blood/requests", headers=editor).json()
    assert rows[0]["contact"] == "Suma · 9123456780" and "O-" in rows[0]["compatible"]


def test_schemes_seeded_with_sources(client):
    rows = client.get("/api/schemes").json()
    assert len(rows) >= 10 and all(r["official_url"].startswith("https://") and r["name_te"] for r in rows)
    farmers = client.get("/api/schemes?topic=farmers").json()
    assert {r["slug"] for r in farmers} >= {"pm-kisan", "annadata-sukhibhava"}
    assert client.get("/api/schemes/pm-kisan").json()["level"] == "central"
    assert client.get("/api/schemes/nope").status_code == 404


def test_exam_notices_go_to_exams_page(client, editor):
    from app.services import local_now
    start = local_now().isoformat()
    n = client.post("/api/admin/notices", headers=editor, json={"kind": "exam", "title_en": "SSC results out",
                                                               "starts_at": start}).json()
    client.post(f"/api/admin/notices/{n['id']}/status/published", headers=editor)
    assert [e["title_en"] for e in client.get("/api/exams").json()] == ["SSC results out"]


def test_towns_and_place_assignment(client, editor, db):
    towns = client.get("/api/towns").json()
    assert {"jonnagiri", "adoni"} <= {t["slug"] for t in towns}
    slug = db.scalar(select(Place.slug).where(Place.status == "published"))
    assert client.put(f"/api/admin/places/{slug}/town", headers=editor, json={"town": "jonnagiri"}).status_code == 200
    detail = client.get("/api/towns/jonnagiri").json()
    assert detail["town"]["name_te"] == "జొన్నగిరి" and detail["places"][0]["slug"] == slug
    assert client.get("/api/towns/tuggali").status_code == 404  # still a draft


def test_owner_link_changes_need_editor_approval(client, editor, db):
    slug = db.scalar(select(Place.slug).where(Place.status == "published"))
    url = client.post(f"/api/admin/places/{slug}/owner-link", headers=editor).json()["url"]
    key = url.split("#", 1)[1]
    assert client.get("/api/owner/me").status_code == 401
    me = client.get("/api/owner/me", headers={"X-Owner-Key": key}).json()
    assert me["slug"] == slug
    bad = client.post("/api/owner/me", headers={"X-Owner-Key": key}, json={"upi_id": "not a upi"})
    assert bad.status_code == 422
    ok = client.post("/api/owner/me", headers={"X-Owner-Key": key}, json={"upi_id": "shop@okaxis", "phone": "9000000001"})
    assert ok.status_code == 200
    assert client.get(f"/api/places/{slug}/upi.svg").status_code == 404  # not live until approved
    pending = client.get("/api/admin/owner-updates", headers=editor).json()
    assert pending[0]["pending"]["upi_id"] == "shop@okaxis"
    r = client.post(f"/api/admin/owner-updates/{slug}", headers=editor, json={"approve": True, "fields": ["upi_id"]})
    assert r.json()["applied"] == ["upi_id"]
    svg = client.get(f"/api/places/{slug}/upi.svg")
    assert svg.status_code == 200 and svg.text.lstrip().startswith("<svg")
    path = client.get("/api/places?limit=50").json()
    detail = next(p for p in path["items"] if p["slug"] == slug)
    # A new link cancels the old one.
    client.post(f"/api/admin/places/{slug}/owner-link", headers=editor)
    assert client.get("/api/owner/me", headers={"X-Owner-Key": key}).status_code == 401
    assert detail


def test_whatsapp_replies_and_signature(client, db, monkeypatch):
    db.add(MarketPrice(market="Pattikonda", commodity="tomato", price_date=local_today(), min_paise=1000, max_paise=2000,
                       modal_paise=1500, source="test"))
    db.commit()
    assert "₹15/kg" in whatsapp.reply_for(db, "tomato price")
    assert "కిలోకు ₹15" in whatsapp.reply_for(db, "టమాటా ధర")
    assert "price" in whatsapp.reply_for(db, "hello")
    payload = {"entry": [{"changes": [{"value": {"messages": [{"from": "919800000000", "type": "text", "text": {"body": "price"}}]}}]}]}
    assert whatsapp.incoming_messages(payload) == [("919800000000", "price")]
    assert whatsapp.incoming_messages({"entry": "junk"}) == []
    s = get_settings()
    monkeypatch.setattr(s, "whatsapp_token", "t")
    monkeypatch.setattr(s, "whatsapp_phone_id", "1")
    monkeypatch.setattr(s, "whatsapp_app_secret", "secret")
    sent = []
    monkeypatch.setattr(whatsapp, "send_text", lambda to, body: sent.append((to, body)) or True)
    body = json.dumps(payload).encode()
    assert client.post("/api/whatsapp/webhook", content=body, headers={"X-Hub-Signature-256": "sha256=bad"}).status_code == 401
    sig = "sha256=" + hmac.new(b"secret", body, hashlib.sha256).hexdigest()
    assert client.post("/api/whatsapp/webhook", content=body, headers={"X-Hub-Signature-256": sig}).status_code == 200
    assert sent and sent[0][0] == "919800000000" and "Pattikonda" in sent[0][1]


def test_price_summary_for_card(client, db):
    db.add_all([MarketPrice(market="Adoni", commodity="groundnut", price_date=local_today(), min_paise=5800, max_paise=6400,
                            modal_paise=6100, source="t"),
                MarketPrice(market="Adoni", commodity="groundnut", price_date=local_today() - timedelta(days=1), min_paise=5700,
                            max_paise=6300, modal_paise=6000, source="t")])
    db.commit()
    d = client.get("/api/market-prices/summary?market=Adoni").json()
    assert d["market_te"] == "ఆదోని" and d["items"][0]["price"] == 6100 and d["items"][0]["previous"] == 6000
    assert client.get("/api/market-prices/summary?market=Nowhere").status_code == 404


def test_scheme_source_repair_preserves_editor_changes(db, client):
    from app.models import Scheme
    from app.round8_content import _LEGACY_SOURCES, seed_round8

    targets = {
        "ntr-bharosa-pensions": "https://sspensions.ap.gov.in/ssp/home/about",
        "national-scholarships": "https://scholarships.gov.in/Students",
    }
    for slug, url in targets.items():
        assert client.get(f"/api/schemes/{slug}").json()["official_url"] == url
        row = db.scalar(select(Scheme).where(Scheme.slug == slug))
        for field, value in _LEGACY_SOURCES[slug].items():
            setattr(row, field, value)
        row.how_en = "Local instructions"
    db.commit()
    seed_round8(db)
    db.commit()
    for slug, url in targets.items():
        row = db.scalar(select(Scheme).where(Scheme.slug == slug))
        assert row.official_url == url and row.how_en == "Local instructions"
        assert row.how_te != _LEGACY_SOURCES[slug]["how_te"]
        assert "₹15,000" not in row.benefit_en
        row.official_url = "https://editor.example.org/details"
    db.commit()
    seed_round8(db)
    db.commit()
    for slug in targets:
        row = db.scalar(select(Scheme).where(Scheme.slug == slug))
        assert row.official_url == "https://editor.example.org/details"


def test_national_scholarship_is_visible_across_states_after_bootstrap(db, client):
    from app.models import Scheme
    from app.round8_content import _LEGACY_SOURCES, seed_round8

    path = "/api/schemes/national-scholarships"
    row = db.scalar(select(Scheme).where(Scheme.slug == "national-scholarships"))
    assert row.state is None
    row.state = "Andhra Pradesh"
    for field, value in _LEGACY_SOURCES[row.slug].items():
        setattr(row, field, value)
    db.commit()
    seed_round8(db)
    db.commit()
    for town in ["bengaluru", "hyderabad"]:
        headers = {"X-Location": town}
        assert client.get(path, headers=headers).json()["official_url"] == "https://scholarships.gov.in/Students"
        assert client.get("/api/schemes/ntr-bharosa-pensions", headers=headers).status_code == 404
    row.state = "Andhra Pradesh"
    row.how_en = "Ask the local AP office."
    db.commit()
    seed_round8(db)
    db.commit()
    assert row.state == "Andhra Pradesh"


def test_pension_district_link_uses_state_eligibility_page(db):
    from app.models import Scheme
    from app.round8_content import seed_round8

    row = db.scalar(select(Scheme).where(Scheme.slug == "ntr-bharosa-pensions"))
    row.official_url = "https://eluru.ap.gov.in/scheme/ntr-bharosa-pension-scheme/"
    row.how_en = "Local editor's directions"
    db.commit()
    seed_round8(db)
    db.commit()
    assert row.official_url == "https://sspensions.ap.gov.in/ssp/home/about"
    assert row.how_en == "Local editor's directions"
