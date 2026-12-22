"""The temple trip planner: only checked facts, and a festival notice that ends on time in India."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

from sqlalchemy import select

from app import seed, services as svc
from app import visit_content as VC
from app import weather
from app.db import SessionLocal
from app.hours import parse_spec
from app.models import Place
from app.routers import temple_plan as tp

IST = ZoneInfo("Asia/Kolkata")


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    monkeypatch.setattr(weather, "point_forecast", lambda db, lat, lng: None)


def test_every_temple_answers_with_its_source(client):
    for slug in tp.TEMPLES:
        d = client.get(f"/api/temple-plan/{slug}").json()
        assert d["km"] > 0 and d["official"].startswith("https://") and d["weather"] is None
        assert set(d["name"]) == {"en", "te", "kn"} and all(d["name"].values())
        if slug == "tirumala":
            assert d["timings"] is None and d["page"] == "/tirumala"  # depends on the ticket: never a made-up hour
        elif slug in ("kanipakam", "srikalahasti"):
            assert d["timings"] is None  # no current official hours, and the guides disagree
        else:
            assert d["timings"]["rules"] and d["timings"]["source"] and d["timings"]["checked"]
    assert client.get("/api/temple-plan/mantralayam").json()["timings"]["official"] is True
    assert client.get("/api/temple-plan/yaganti").json()["rooms"] is None  # no official booking site known
    assert client.get("/api/temple-plan/elsewhere").status_code == 404


def test_distance_and_facts_from_another_town(client):
    near = client.get("/api/temple-plan/mantralayam").json()["km"]
    far = client.get("/api/temple-plan/mantralayam", headers={"X-Location": "bengaluru"}).json()
    assert far["km"] > near + 100 and far["timings"]["rules"]


def test_hours_say_whose_page_they_come_from(client):
    hours = {s: client.get(f"/api/temple-plan/{s}").json()["timings"] for s in ("ahobilam", "arunachalam", "lepakshi", "mahanandi")}
    assert [(t["official"], t["tourism"]) for t in hours.values()] == [(True, False), (True, False), (False, True), (False, False)]
    assert "tms.ap.gov.in" in hours["ahobilam"]["url"] and len(hours["ahobilam"]["rows"]) == 3


def test_a_better_source_replaces_the_old_one_but_never_an_editors_hours(client):
    old = VC.TIMINGS["ahobilam"]["replaces"]
    with SessionLocal() as db:
        p = db.scalar(select(Place).where(Place.slug == "ahobilam"))
        kept, travel = p.opening_hours, p.travel
        try:
            for rules, changes in ((kept, True), (parse_spec("Daily 08:00-12:00"), False)):
                p.opening_hours, p.travel = rules, {**travel, "timings_source": {"title": "Guide", "url": old}, "timings_official": False}
                seed._seed_timings(db)
                assert p.opening_hours == rules and p.travel["timings_official"] is changes
                assert (p.travel["timings_source"]["url"] != old) is changes
        finally:
            db.rollback()


def test_a_festival_ends_at_midnight_in_india(client, monkeypatch):
    t = tp.TEMPLES["tirumala"]
    assert [w["last"] for w in tp.open_windows(t, date(2026, 12, 29))] == [date(2026, 12, 29)]
    assert tp.open_windows(t, date(2026, 12, 30)) == []
    for minute, shown in ((datetime(2026, 12, 29, 23, 59, tzinfo=IST), 1), (datetime(2026, 12, 30, 0, 0, tzinfo=IST), 0)):
        monkeypatch.setattr(svc, "local_now", lambda at=minute: at)
        assert len(client.get("/api/temple-plan/tirumala").json()["windows"]) == shown


def test_past_forecast_days_are_left_out(client, monkeypatch):
    today = svc.local_today().isoformat()
    monkeypatch.setattr(weather, "point_forecast", lambda db, lat, lng: {"stale": False, "days": [{"date": "2020-01-01"}, {"date": today}]})
    w = client.get("/api/temple-plan/srisailam").json()["weather"]
    assert [d["date"] for d in w["days"]] == [today] and "MET Norway" in w["attribution"]
