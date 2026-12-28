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


def test_a_town_without_facts_yet_keeps_its_page(client, guntakal):
    assert client.get("/api/town-facts", headers={"X-Location": "gooty"}).json()["intro_en"] is None
    page = client.get("/gooty/").text
    assert "<title>Mana Ooru Gooty" in page and "Gooty at a glance</h2>" not in page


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
