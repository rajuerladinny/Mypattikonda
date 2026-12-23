"""The last dates we read from official pages: added once, as drafts, in the right language for each town."""

from datetime import date

from sqlalchemy import select

from app import last_dates
from app.models import Deadline, SiteSetting
from app.routers.deadlines import official

READ_ON = date(2026, 12, 23)


def _fresh(db, today=READ_ON):
    """Start again as if on the day the pages were read (the test database may already have the rows)."""
    for d in db.scalars(select(Deadline).execution_options(all_locations=True)):
        db.delete(d)
    if mark := db.get(SiteSetting, last_dates.MARK):
        db.delete(mark)
    db.commit()
    return last_dates.seed(db, today)


def _rows(db):
    return db.scalars(select(Deadline).execution_options(all_locations=True)).all()


def test_every_row_has_an_official_page_and_both_languages():
    assert len({r[0] for r in last_dates.ROWS}) == len(last_dates.ROWS)
    for key, _, opens, last, url, title, body, state in last_dates.ROWS:
        assert official(url), key
        assert title[0] and title[1] and body[0] and body[1], key
        assert state or (title[2] and body[2]), f"{key} shows in Bengaluru, so it needs Kannada"
        assert not opens or opens <= last, key


def test_added_once_as_drafts_that_nobody_sees(client, db):
    assert _fresh(db) == len(last_dates.ROWS)
    rows = _rows(db)
    assert len(rows) == len(last_dates.ROWS) and all(d.status == "draft" and d.checked_on is None for d in rows)
    for town in ("pattikonda", "kurnool", "bengaluru"):
        assert client.get("/api/deadlines", headers={"X-Location": town}).json() == []
    db.delete(rows[0])  # an editor removed one: it must not come back at the next start
    db.commit()
    assert last_dates.seed(db, READ_ON) == 0 and len(_rows(db)) == len(last_dates.ROWS) - 1


def test_a_date_already_past_is_never_added(db):
    _fresh(db, date(2027, 1, 12))
    assert sorted(d.last_day for d in _rows(db)) == [date(2027, 1, 15), date(2027, 2, 3)]


def test_each_town_reads_its_own_language(client, editor, db, monkeypatch):
    from app import services

    monkeypatch.setattr(services, "local_today", lambda: READ_ON)
    _fresh(db)
    for d in _rows(db):
        r = client.post(f"/api/admin/deadlines/{d.id}/status/published", headers=editor)
        assert r.status_code == 200, r.text
    here = {t: client.get("/api/deadlines", headers={"X-Location": t}).json() for t in ("kurnool", "bengaluru")}
    assert len(here["kurnool"]) == len(last_dates.ROWS)
    assert len(here["bengaluru"]) == len(last_dates.ROWS) - 1  # not Andhra Pradesh's research test
    telugu = lambda s: any("\u0c00" <= c <= "\u0c7f" for c in s)  # noqa: E731
    kannada = lambda s: any("\u0c80" <= c <= "\u0cff" for c in s)  # noqa: E731
    assert all(telugu(x["title_te"] + x["body_te"]) for x in here["kurnool"])
    assert all(kannada(x["title_te"]) and not telugu(x["title_te"] + x["body_te"]) for x in here["bengaluru"])
