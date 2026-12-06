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
    d = r.json()
    assert (d["pages"], d["total"]) == ([{"path": "/buses", "views": 35}, {"path": "/weather", "views": 20}], 55)
    assert client.get("/api/site/popular-pages", headers={"X-Location": "gooty"}).json()["pages"] == [{"path": "/temples", "views": 50}]


def test_quiet_sections_only_once_a_town_has_enough_visits(client, db):
    today = svc.local_today()
    db.add_all([PageStat(day=today, path="/buses", views=300), PageStat(day=today, path="/market-prices", views=150)])
    db.commit()
    assert client.get("/api/site/popular-pages").json()["quiet"] == []  # 450 views: too few to tell

    db.add_all([PageStat(day=today, path="/weather", views=100), PageStat(day=today, path="/jobs", views=1)])
    db.commit()
    quiet = client.get("/api/site/popular-pages").json()["quiet"]
    assert "/jobs" in quiet and "/temples" in quiet  # 1 view, and none, out of 551
    assert "/buses" not in quiet and "/weather" not in quiet
    assert "/emergency" not in quiet and "/privacy" not in quiet  # never stepped back


def test_usage_report_for_editors(client, db, editor):
    today = svc.local_today()
    db.add_all([PageStat(day=today, path="/buses", views=80), PageStat(day=today, path="/market-prices", views=15),
                PageStat(day=today, path="/weather", views=5)])
    db.commit()
    assert client.get("/api/admin/usage").status_code == 401
    d = client.get("/api/admin/usage", headers=editor).json()
    assert d["total"] == 100 and d["enough"] is False and d["quiet"] == []
    assert d["pages"][0] == {"path": "/buses", "views": 80, "share": 0.8}
    assert d["core"] == 1  # buses alone carry 80% of visits
