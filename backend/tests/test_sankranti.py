"""The Sankranti page: the muggulu contest opens by itself for its week in every town, an admin can still switch it
off, and the photos stay on the page after the week."""

from datetime import date, timedelta
from pathlib import Path

import pytest

from app import sankranti
from app.models import ContestEntry, ContestVote
from app.routers import contest
from app.routers.pages import section_paths

from .test_contest import _send

MONDAY = date(2027, 1, 11)


@pytest.fixture
def day(monkeypatch):
    monkeypatch.setattr(sankranti, "WEEK", MONDAY)

    def go(d: date):
        monkeypatch.setattr(contest.svc, "local_today", lambda: d)
    return go


def test_dates_are_the_same_on_the_page_and_the_server():
    page = (Path(__file__).parents[2] / "frontend/src/pages/sankranti/days.ts").read_text()
    for d in (*sankranti.DAYS.values(), MONDAY, MONDAY + timedelta(days=6)):
        assert f'"{d.isoformat()}"' in page


def test_opens_by_itself_for_one_week_in_every_town(client, day):
    towns = ({}, {"X-Location": "bengaluru"})
    for d, on in ((MONDAY - timedelta(days=1), False), (MONDAY, True), (MONDAY + timedelta(days=6), True), (MONDAY + timedelta(days=7), False)):
        day(d)
        for town in towns:
            c = client.get("/api/contest", headers=town).json()
            assert c["enabled"] is on and client.get("/api/sankranti", headers=town).json()["contest"]["open"] is on
            assert not on or c["theme"]["en"] == "Sankranti muggulu"


def test_an_admin_can_switch_it_off_that_week(client, day, editor):
    day(MONDAY)
    assert client.put("/api/admin/contest", json={"on": False}, headers=editor).json()["on"] is False
    assert client.get("/api/contest").json() == {"enabled": False}
    assert client.get("/api/contest", headers={"X-Location": "bengaluru"}).json()["enabled"] is True
    assert client.put("/api/admin/contest", json={"on": True}, headers=editor).json()["on"] is True


def test_photos_wait_for_an_editor_and_stay_after_the_week(client, db, day):
    day(MONDAY)
    assert _send(client).status_code == 201
    assert client.get("/api/sankranti").json()["contest"]["photos"] == []
    first = db.query(ContestEntry).one()
    first.status = "approved"
    db.add(ContestEntry(week=MONDAY, name="Sita", storage_key="x", variants=[], width=8, height=6, sender_hash="s", status="approved"))
    db.add(ContestVote(week=MONDAY, entry_id=first.id, voter_hash="v", ip_hash="i"))
    db.commit()
    assert client.get("/api/sankranti").json()["contest"]["winner"] is None  # voting is still open
    day(MONDAY + timedelta(days=7))
    c = client.get("/api/sankranti").json()["contest"]
    assert c["open"] is False and c["count"] == 2 and c["photos"][0]["id"] == c["winner"]["id"] == first.id
    day(MONDAY + timedelta(weeks=contest.KEEP_WEEKS + 1))
    assert [p["id"] for p in client.get("/api/sankranti").json()["contest"]["photos"]] == [first.id]


def test_listed_until_the_end_of_january(db, day):
    day(date(2027, 1, 31))
    assert "sankranti" in section_paths(db)
    day(date(2027, 2, 1))
    assert "sankranti" not in section_paths(db)
