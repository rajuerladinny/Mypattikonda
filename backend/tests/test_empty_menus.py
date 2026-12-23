"""Menus leave out pages with nothing on them (GET /api/sections), and the link comes back with the first entry."""

from datetime import date, timedelta

import pytest

from app import page_facts
from app.models import Deadline, Holiday, Notice
from app.services import local_now, local_today

KNL = {"X-Location": "kurnool"}


def _sections(client, headers=None):
    return client.get("/api/sections", headers=headers or {}).json()


@pytest.mark.parametrize("key,row", [
    ("deadlines", lambda: Deadline(kind="scheme", title_en="A scheme", last_day=local_today() + timedelta(days=5), source_url="https://ap.gov.in/x")),
    ("holidays", lambda: Holiday(day=date(local_today().year, 12, 31), name_en="A holiday", kind="public", source="G.O. 1")),
    ("notices", lambda: Notice(kind="general", title_en="A notice", starts_at=local_now())),
])
def test_a_page_joins_the_menu_with_its_first_published_entry(client, db, key, row):
    assert _sections(client)[key] == 0
    r = row()
    r.status = "draft"
    db.add(r)
    db.commit()
    assert _sections(client)[key] == 0  # a draft is not something to show
    r.status = "published"
    db.commit()
    assert _sections(client)[key] == 1


def test_ended_entries_take_the_page_out_again(client, db):
    now = local_now()
    db.add_all([Notice(kind="general", title_en="Over", starts_at=now - timedelta(days=2), ends_at=now - timedelta(days=1), status="published"),
                Deadline(kind="scheme", title_en="Closed", last_day=local_today() - timedelta(days=2), source_url="https://ap.gov.in/x", status="published"),
                Holiday(day=date(local_today().year - 1, 12, 25), name_en="Last year", kind="public", source="G.O. 1", status="published")])
    db.commit()
    s = _sections(client)
    assert (s["notices"], s["deadlines"], s["holidays"]) == (0, 0, 0)


def test_one_town_does_not_fill_another_towns_menu(client, db):
    db.add(Notice(kind="general", title_en="Pattikonda only", starts_at=local_now(), status="published"))
    db.commit()
    assert _sections(client)["notices"] == 1
    assert _sections(client, KNL)["notices"] == 0


def test_the_menus_and_the_sitemap_agree(client, db):
    s, quiet = _sections(client), page_facts.unlisted(db)
    for page, has in page_facts.filled(db).items():
        assert s[page.replace("-", "_")] == int(has), page
        if page not in page_facts.IN_SITEMAP_ANYWAY:
            assert (page in quiet) == (not has), page
