"""Police station pages (app/police.py): a number appears on its station's page only while it is published."""

import json
import re

import pytest

from app import police, titles
from app.models import Category, EssentialNumber, Location, Place
from app import locations
from tests.test_seo import site  # noqa: F401


@pytest.fixture
def stations(db):
    cat = db.query(Category).filter_by(slug="police").one()
    made = []
    for n, (roman, te) in enumerate([("I", "వన్"), ("II", "టూ")], 1):
        made.append(Place(slug=f"test-{n}-town-police-station", category_id=cat.id, name_en=f"{roman} Town Police Station, Pattikonda",
                          name_te=f"{te} టౌన్ పోలీస్ స్టేషన్, పత్తికొండ", address=f"{roman} Town Road, Pattikonda 518380", status="published",
                          is_fictional=False, source="Kurnool district website: https://kurnool.ap.gov.in/x/, read on 23 Dec 2026"))
    numbers = [EssentialNumber(label_en="I Town Police Station, Pattikonda", number="08520-000001", scope="local", status="draft"),
               EssentialNumber(label_en="II Town Police Station, Pattikonda", number="08520-000002", scope="local", status="draft")]
    db.add_all(made + numbers)
    db.commit()
    yield numbers
    for row in made + numbers:
        db.delete(row)
    db.commit()


ONE = "/places/test-1-town-police-station"


def test_a_draft_number_is_shown_nowhere(client, site, stations):  # noqa: F811
    d = client.get("/api" + ONE).json()
    assert d["phone"] is None and d["phone_checked_on"] is None
    assert [o["slug"] for o in d["other_stations"]] == ["test-2-town-police-station"]
    assert "destination=I%20Town%20Police%20Station" in d["directions_url"]  # no point on the map: by name and address
    page = client.get(ONE).text
    assert "08520-000001" not in page and "phone number" not in page
    assert "<title>I Town Police Station, Pattikonda: address and route" in page
    assert "a checked number for this station yet" in page and "call 112" in page


def test_publishing_a_number_puts_it_on_its_own_station(client, site, stations, editor):  # noqa: F811
    nid = stations[0].id
    assert client.post(f"/api/admin/essential-numbers/{nid}/status/published", headers=editor).status_code == 200
    d = client.get("/api" + ONE).json()
    assert d["phone"] == "08520-000001" and d["phone_checked_on"] is None
    assert "checked by phone" not in client.get(ONE).text  # nobody has said they called it
    assert client.post(f"/api/admin/essential-numbers/{nid}/checked", headers=editor).status_code == 200
    assert client.get("/api" + ONE).json()["phone_checked_on"]
    page = client.get(ONE).text
    assert "<title>I Town Police Station, Pattikonda: phone number, address" in page
    assert "Call 08520-000001." in page and "Number checked by phone." in page
    data = [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page)]
    station = next(x for x in data if x["@type"] == "PoliceStation")
    assert station["telephone"] == "08520-000001"
    crumbs = next(x for x in data if x["@type"] == "BreadcrumbList")
    assert crumbs["itemListElement"][1]["item"].endswith("/directory")
    te = client.get(ONE + "?lang=te").text
    assert "<title>వన్ టౌన్ పోలీస్ స్టేషన్, పత్తికొండ: ఫోన్ నంబర్" in te and "08520-000001" in te
    assert client.get("/api/places/test-2-town-police-station").json()["phone"] is None  # the other station's draft stays a draft
    assert client.post(f"/api/admin/essential-numbers/{nid}/status/draft", headers=editor).status_code == 200
    assert client.get("/api" + ONE).json()["phone"] is None and "08520-000001" not in client.get(ONE).text


def test_every_station_we_list_has_its_own_number_and_a_title_that_fits(db):
    """The names in Admin → Numbers and on the pages come from the same lists, but not always in the same words."""
    from app import town_anantapur, town_kurnool, town_vijayawada, town_visakhapatnam

    lists = {"kurnool": (town_kurnool.PLACES, town_kurnool.NUMBERS), "anantapur": (town_anantapur.ANANTAPUR_PLACES, town_anantapur.ANANTAPUR_NUMBERS),
             "vijayawada": (town_vijayawada.PLACES, town_vijayawada.NUMBERS), "visakhapatnam": (town_visakhapatnam.PLACES, town_visakhapatnam.NUMBERS)}
    seen = 0
    for slug, (places, numbers) in lists.items():
        loc = db.query(Location).filter_by(slug=slug).one()
        with locations.using(loc):
            keys = [police._key(n["label_en"]) for n in numbers if "olice" in n["label_en"]]
            for p in (p for p in places if p["category"] == "police"):
                assert keys.count(police._key(p["name_en"])) == 1, p["name_en"]
                row = Place(name_en=p["name_en"], name_te=p["name_te"])
                for lang in ("en", "te"):
                    for phone in (None, "1"):
                        assert ": " in titles.fit(police.title(row, phone, lang), ["", ""]), (p["name_en"], lang)
                seen += 1
    assert seen == 25
