"""Wishes and condolences, and the daily morning card."""

import io
from datetime import timedelta

from PIL import Image

from app.models import Greeting, MarketPrice, Notice
from app.services import local_now, local_today

FORM = {"kind": "birthday", "person_name": "Sravani", "message": "Many happy returns of the day!",
        "from_text": "With love from family", "contact_phone": "+91 98480 12345", "consent": "true", "lang": "te"}


def _jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), (200, 120, 60)).save(buf, "JPEG")
    return buf.getvalue()


def test_wish_needs_consent_approval_and_hides_phone(client, editor):
    assert client.post("/api/wishes", data={**FORM, "consent": "false"}).status_code == 422
    assert client.post("/api/wishes", data={**FORM, "contact_phone": "123"}).status_code == 422
    assert client.post("/api/wishes", data={**FORM, "message": "see www.spam.example"}).status_code == 422
    r = client.post("/api/wishes", data=FORM, files={"photo": ("p.jpg", _jpeg(), "image/jpeg")})
    assert r.status_code == 201
    ref, key = r.json()["reference"], r.json()["manage_key"]
    assert client.get("/api/wishes").json() == []  # waits for an editor
    row = next(w for w in client.get("/api/admin/wishes", headers=editor).json() if w["reference"] == ref)
    assert row["contact_phone"] == "9848012345" and row["photo"]["variants"]
    client.post(f"/api/admin/wishes/{row['id']}/status/published", headers=editor)
    pub = client.get("/api/wishes?kind=wishes").json()
    assert pub[0]["person_name"] == "Sravani" and "contact_phone" not in pub[0] and pub[0]["photo"]["src"]
    assert client.get("/api/wishes?kind=condolence").json() == []
    assert client.get(f"/api/wishes/{row['id']}").json()["from_text"] == "With love from family"
    # Shows in the live feed, and the share preview uses the photo.
    assert any(i["kind"] == "wish" and "Sravani" in i["title_en"] for i in client.get("/api/live").json()["items"])
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as db:
        page = seo.build(f"/wishes/{row['id']}", db, "te")
    assert page.found and page.noindex and "పుట్టినరోజు" in page.title and page.image
    # The poster can take it down.
    assert client.post("/api/wishes/remove", json={"reference": ref, "key": "nope"}).status_code == 404
    assert client.post("/api/wishes/remove", json={"reference": ref, "key": key}).status_code == 200
    assert client.get("/api/wishes").json() == []


def test_condolence_featured_first_and_expiry(client, editor, db):
    now = local_now()
    for name, featured in (("Ramaiah", False), ("Lakshmamma", True)):
        db.add(Greeting(kind="condolence", person_name=name, message="Om Shanti.", contact_phone="9000000000", age=82,
                        reference=f"WSH-{name[:3]}", manage_hash="x", expires_on=local_today() + timedelta(days=30),
                        status="published", published_at=now, featured=featured))
    db.add(Greeting(kind="birthday", person_name="Old", message="Happy birthday!", contact_phone="9000000000",
                    reference="WSH-OLD", manage_hash="x", expires_on=local_today() - timedelta(days=1),
                    status="published", published_at=now - timedelta(days=9)))
    db.commit()
    rows = client.get("/api/wishes").json()
    assert [r["person_name"] for r in rows] == ["Lakshmamma", "Ramaiah"]  # featured first; expired one gone
    assert rows[0]["age"] == 82


def test_paid_highlight_settings_admin_only(client, editor, writer):
    assert client.get("/api/site/payments").json()["upi_id"] is None
    body = {"upi_id": "pattikonda@okaxis", "payee": "Pattikonda website", "price_rupees": 99}
    assert client.put("/api/admin/site/payments", headers=writer, json=body).status_code == 403
    assert client.put("/api/admin/site/payments", headers=editor, json={**body, "upi_id": "bad id"}).status_code == 422
    assert client.put("/api/admin/site/payments", headers=editor, json=body).json()["upi_id"] == "pattikonda@okaxis"


def test_wish_can_be_reported(client, editor, db):
    g = Greeting(kind="wish", person_name="X", message="Hello there all", contact_phone="9000000000", reference="WSH-R",
                 manage_hash="x", expires_on=local_today() + timedelta(days=3), status="published", published_at=local_now())
    db.add(g)
    db.commit()
    assert client.post("/api/report", json={"kind": "wish", "id": g.id, "reason": "private"}).status_code == 201
    assert client.get("/api/admin/reports", headers=editor).json()[0]["title"] == "X"


def test_today_card(client, editor, db):
    now = local_now()
    db.add(MarketPrice(market="Pattikonda", commodity="tomato", price_date=local_today(), min_paise=1000, max_paise=2000,
                       modal_paise=1500, source="t"))
    db.add(MarketPrice(market="Pattikonda", commodity="tomato", price_date=local_today() - timedelta(days=1), min_paise=900,
                       max_paise=1900, modal_paise=1400, source="t"))
    db.add(Notice(kind="power", title_en="Power cut 10 am – 2 pm", starts_at=now + timedelta(hours=1),
                  ends_at=now + timedelta(hours=5), status="published"))
    db.commit()
    client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": "05:30 PV\n09:00 Express"})
    d = client.get("/api/today").json()
    assert d["prices"][0] == {"name_en": "Tomato", "name_te": "టమాటా", "en": "₹15/kg", "te": "కిలోకు ₹15", "trend": "up"}
    assert d["notices"][0]["title_en"].startswith("Power cut")
    assert d["buses"][0]["destination"] == "Gooty" and d["buses"][0]["times"] == ["05:30", "09:00"]
    tasks = {t["key"] for t in client.get("/api/admin/today", headers=editor).json()["tasks"]}
    assert {"wishes", "card"} <= tasks


def test_wish_pages_exist_for_the_server(client):
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as db:
        assert seo.build("/wishes/post", db, "en").found
        assert seo.build("/today", db, "te").found
        assert not seo.build("/wishes/99999", db, "en").found


def test_qr_codes_only_for_this_site(client):
    r = client.get("/api/qr.svg?path=/today")
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg")
    for bad in ("https://evil.example", "//evil.example", "/x y", "today"):
        assert client.get("/api/qr.svg", params={"path": bad}).status_code == 422
