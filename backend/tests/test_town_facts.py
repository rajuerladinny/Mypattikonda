"""The town in a few facts, for people who search only its name (app/town_facts.py)."""

import html
import re

import pytest
from sqlalchemy import update

from app import locations, town_data, town_facts
from app.models import Location, SiteSetting
from app.titles import ROOM, width
from tests.test_seo import site  # noqa: F401


@pytest.fixture
def guntakal(db, site):  # noqa: F811
    db.execute(update(Location).where(Location.slug.in_(["guntakal", "gooty"])).values(status="published"))
    db.commit()
    locations.refresh(db)
    town_data.seed(db)
    db.commit()


def test_each_town_answers_its_own_name(client, guntakal):
    for path, name, pin, other in (("", "Pattikonda", "518380", "Guntakal"), ("/guntakal", "Guntakal", "515801", "Pattikonda")):
        home = client.get(path + "/").text
        assert re.search(rf"<title>{name} \(", home) and pin in home and f"{name} at a glance" in home
        assert "Road distances from " + name in home and f'"sameAs": ["https://en.wikipedia.org/wiki/{name}"]' in home.replace('":[', '": [')
        about = client.get(path + "/about").text
        assert f"<title>About {name}" in about and "Census of India 2011" in about  # says where the facts come from
        assert html.unescape(re.search(r'description" content="(.*?)"', about).group(1)).startswith(name) and other in home
    te = client.get("/guntakal/about?lang=te").text
    assert "గుంతకల్లు ఒక్క చూపులో" in te and "1956" in te


ALL = ("adoni", "gooty", "kurnool", "anantapur", "vijayawada", "visakhapatnam", "bengaluru")


@pytest.fixture
def every_town(db, site):  # noqa: F811
    db.execute(update(Location).where(Location.slug.in_(ALL)).values(status="published"))
    db.commit()
    locations.refresh(db)
    town_data.seed(db)
    db.commit()


def test_all_published_towns_have_their_own_page(client, every_town):
    descriptions = set()
    for slug in ALL:
        name = slug.capitalize()
        home, about = client.get(f"/{slug}/").text, client.get(f"/{slug}/about").text
        assert re.search(rf"<title>{name} \(", home) and f"{name} at a glance" in home
        assert f"<title>About {name}" in about and "Census of India 2011" in about
        assert f'href="/{slug}/about"' in home and "noindex" not in home + about
        descriptions |= {re.search(r'description" content="(.*?)"', p).group(1) for p in (home, about)}
        for x in town_facts.TOWNS[slug]["history"]:
            assert html.escape(x["title_en"]) in about, x["title_en"]
    assert len(descriptions) == 2 * len(ALL)  # no two pages describe themselves the same way


def test_bengaluru_speaks_kannada(client, every_town):
    home, about = client.get("/bengaluru/?lang=kn").text, client.get("/bengaluru/about?lang=kn").text
    assert "<title>ಬೆಂಗಳೂರು" in home and "ಒಂದು ನೋಟದಲ್ಲಿ ಬೆಂಗಳೂರು" in home
    assert "<title>ಬೆಂಗಳೂರು ಬಗ್ಗೆ" in about and "ಕೆಂಪೇಗೌಡರ ಕೋಟೆ" in about and 'about?lang=kn" />' in about
    assert client.get("/api/town-facts", headers={"X-Location": "bengaluru"}).json()["lists"] == []  # one neighbourhood's counts


def test_the_town_picture_needs_no_published_place(client, every_town, db):
    from app.models import Category, Photo, Place, Slide
    with locations.using("adoni"):
        place = Place(slug="test-fort", name_en="Test Fort", category=db.query(Category).first(), status="draft")
        photo = Photo(is_static=True, storage_key="assets/photos/test.jpg", kind="landmark", width=10, height=10, variants=[], place=place,
                      alt_text="x", credit="Somebody (CC BY 4.0)", permission_recorded=True, status="published")
        slide = Slide(photo=photo, place=place, title_en="Test Fort", action_label="View", sort_order=0, status="published")
        db.add_all([place, photo, slide])
        db.commit()
    get = lambda path: client.get(path, headers={"X-Location": "adoni"}).json()  # noqa: E731
    try:
        assert get("/api/town-facts")["cover"]["photo"]["credit"] == "Somebody (CC BY 4.0)" and get("/api/slides") == []
        photo.permission_recorded = False
        db.commit()
        assert get("/api/town-facts")["cover"] is None
    finally:
        for x in (slide, photo, place):
            db.delete(x)
        db.commit()


def test_a_town_without_facts_keeps_its_page(client, db, site, monkeypatch):  # noqa: F811
    monkeypatch.delitem(town_facts.TOWNS, "hyderabad")
    db.execute(update(Location).where(Location.slug == "hyderabad").values(status="published"))
    db.commit()
    locations.refresh(db)
    assert client.get("/api/town-facts", headers={"X-Location": "hyderabad"}).json()["intro_en"] is None
    assert "Hyderabad at a glance</h2>" not in client.get("/hyderabad/").text


def test_an_editor_can_take_a_fact_away(client, editor, guntakal, db):
    h = {**editor, "X-Location": "guntakal"}
    facts = client.get("/api/admin/directory/facts", headers=h).json()["facts"]
    assert {"pin", "std", "population", "station"} <= {f["key"] for f in facts}
    left = [f for f in facts if f["key"] != "population"]
    assert client.put("/api/admin/directory/facts", headers=h, json={"facts": left}).status_code == 200
    shown = client.get("/api/town-facts", headers={"X-Location": "guntakal"}).json()["facts"]
    assert [f["key"] for f in shown] == [f["key"] for f in left]
    db.query(SiteSetting).filter(SiteSetting.key == "town_facts@guntakal").delete()
    db.commit()


def test_history_is_added_once(db, guntakal):
    from app.models import HistoryEntry
    with locations.using("guntakal"):
        town_facts.seed_history(db)
        db.commit()
        assert db.query(HistoryEntry).filter(HistoryEntry.title_en == "Guntakal railway division").count() == 1


@pytest.mark.parametrize("town", town_facts.TOWNS)
def test_the_wording_is_complete(town):
    t = town_facts.TOWNS[town]
    assert all(f["source"] for f in t["facts"])
    for page in ("home", "about"):
        assert all(width(x) <= ROOM for x in t[page][:2]), t[page][:2]
        assert all(len(x) <= 230 for x in t[page][2:]), [len(x) for x in t[page][2:]]
