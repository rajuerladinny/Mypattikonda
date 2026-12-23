"""M24, part 4: do people come back? Full weeks before and after, no answer from thin numbers, alert taps per town."""

from datetime import date, timedelta

from app import come_back, locations
from app.models import Arrival, PageStat, VisitStat

START = come_back.STARTED


def _weeks(db, share_before, share_after, before=5, after=3, visits=30):
    """`visits` a day; the given share of them came back."""
    for i in range(-7 * before, 7 * after):
        day = START + timedelta(days=i)
        db.add(VisitStat(day=day, visitors=visits, returning=round(visits * (share_before if i < 0 else share_after))))
    db.commit()


def _report(db, monkeypatch, today):
    monkeypatch.setattr(come_back.svc, "local_today", lambda: today)
    return come_back.report(db)


def test_full_weeks_are_compared_once_there_are_two(db, monkeypatch):
    with locations.using("pattikonda"):
        _weeks(db, 0.2, 0.4)
        early = _report(db, monkeypatch, START + timedelta(days=13))
        assert (early["answer"], early["after_weeks"], early["answer_from"]) == ("wait", 1, "2027-01-11")
        r = _report(db, monkeypatch, START + timedelta(days=16))
        assert (r["answer"], r["before_pct"], r["after_pct"]) == ("more", 20, 40)
        assert (r["before_weeks"], r["after_weeks"]) == (4, 2)  # the week the change came in is on neither side
        assert r["weeks"][0]["start"] == "2027-01-11" and len(r["weeks"]) == 8


def test_no_answer_from_chance_thin_numbers_or_nothing_before(client, db):
    side = lambda visits, back, weeks: [(visits, back)] * weeks  # noqa: E731
    v = come_back.verdict
    assert v(side(500, 100, 4), side(500, 105, 2))["answer"] == "same"
    assert v(side(500, 200, 4), side(500, 100, 2))["answer"] == "fewer"
    assert v(side(20, 2, 4), side(20, 15, 2))["answer"] == "few"
    assert v(side(500, 100, 1), side(500, 300, 3))["answer"] == "no_before"
    assert v(side(500, 0, 4), side(500, 0, 2))["answer"] == "same"
    with locations.using("gooty"):
        r = come_back.report(db)
        assert r["weeks"] == [] and r["answer"] == "no_before" and r["phones"] == 0


def test_a_week_counting_began_in_is_not_a_full_week(db, monkeypatch):
    with locations.using("pattikonda"):
        db.add(VisitStat(day=date(2026, 12, 9), visitors=500, returning=1))  # a Wednesday
        db.commit()
        r = _report(db, monkeypatch, date(2026, 12, 23))
        assert r["before_weeks"] == 1 and [w["start"] for w in r["weeks"]] == ["2026-12-21", "2026-12-14", "2026-12-07"]


def test_alert_taps_and_sends_are_counted_for_the_alerts_own_town(client, db, editor):
    for url in ("/bengaluru/this-week", "/bengaluru/this-week?x=1", "/bengaluru/today", "/this-week", "/bengaluru/admin", "/nonsense"):
        assert client.post("/api/stats/alert", json={"url": url}).status_code == 204
    h = {"X-Location": "bengaluru"}
    client.post("/api/share", json={"card": "week"}, headers=h)
    client.post("/api/stats/view", json={"path": "/this-week"}, headers=h)
    assert client.get("/api/admin/come-back").status_code == 401
    with locations.using("bengaluru"):
        assert {(a.path, a.people) for a in db.query(Arrival)} == {("/this-week", 2), ("/today", 1)}
        db.add(VisitStat(day=come_back.svc.local_today(), visitors=4, returning=1))
        db.commit()
    week = client.get("/api/admin/come-back", headers={**editor, **h}).json()["weeks"][0]
    assert {k: week[k] for k in ("visits", "came_back", "page", "sent_on", "message_taps", "alert_taps")} == {
        "visits": 4, "came_back": 1, "page": 1, "sent_on": 1, "message_taps": 2, "alert_taps": 3}
    with locations.using("pattikonda"):
        assert [(a.path, a.people) for a in db.query(Arrival)] == [("/this-week", 1)]
        assert db.query(PageStat).count() == 0  # the page itself counts its view when it opens


def test_alert_taps_stay_out_of_how_people_arrive(client, db, editor):
    client.post("/api/stats/alert", json={"url": "/today"})
    client.post("/api/stats/view", json={"path": "/today", "source": "google"})
    towns = client.get("/api/admin/found", headers=editor).json()["towns"]
    assert next(t for t in towns if t["slug"] == "pattikonda")["people"] == {"google": 1}
