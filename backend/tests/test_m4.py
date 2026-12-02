"""Milestone 4: weddings (hall calendar, enquiries), farm hire and labour posts, farmer corner."""

from datetime import timedelta

from sqlalchemy import select

from app.models import Category, Enquiry, Place, SiteSetting
from app.routers.m4 import advice
from app.services import local_today


def _hall(db):
    cat = db.scalar(select(Category).where(Category.slug == "function-halls"))
    if not cat:
        cat = Category(slug="function-halls", group_key="shops", name_en="Function halls", name_te="ఫంక్షన్ హాళ్లు", status="published")
        db.add(cat)
        db.flush()
    p = Place(slug="sri-rama-kalyana-mandapam", category_id=cat.id, name_en="Sri Rama Kalyana Mandapam", status="published",
              phone="9000000001", verified_at=local_today())
    db.add(p)
    db.commit()
    return p


def test_hall_calendar_owner_and_public(client, editor, db):
    hall = _hall(db)
    key = client.post(f"/api/admin/places/{hall.slug}/owner-link", headers=editor).json()["url"].split("#", 1)[1]
    owner = {"X-Owner-Key": key}
    d1, d2 = local_today() + timedelta(days=10), local_today() + timedelta(days=11)
    assert client.post("/api/owner/calendar", headers=owner, json={"day": str(d1), "status": "booked"}).status_code == 200
    client.post("/api/owner/calendar", headers=owner, json={"day": str(d2), "status": "tentative"})
    client.post("/api/owner/calendar", headers=owner, json={"day": str(d2), "status": "booked"})  # change of mind
    days = client.get(f"/api/halls/{hall.slug}/calendar").json()["days"]
    assert days == [{"day": str(d1), "status": "booked"}, {"day": str(d2), "status": "booked"}]
    client.post("/api/owner/calendar", headers=owner, json={"day": str(d1), "status": None})  # free again
    assert len(client.get(f"/api/halls/{hall.slug}/calendar").json()["days"]) == 1
    past = client.post("/api/owner/calendar", headers=owner, json={"day": str(local_today() - timedelta(days=1)), "status": "booked"})
    assert past.status_code == 422
    halls = client.get("/api/weddings").json()["groups"][0]
    assert halls["slug"] == "function-halls" and hall.slug in [p["slug"] for p in halls["places"]]


def test_enquiry_phone_sealed_and_visible_to_owner_and_editors(client, editor, db):
    hall = _hall(db)
    body = {"name": "Suresh", "phone": "98480 22222", "event_date": str(local_today() + timedelta(days=40)), "guests": 400,
            "message": "Is 14 Feb free?"}
    assert client.post(f"/api/places/{hall.slug}/enquiry", json={**body, "phone": "12"}).status_code == 422
    r = client.post(f"/api/places/{hall.slug}/enquiry", json=body)
    assert r.status_code == 201 and r.json()["direct"] is False
    row = db.scalar(select(Enquiry))
    assert "9848022222" not in row.phone_sealed  # stored encrypted
    # No private link yet: editors must pass it on.
    assert any(t["key"] == "enquiries" and t["count"] == 1 for t in client.get("/api/admin/today", headers=editor).json()["tasks"])
    adm = client.get("/api/admin/enquiries", headers=editor).json()[0]
    assert adm["phone"] == "9848022222" and adm["place"]["has_owner_link"] is False
    key = client.post(f"/api/admin/places/{hall.slug}/owner-link", headers=editor).json()["url"].split("#", 1)[1]
    mine = client.get("/api/owner/enquiries", headers={"X-Owner-Key": key}).json()["enquiries"]
    assert mine[0]["name"] == "Suresh" and mine[0]["guests"] == 400
    assert client.get("/api/admin/enquiries?status_filter=seen", headers=editor).json()[0]["id"] == adm["id"]
    # Only wedding services take enquiries.
    other = db.scalar(select(Place).join(Place.category).where(Place.status == "published", Category.slug.not_in(["function-halls"])))
    assert client.post(f"/api/places/{other.slug}/enquiry", json=body).status_code == 404


