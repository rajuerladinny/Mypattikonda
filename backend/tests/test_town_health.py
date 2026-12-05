"""Town health for the owner, and the two new items on Today's list."""

from datetime import timedelta

from app import locations
from app import services as svc
from app.models import Category, Place, SearchStat, VisitStat


def test_health_and_today(client, db, editor):
    today = svc.local_today()
    cat = db.query(Category).filter_by(slug="pharmacies").one()
    with locations.using("pattikonda"):
        db.add_all([VisitStat(day=today, visitors=40, returning=10), VisitStat(day=today - timedelta(days=1), visitors=60, returning=30),
                    SearchStat(day=today, query="bike repair", searches=7, results=0),
                    SearchStat(day=today, query="hospital", searches=9, results=3),
                    Place(slug="osm-draft", name_en="Draft Medicals", category=cat, status="draft"),
                    Place(slug="never-checked", name_en="Old Medicals", category=cat, status="published")])
        db.commit()
    town = next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == "pattikonda")
    h = town["health"]
    assert h["visitors"] == 100 and h["returning_pct"] == 40
    assert h["drafts"] >= 1 and h["stale"] >= 1
    assert h["missed_searches"] == [{"query": "bike repair", "searches": 7}]
    tasks = {t["key"]: t for t in client.get("/api/admin/today", headers=editor).json()["tasks"]}
    assert tasks["missed"]["count"] == 1 and tasks["drafts"]["count"] >= 1
    # Another town's numbers stay separate
    gooty = next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == "gooty")
    assert gooty["health"]["visitors"] == 0 and gooty["health"]["returning_pct"] is None and gooty["health"]["missed_searches"] == []
