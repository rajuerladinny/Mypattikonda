"""M11: the owner's enquiries switch, message drafts, and the numbers on their private page."""

from datetime import timedelta

from sqlalchemy import select

from app import retention
from app.models import Category, Enquiry, PageStat, Place, PromoStat, ShopItem, ShopOffer, StockAlert
from app.services import local_now, local_today, place_path

ASK = {"name": "Suresh", "phone": "98480 22222", "message": "Do you have school bags?"}


def _place(db, slug, category="kirana", group="shops", **kw):
    cat = db.scalar(select(Category).where(Category.slug == category))
    if not cat:
        cat = Category(slug=category, group_key=group, name_en=category, status="published")
        db.add(cat)
        db.flush()
    p = Place(slug=slug, category_id=cat.id, name_en=slug.replace("-", " ").title(), status="published", **kw)
    db.add(p)
    db.commit()
    return p


def _owner(client, editor, p):
    url = client.post(f"/api/admin/places/{p.slug}/owner-link", headers=editor).json()["url"]
    return {"X-Owner-Key": url.split("#", 1)[1]}


def test_owner_switches_enquiries_on_and_handles_them(client, editor, db):
    a, b = _place(db, "sample-stores"), _place(db, "other-stores")
    send = lambda p: client.post(f"/api/places/{p.slug}/enquiry", json=ASK)  # noqa: E731
    assert send(a).status_code == 404 and client.get(f"/api/places/{a.slug}").json()["takes_enquiries"] is False
    one, two = _owner(client, editor, a), _owner(client, editor, b)
    assert client.get("/api/owner/tools", headers=one).json()["enquiries"] == {"can": True, "always": False, "on": False, "asked": False}
    assert client.put("/api/owner/enquiries", headers=one, json={"on": True}).json() == {"on": True}
    assert client.get("/api/owner/tools", headers=one).json()["enquiries"]["asked"] is True  # not asked a second time
    assert client.get(f"/api/places/{a.slug}").json()["takes_enquiries"] is True
    assert send(a).json() == {"ok": True, "direct": True}
    row = client.get("/api/owner/enquiries", headers=one).json()["enquiries"][0]
    assert row["phone"] == "9848022222"
    # Another shop sees nothing and can touch nothing.
    assert client.get("/api/owner/enquiries", headers=two).json()["enquiries"] == []
    assert client.post(f"/api/owner/enquiries/{row['id']}/answered", headers=two).status_code == 404
    assert client.delete(f"/api/owner/enquiries/{row['id']}", headers=two).status_code == 404
    assert client.delete(f"/api/owner/enquiries/{row['id']}").status_code == 401
    # Answered, opened again, then deleted for good.
    status = lambda: client.get("/api/owner/enquiries", headers=one).json()["enquiries"][0]["status"]  # noqa: E731
    assert client.post(f"/api/owner/enquiries/{row['id']}/answered", headers=one).status_code == 204 and status() == "closed"
    assert client.post(f"/api/owner/enquiries/{row['id']}/open", headers=one).status_code == 204 and status() == "seen"
    assert client.delete(f"/api/owner/enquiries/{row['id']}", headers=one).status_code == 204
    assert db.scalar(select(Enquiry)) is None
    # Taking the private link away also stops enquiries: nobody could read them.
    client.delete(f"/api/admin/places/{a.slug}/owner-link", headers=editor)
    assert send(a).status_code == 404


def test_health_and_offices_never_take_enquiries(client, editor, db):
    p = _place(db, "sample-pharmacy", "pharmacies", "services")
    owner = _owner(client, editor, p)
    assert client.get("/api/owner/tools", headers=owner).json()["enquiries"]["can"] is False
    assert client.put("/api/owner/enquiries", headers=owner, json={"on": True}).status_code == 422
    p.enquiries_on = True  # even if it were set
    db.commit()
    assert client.post(f"/api/places/{p.slug}/enquiry", json=ASK).status_code == 404


def test_enquiry_alert_reaches_only_the_shops_phone(client, editor, db, monkeypatch):
    from app import push

    sent = []
    monkeypatch.setattr(push, "_vapid", lambda db: None)
    monkeypatch.setattr(push, "_deliver", lambda row, vapid, subject, payload, ttl: sent.append((row.endpoint, payload)) or "sent")
    p = _place(db, "alert-stores")
    owner = _owner(client, editor, p)
    phone = {"endpoint": "https://fcm.googleapis.com/fcm/send/shop-phone", "keys": {"p256dh": "B" * 87, "auth": "a" * 22}, "lang": "en"}
    assert client.post("/api/owner/stock/alerts", headers=owner, json=phone).status_code == 403  # nothing to be told about yet
    client.put("/api/owner/enquiries", headers=owner, json={"on": True})
    assert client.post("/api/owner/stock/alerts", headers=owner, json=phone).status_code == 204
    assert [(to, x["title"]) for to, x in sent] == [(phone["endpoint"], "Alerts are on")]  # one test alert, to this phone
    sent.clear()
    client.post(f"/api/places/{p.slug}/enquiry", json=ASK)
    assert len(sent) == 1 and sent[0][0] == phone["endpoint"]
    text = str(sent[0][1])
    assert "New enquiry" in text and "Suresh" not in text and "98480" not in text and "school" not in text
    assert db.scalar(select(StockAlert)).kind == "shop"


