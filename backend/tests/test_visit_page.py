"""The first lines of a temple's or sight's page (visit_page.py)."""

import re

import pytest
from app import visit_page
from app.models import Place
from app.titles import ROOM, width
from app.visit_te import SUMMARY
from sqlalchemy import select

from tests.test_seo import site  # noqa: F401

ALL = list(range(7))


def _place(db, slug):
    return db.scalar(select(Place).where(Place.slug == slug))


def _head(client, path):
    page = client.get(path).text
    return re.search(r"<title>(.*?)</title>", page).group(1), re.search(r'<meta name="description" content="([^"]*)"', page).group(1), \
        re.search(r'<div id="root">(.*)</div>', page, re.S).group(1)


def test_a_temples_own_hours_are_in_the_title_and_the_first_line(client, db, site):  # noqa: F811
    title, description, body = _head(client, "/visit/mantralayam")
    assert title.startswith("Mantralayam temple timings: 6 am–2 pm, 4–8:30 pm")
    assert "Darshan every day 6 am to 2 pm and 4 pm to 8:30 pm" in description and "About 70 km by road from Pattikonda." in description
    assert "Every day 6 am to 2 pm and 4 pm to 8:30 pm" in body and "Mon, Tue" not in body
    assert "/visit/trips/" in body and "Where to go next" in body and "by road in all)" in body


def test_hours_from_travel_guides_stay_out_of_the_title(client, db, site):  # noqa: F811
    title, description, body = _head(client, "/visit/urukunda-eranna-swamy")
    assert title.startswith("Urukunda Eranna Swamy Temple: timings and phone") and " am" not in title
    assert "not confirmed by the temple, so call 94910 00738 before you go" in description
    assert not visit_page.sure(_place(db, "yaganti")) and visit_page.sure(_place(db, "gooty-fort"))
    assert client.get("/api/places/yaganti").json()["open_status"] is None and client.get("/api/places/gooty-fort").json()["open_status"]
    assert "call" not in visit_page.hours_line(_place(db, "yaganti"), "en")  # it has no number


def test_a_page_without_hours_promises_none(client, db, site):  # noqa: F811
    place = _place(db, "tadipatri-bugga-ramalingeswara")
    assert visit_page.title(place, "en") is None and visit_page.hours_line(place, "en") == ""
    assert "timings" not in _head(client, f"/visit/{place.slug}")[0]


def test_telugu_summary_only_while_the_english_is_the_one_it_translates(client, db, site):  # noqa: F811
    place = _place(db, "mantralayam")
    te = SUMMARY["mantralayam"][1]
    assert te in _head(client, "/visit/mantralayam?lang=te")[1]
    assert client.get("/api/places/mantralayam").json()["summary_te"] == te
    place.summary = "An editor's new words about this place."
    db.commit()
    assert client.get("/api/places/mantralayam").json()["summary_te"] is None


@pytest.mark.parametrize("rules,lang,text", [
    ([{"days": ALL, "opens": "06:00", "closes": "11:00"}], "te", "ప్రతి రోజూ ఉదయం 6 – 11"),
    ([{"days": [1, 2, 3, 4, 5, 6], "opens": "14:00", "closes": "21:00"}], "en", "Tuesday to Sunday 2 pm to 9 pm"),
    ([{"days": [0, 2], "opens": "09:00", "closes": "12:30"}], "en", "Monday and Wednesday 9 am to 12:30 pm"),
    ([], "en", "")])
def test_hours_in_plain_words(rules, lang, text):
    assert visit_page.hours_text(rules, lang) == text


def test_titles_fit_and_short_names_are_the_ones_people_use(db):
    from app import locations

    seen = {}
    for town in locations.everywhere():
        with locations.using(town):
            for p in db.scalars(select(Place)):
                if p.category.group_key == "visit" and (t := visit_page.title(p, "en")):
                    assert width(t) <= ROOM, t
                    seen[p.slug] = t
    assert seen["simhachalam"] == "Simhachalam temple timings: 7 am–4 pm, 6–9 pm"
    assert seen["visakhapatnam-zoo"] == "Vizag Zoo timings: 9 am–5 pm, closed Monday"
