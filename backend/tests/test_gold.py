"""Gold and silver rates given by the town's jewellers through their private owner link."""

from datetime import timedelta

from sqlalchemy import select

from app import locations
from app.models import Category, MetalRate, Place
from app.services import local_today


def _shop(db, slug, category="jewellers"):
    cat = db.scalar(select(Category).where(Category.slug == category))
    if not cat:
        cat = Category(slug=category, group_key="shops", name_en=category.title(), name_te="బంగారు దుకాణాలు", status="published")
        db.add(cat)
        db.flush()
    p = Place(slug=slug, category_id=cat.id, name_en=slug.replace("-", " ").title(), status="published", phone="9000000001", verified_at=local_today())
    db.add(p)
    db.commit()
    return p


def _key(client, editor, slug):
    return {"X-Owner-Key": client.post(f"/api/admin/places/{slug}/owner-link", headers=editor).json()["url"].split("#", 1)[1]}


def test_jeweller_enters_rates_and_the_page_shows_them(client, editor, db):
    _shop(db, "sri-lakshmi-jewellers")
    _shop(db, "venkatesa-jewellers")
    a, b = _key(client, editor, "sri-lakshmi-jewellers"), _key(client, editor, "venkatesa-jewellers")
    assert client.get("/api/gold-rates").json()["shops"] == []  # nothing yet: nothing shown
    assert client.get("/api/sections").json()["gold"] == 0

    assert client.get("/api/owner/metal-rates", headers=a).json() == {"jeweller": True, "today": None, "last": None}
    assert client.post("/api/owner/metal-rates", headers=a, json={"gold22": 7200, "gold24": 7850, "silver": 92000}).status_code == 200
    assert client.post("/api/owner/metal-rates", headers=b, json={"gold22": 7250, "gold24": 7900}).status_code == 200
    d = client.get("/api/gold-rates").json()
    assert d["is_today"] is True and len(d["shops"]) == 2
    assert d["range"] == {"gold22": {"min": 7200, "max": 7250}, "gold24": {"min": 7850, "max": 7900}, "silver": {"min": 92000, "max": 92000}}
    assert {s["name_en"] for s in d["shops"]} == {"Sri Lakshmi Jewellers", "Venkatesa Jewellers"}
    assert d["trend"] == [{"day": local_today().isoformat(), "gold22": 7225, "gold24": 7875, "silver": 92000}]
    assert client.get("/api/sections").json()["gold"] == 2

    # A second entry the same day replaces the first.
    client.post("/api/owner/metal-rates", headers=a, json={"gold22": 7210, "gold24": 7860, "silver": 92500})
    assert db.scalar(select(MetalRate).where(MetalRate.day == local_today()).order_by(MetalRate.gold22)).gold22 == 7210
    assert len(client.get("/api/gold-rates").json()["shops"]) == 2


def test_typing_mistakes_are_caught(client, editor, db):
    _shop(db, "sri-lakshmi-jewellers")
    a = _key(client, editor, "sri-lakshmi-jewellers")
    assert client.post("/api/owner/metal-rates", headers=a, json={}).status_code == 422
    assert client.post("/api/owner/metal-rates", headers=a, json={"gold22": 72000}).status_code == 422  # extra zero
    assert client.post("/api/owner/metal-rates", headers=a, json={"gold22": 7850, "gold24": 7200}).status_code == 422  # swapped
    assert client.post("/api/owner/metal-rates", headers=a, json={"silver": 920}).status_code == 422  # per gram, not per kg

    # A big move from yesterday's rate needs a second Save.
    shop = db.scalar(select(Place).where(Place.slug == "sri-lakshmi-jewellers"))
    db.add(MetalRate(place_id=shop.id, day=local_today() - timedelta(days=1), gold22=7200))
    db.commit()
    r = client.post("/api/owner/metal-rates", headers=a, json={"gold22": 8200})
    assert r.status_code == 409 and "Save again" in r.json()["detail"]
    assert client.post("/api/owner/metal-rates", headers=a, json={"gold22": 8200, "confirm": True}).status_code == 200
    assert client.get("/api/owner/metal-rates", headers=a).json()["last"]["gold22"] == 7200


def test_only_jewellers_and_only_fresh_rates(client, editor, db):
    _shop(db, "ravi-kirana", category="kirana")
    k = _key(client, editor, "ravi-kirana")
    assert client.get("/api/owner/metal-rates", headers=k).json() == {"jeweller": False}
    assert client.post("/api/owner/metal-rates", headers=k, json={"gold22": 7200}).status_code == 403
    assert client.post("/api/owner/metal-rates", json={"gold22": 7200}).status_code == 401

    shop = _shop(db, "old-jewellers")
    db.add(MetalRate(place_id=shop.id, day=local_today() - timedelta(days=5), gold22=7000))
    db.commit()
    d = client.get("/api/gold-rates").json()
    assert d["shops"] == [] and d["day"] is None  # five days old: not shown as current
    assert len(d["trend"]) == 1  # but still part of the trend

    with locations.using("gooty"):  # another town sees none of it
        assert client.get("/api/gold-rates", headers={"X-Location": "gooty"}).json()["trend"] == []
