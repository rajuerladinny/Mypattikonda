"""The places a family can put in its own trip: every published town's places to visit, each once."""

from app import locations
from app.models import Place
from sqlalchemy import select


def test_trip_places_are_published_and_listed_once(client, db):
    r = client.get("/api/trip-places")
    assert r.status_code == 200 and "max-age" in r.headers["cache-control"]
    rows = r.json()
    slugs = [p["slug"] for p in rows]
    assert "yaganti" in slugs and len(slugs) == len(set(slugs))
    drafts = [t for t in locations.everywhere() if t.status != "published"]
    assert not any(p["page"].startswith(f"/{t.slug}/") for p in rows for t in drafts)
    # Telugu and Kannada names never swap places.
    assert not any("\u0c80" <= c <= "\u0cff" for p in rows for c in p["te"] or "")
    assert not any("\u0c00" <= c <= "\u0c7f" for p in rows for c in p["kn"] or "")
    place = db.scalar(select(Place).where(Place.slug == "yaganti"))
    place.status = "draft"
    db.commit()
    left = {p["slug"]: p for p in client.get("/api/trip-places").json()}
    assert "yaganti" not in left or not left["yaganti"]["page"].startswith("/visit/")


def test_hours_are_sent_only_from_the_places_own_site(client, db):
    rules = [{"days": [0, 1, 2, 3, 4, 5, 6], "opens": "06:00", "closes": "20:00"}]
    place = db.scalar(select(Place).where(Place.slug == "yaganti"))
    place.opening_hours, place.travel = rules, {**(place.travel or {}), "timings_official": False}
    db.commit()
    find = lambda: next(p for p in client.get("/api/trip-places").json() if p["slug"] == "yaganti")  # noqa: E731
    assert find()["hours"] == []
    place.travel = {**place.travel, "timings_official": True}
    db.commit()
    assert find()["hours"] == rules
