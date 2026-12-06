"""The footer's quick tiles: each town's most opened sections, from the page-view counts."""

from datetime import timedelta

from app import locations
from app import services as svc
from app.models import PageStat


def test_most_opened_sections_per_town(client, db):
    today = svc.local_today()
    db.add_all([PageStat(day=today, path="/buses/pattikonda-to-kurnool", views=30), PageStat(day=today, path="/buses", views=5),
                PageStat(day=today, path="/weather", views=20), PageStat(day=today, path="/", views=500),
                PageStat(day=today - timedelta(days=40), path="/doctors", views=999)])  # too old
    db.commit()
    with locations.using("gooty"):
        db.add(PageStat(day=today, path="/temples", views=50))
        db.commit()
    r = client.get("/api/site/popular-pages")
    assert "max-age" in r.headers["cache-control"]
    assert r.json() == {"pages": [{"path": "/buses", "views": 35}, {"path": "/weather", "views": 20}], "total": 55}
    assert client.get("/api/site/popular-pages", headers={"X-Location": "gooty"}).json()["pages"] == [{"path": "/temples", "views": 50}]