def test_farm_hire_and_work_posts(client, editor):
    base = {"title": "Tractor with rotavator", "description": "Available in Pattikonda and nearby villages.", "contact_name": "Ramesh",
            "contact_phone": "9848033333", "agree": True, "price_rupees": 1200, "price_unit": "hour", "area": "Pattikonda"}
    assert client.post("/api/board", json={**base, "kind": "hire"}).status_code == 422  # needs the machine
    assert client.post("/api/board", json={**base, "kind": "hire", "subtype": "tractor"}).status_code == 201
    assert client.post("/api/board", json={**base, "kind": "work", "subtype": "needed", "title": "10 workers for groundnut harvest",
                                           "price_unit": "day", "price_rupees": 450}).status_code == 201
    for row in client.get("/api/admin/board", headers=editor).json():
        client.post(f"/api/admin/board/{row['id']}/status/published", headers=editor)
    hires = client.get("/api/board?kind=hire&subtype=tractor").json()
    assert hires[0]["price_unit"] == "hour" and hires[0]["price_rupees"] == 1200
    assert client.get("/api/board?kind=work").json()[0]["subtype"] == "needed"
    assert client.get("/api/sections").json()["farm_hire"] == 2


def test_farm_advice_rules():
    dry_hot = {"current": {"wind_kmh": 5}, "days": [{"rain_mm": 0, "rain_prob": 5, "max_c": 39, "min_c": 24} for _ in range(7)]}
    keys = {(a["key"], a["level"]) for a in advice(dry_hot)}
    assert ("spray", "go") in keys and ("heat", "wait") in keys and ("sowing", "wait") in keys
    rainy = {"current": {"wind_kmh": 5}, "days": [{"rain_mm": 12, "rain_prob": 80, "max_c": 30, "min_c": 22} for _ in range(3)]}
    keys = {(a["key"], a["level"]) for a in advice(rainy)}
    assert ("spray", "stop") in keys and ("harvest", "wait") in keys and ("sowing", "go") in keys
    windy = {"current": {"wind_kmh": 22}, "days": [{"rain_mm": 0, "rain_prob": 0, "max_c": 30, "min_c": 14}]}
    keys = {(a["key"], a["level"]) for a in advice(windy)}
    assert ("spray", "wait") in keys and ("cold", "wait") in keys
    assert advice(None) == []


def test_farmer_corner_info(client, editor, writer, db):
    db.merge(SiteSetting(key="weather_cache@pattikonda", value={"current": {"wind_kmh": 4}, "days": [{"date": str(local_today()), "rain_mm": 0, "rain_prob": 0, "max_c": 31, "min_c": 20}]}))
    db.commit()
    d = client.get("/api/farmers").json()
    assert d["advice"][0]["key"] == "spray" and any(m["crop_en"] == "Groundnut" for m in d["msp"])
    body = {"season": "Rabi 2026-27", "source_url": "https://pib.gov.in", "msp": [{"crop_en": "Bengal gram", "crop_te": "శనగ", "price": 6000}],
            "procurement": [{"title_en": "Groundnut procurement centre open", "place": "Market yard", "starts_on": str(local_today()),
                             "ends_on": str(local_today() + timedelta(days=30))},
                            {"title_en": "Old centre", "ends_on": str(local_today() - timedelta(days=1))}]}
    assert client.put("/api/admin/farmers", json=body).status_code == 401
    assert client.put("/api/admin/farmers", headers=writer, json=body).status_code == 200
    d = client.get("/api/farmers").json()
    assert d["season"] == "Rabi 2026-27" and d["msp"][0]["price"] == 6000
    assert [p["title_en"] for p in d["procurement"]] == ["Groundnut procurement centre open"]  # ended ones hidden
