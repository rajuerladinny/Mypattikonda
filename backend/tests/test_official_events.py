"""Events read from the organisers' own pages: added once, as drafts, in the towns they are near."""

from datetime import date, datetime

from sqlalchemy import select

from app import locations, official_events
from app import services as svc
from app.models import Event, SiteSetting
from app.routers.digest import build, headline

READ_ON = date(2026, 12, 23)


def _rows(db):
    return db.scalars(select(Event).where(Event.source.like("https://%")).execution_options(all_locations=True)).all()


def _fresh(db, today=READ_ON):
    for e in _rows(db):
        db.delete(e)
    if mark := db.get(SiteSetting, official_events.MARK):
        db.delete(mark)
    db.commit()
    return official_events.seed(db, today)


def test_every_row_is_complete():
    assert len({r[0] for r in official_events.ROWS}) == len(official_events.ROWS)
    for key, towns, _, first, last, hours, page, venue, title, body in official_events.ROWS:
        assert towns and all(locations.get(t) for t in towns), key
        assert page.startswith("https://") and venue and first <= last and (hours is None or hours[0] < hours[1]), key
        assert all(title) and all(body) and max(map(len, title)) <= 200, key


def test_added_once_as_drafts(client, editor, db):
    want = sum(len(r[1]) for r in official_events.ROWS)
    assert _fresh(db) == want and len(_rows(db)) == want
    assert all(e.status == "draft" for e in _rows(db))
    here = {"X-Location": "bengaluru"}
    assert client.get("/api/events?days=180", headers=here).json() == []
    row = next(e for e in client.get("/api/admin/events", headers={**editor, **here}).json() if "Aero" in e["title_en"])
    assert row["source"].startswith("https://www.pib.gov.in/") and row["description_te"] and row["all_day"]
    street = next(e for e in _rows(db) if "Rasthe" in e.title_en)
    assert f"{street.starts_at.astimezone(svc.local_now().tzinfo):%d %H:%M}" == "23 12:30" and not street.all_day
    db.delete(next(e for e in _rows(db)))  # an editor removed one: it stays away
    db.commit()
    assert official_events.seed(db, READ_ON) == 0 and len(_rows(db)) == want - 1


def test_one_already_over_is_never_added(db):
    assert _fresh(db, date(2030, 1, 1)) == 0 and not _rows(db)


def test_an_event_of_several_days_reads_right(client, db, monkeypatch):
    now = datetime.combine(date(2027, 2, 7), datetime.min.time(), svc.local_now().tzinfo).replace(hour=18)
    monkeypatch.setattr(svc, "local_now", lambda: now)
    monkeypatch.setattr(svc, "local_today", lambda: now.date())
    _fresh(db)
    with locations.using("bengaluru"):
        e = db.scalar(select(Event).where(Event.title_en.like("Aero India%")))
        e.status = "published"
        db.commit()
        assert "Mon 8 – Fri 12 Feb: Aero India" in build(db, date(2027, 2, 8))["en"]
        assert "Mon 8 – Fri 12 Feb: Aero India" in headline(db, date(2027, 2, 8))[0]
        e.ends_at = e.ends_at.replace(day=18)
        db.commit()
        assert "until Thu 18 Feb: Aero India" in build(db, date(2027, 2, 15))["en"]
        assert headline(db, date(2027, 2, 15)) is None  # already on: no second message about it
    seen = client.get("/api/events", headers={"X-Location": "bengaluru"}).json()
    assert [x["source_url"][:23] for x in seen] == ["https://www.pib.gov.in/"]