def test_drafts_use_only_published_facts(client, editor, db):
    today = local_today()
    p = _place(db, "draft-stores", name_te="డ్రాఫ్ట్ స్టోర్స్", summary="Groceries and spices.", landmark="Near the bus stand", phone="9000000001",
               hours=[{"label": "Mon–Sat", "value": "9 am – 9 pm"}], stock_pilot=True)
    owner = _owner(client, editor, p)
    soon = {"starts_on": today, "ends_on": today + timedelta(days=3)}
    db.add_all([ShopOffer(place_id=p.id, title="Rice, 5% off", status="published", **soon),
                ShopOffer(place_id=p.id, title="Waiting offer", status="draft", **soon),
                ShopItem(place_id=p.id, name="Toor dal", qty=500, unit="g", paise=8000, stock="in", confirmed_at=local_now()),
                ShopItem(place_id=p.id, name="Sugar", qty=1, unit="kg", paise=4500, stock="out", confirmed_at=local_now()),
                ShopItem(place_id=p.id, name="Old price oil", qty=1, unit="l", paise=15000, stock="in", confirmed_at=local_now() - timedelta(days=20))])
    p.owner_pending = {"phone": "9111111111"}  # not approved yet
    db.commit()
    got = client.get("/api/owner/tools", headers=owner).json()["drafts"]
    assert [d["kind"] for d in got] == ["intro", "offer", "prices"]
    intro, offer, prices = [d["text"] for d in got]
    assert "Groceries and spices." in intro["en"] and "Mon–Sat 9 am – 9 pm" in intro["en"] and "9000000001" in intro["en"]
    assert intro["te"].startswith("డ్రాఫ్ట్ స్టోర్స్") and "?from=message" in intro["te"]
    assert "Rice, 5% off" in offer["en"] and "Waiting offer" not in str(got) and "9111111111" not in str(got)
    assert "Toor dal, 500 g: ₹80" in prices["en"] and "Sugar" not in prices["en"] and "Old price oil" not in prices["en"]
    p.status = "draft"
    db.commit()
    assert client.get("/api/owner/tools", headers=owner).json()["drafts"] == []


def test_report_weeks_and_small_numbers(client, editor, db):
    p, other = _place(db, "report-stores"), _place(db, "rival-stores")
    owner = _owner(client, editor, p)
    today = local_today()
    db.add_all([PageStat(day=today, path=place_path(p), views=5), PageStat(day=today - timedelta(days=8), path=place_path(p), views=7),
                PageStat(day=today - timedelta(days=40), path=place_path(p), views=19), PageStat(day=today, path=place_path(other), views=99),
                PromoStat(kind="place", target_id=p.id, day=today, clicks=2)])
    db.commit()
    for kind in ("card", "card", "message"):
        assert client.post("/api/promo/click", json={"kind": kind, "id": p.id}).status_code == 204
    r = client.get("/api/owner/report", headers=owner).json()
    assert r["page_views"] == 12 and r["taps"] == 2 and r["card_visits"] == 2 and r["message_visits"] == 1
    assert len(r["weeks"]) == 8 and r["weeks"][-1] == {"from": str(today - timedelta(days=6)), "views": 5, "taps": 2}
    assert r["weeks"][-2]["views"] == 7 and sum(w["views"] for w in r["weeks"]) == 31
    assert r["page_views_before"] is None  # 19 views a month is too few to compare with
    db.add(PageStat(day=today - timedelta(days=41), path=place_path(p), views=1))
    db.commit()
    assert client.get("/api/owner/report", headers=owner).json()["page_views_before"] == 20


def test_old_enquiries_are_deleted(db):
    p = _place(db, "kept-stores")
    old = local_now() - timedelta(days=200)
    row = lambda name, **kw: Enquiry(place_id=p.id, name=name, phone_sealed="x", **kw)  # noqa: E731
    db.add_all([row("Old", created_at=old), row("Wedding ahead", created_at=old, event_date=local_today() + timedelta(days=20)), row("New")])
    db.commit()
    assert retention.run(db)["enquiries"] == 1
    assert set(db.scalars(select(Enquiry.name))) == {"Wedding ahead", "New"}
