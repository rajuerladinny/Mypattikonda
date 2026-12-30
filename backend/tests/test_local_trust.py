"""Regression coverage for the public city launch and neighbourhood alerts."""
from datetime import timedelta

from sqlalchemy import select

from app import auto_alerts, city_check, locations, push
from app import services as svc
from app.models import AreaPlace, Category, Location, Place, Property
from app.routers.ooru import _readiness
from tests.test_property import HOUSE_RENT, _post
from tests.test_push import BLR, FCM, KEYS


def test_rentals_require_area_and_send_once(client, db, monkeypatch):
    payload = {"endpoint": FCM, "keys": KEYS, "topics": ["rentals"]}
    assert client.post("/api/push/subscribe", headers=BLR, json=payload).status_code == 422
    payload["area"] = "whitefield"
    assert client.post("/api/push/subscribe", headers=BLR, json=payload).status_code == 204
    listing = _post(client, {**HOUSE_RENT, "town_slug": "whitefield"}, headers=BLR)
    assert listing.status_code == 201, listing.text
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda *args, **kw: sent.append((args[1], kw["area_id"])))
    with locations.using(locations.get("bengaluru")):
        now = svc.local_now().replace(hour=19, minute=0)
        home = db.get(Property, listing.json()["id"])
        home.published_at = now - timedelta(hours=2)
        db.commit()
        assert auto_alerts.send_rentals(db, now.replace(hour=17)) == 0
        assert auto_alerts.send_rentals(db, now) == 1
        assert auto_alerts.send_rentals(db, now) == 0
        assert sent == [("rentals", home.town_id)]
    assert client.post("/api/push/subscribe", headers=BLR, json={**payload, "topics": []}).status_code == 204
    with locations.using(locations.get("bengaluru")):
        home.published_at = now
        db.commit()
        assert auto_alerts.send_rentals(db, now + timedelta(days=1)) == 0


def test_published_does_not_mean_verified(db):
    row = db.scalar(select(Location).where(Location.slug == "pattikonda"))
    category = db.scalar(select(Category).where(Category.group_key == "shops"))
    def counts():
        return {c["key"]: c["have"] for c in _readiness(db, row)}

    before = counts()
    shop = Place(slug="test-market", name_en="Test Market", status="published", category_id=category.id, is_fictional=False)
    db.add(shop)
    db.commit()
    after = counts()
    assert after["published_places"] == before["published_places"] + 1
    assert after["places"] == before["places"]
    shop.verified_at = svc.local_today()
    db.commit()
    assert counts()["places"] == before["places"] + 1


def test_review_queue_is_advisory_and_ignores_missing_positions(db):
    sample = dict(area="sample", list="education", type="school", locality="North",
                  band=500, category="tuition-preschools")
    for i, name in enumerate(["Sample Media", "West Academy", "West Academy Annex", "West School"]):
        coords = {} if i in (0, 3) else {"lat": 17.5, "lon": 78.5}
        db.add(AreaPlace(ref_id=f"sample-{i}", name=name, **sample, **coords))
    db.commit()
    assert [r["reason"] for r in city_check.review_queue(db)] == ["Check category", "Possible duplicate"]
    assert not db.dirty
