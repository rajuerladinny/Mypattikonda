"""scripts/same_place.py: one place, one entry in a city's list; and what people added to a dropped entry stays."""

import gzip
import json
import sys
from pathlib import Path

import pytest
from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import same_place  # noqa: E402

from app import area_places, locations  # noqa: E402
from app import services as svc  # noqa: E402
from app.models import AreaPlace, ShopPosition  # noqa: E402
from tests.test_city import PLACES, city  # noqa: E402,F401

M = 1 / 111_195  # a metre, in degrees of latitude


def row(i, name, away=0, pos="overture", cat="hospitals"):
    return {"id": i, "name": name, "category": cat, "type": "x", "pos": pos, "area": "A", "lat": 15.8001 + away * M, "lon": 78.0}


@pytest.mark.parametrize("a, b", [("Jyothi Mall", "Jyoti Mall"), ("Pulse Clinics & Diagnostics", "Pulse Clinics and Diagnostics"),
                                  ("Sri Gayathri Hospital", "Gayatri Hospital"), ("Appolo Cradle Hospital", "Apollo Cradle Hospital"),
                                  ("St. Joseph's E.M High School", "St. Joseph's English Medium High School"), ("Montessori EM School", "Montessori English Medium School")])
def test_only_the_spelling_differs(a, b):
    assert same_place.same(row("1", a), row("2", b, 20))


@pytest.mark.parametrize("a, b, away, cat", [
    ("SS Residency", "S.R Residency", 20, "apartments"), ("Butterfly Apartment (Block-1)", "Butterfly Apartment (Block-2)", 18, "apartments"),
    ("Jawahar Barathi High School (T.M)", "Jawahar Bharathi EM High School", 12, "schools"), ("Axis Bank ATM", "Axis Bank ATM", 40, "banks-atms"),
    ("Hk Fast Food", "Jk Fast Food", 5, "restaurants"), ("Jyothi Mall", "Jyoti Mall", 70, "malls-entertainment"),
    ("HDFC Bank", "HDFC Bank", 90, "banks-atms"), ("Giridhar Ent Hospital", "Giridhar hospital", 18, "hospitals")])
def test_any_doubt_leaves_two(a, b, away, cat):
    assert not same_place.same(row("1", a, cat=cat), row("2", b, away, cat=cat))


def test_openstreetmaps_entry_stays_under_the_usual_spelling():
    rows = [row("1", "MANKINDD HOSPITAL", pos="osm"), row("2", "Mankind Hospital", 11), row("3", "Mankind Pharmacy", 90)]
    places, into, lines = same_place.merge(rows, "nowhere")
    assert [(p["id"], p["name"]) for p in places] == [("1", "Mankind Hospital"), ("3", "Mankind Pharmacy")]
    assert into == {"2": "1"} and len(lines) == 1


def test_three_spellings_become_one():
    places, into, _ = same_place.merge([row(str(i), n, i * 10) for i, n in enumerate(("Jyothi Mall", "Jyoti Mall", "Jyothy Mall"))], "nowhere")
    assert len(places) == 1 and set(into.values()) == {places[0]["id"]}


def test_the_lists_have_each_place_once_and_the_owners_choices_hold():
    listed = json.loads((same_place.CITY / "same-places.json").read_text(encoding="utf-8"))
    assert sum(len(x) for x in listed["same"].values()) == 123
    for path in same_place.CITY.glob("*.json.gz"):
        data = json.load(gzip.open(path))
        have = {p["id"]: p["name"] for p in data["places"]}
        assert same_place.merge(data["places"], data["town"])[2] == [], data["town"]
        assert not have.keys() & data.get("same", {}).keys()
        for pair in listed["apart"].get(data["town"], []):
            assert set(pair["ids"]) <= have.keys()


@pytest.mark.parametrize("ours", [{"same": {"ovt-a": "ovt-c", "ovt-b": "ovt-c"}}, {"hidden": ["ovt-a", "ovt-b"]}])
def test_an_entry_someone_added_to_stays_on_the_site(db, city, monkeypatch, ours):  # noqa: F811
    area_places.sync_city(db)
    with locations.using(locations.get("bengaluru")):
        db.add(ShopPosition(ref_id="ovt-b", lat=12.99, lon=77.71, source="editor", saved_on=svc.local_today()))
        db.commit()
        city([p for p in PLACES if p["id"] not in ("ovt-a", "ovt-b")])
        read = area_places.city_files()
        with monkeypatch.context() as m:
            m.setattr(area_places, "city_files", lambda: {k: v | ours for k, v in read.items()})
            area_places.sync_city(db)
        on = {r.ref_id: r.active for r in db.scalars(select(AreaPlace))}
    assert on["ovt-b"] and not on["ovt-a"]


def test_a_name_the_owner_corrected_is_used_until_the_map_has_a_new_one():
    import town_tidy

    bank = {**row("osm-way-768454580", "Andhra Bank", pos="osm", cat="banks-atms"), "type": "bank"}
    renamed = town_tidy.right_names([bank], "pattikonda")
    assert renamed[0]["name"] == "Union Bank of India" and town_tidy.tidy(renamed, "pattikonda")[0]  # not left out as closed
    assert town_tidy.right_names([{**bank, "name": "Union Bank"}], "pattikonda")[0]["name"] == "Union Bank"
    assert town_tidy.right_names([bank], "adoni")[0]["name"] == "Andhra Bank"
    with gzip.open(ROOT / "data" / "places" / "city" / "pattikonda.json.gz", "rt", encoding="utf-8") as fh:
        assert {p["id"]: p["name"] for p in json.load(fh)["places"]}[bank["id"]] == "Union Bank of India"


def test_every_town_leaves_out_closed_banks_and_empty_names_and_moves_what_is_in_the_wrong_list():
    import town_tidy

    rows = [row("1", "Gym", cat="gyms-yoga"), row("2", "Syndicate Bank", cat="banks-atms"), row("3", "Delhi Sweets", cat="bakeries"),
            row("4", "Temple", cat="places-of-worship")]
    left, gone = town_tidy.basics(rows, "bengaluru")
    assert [p["id"] for p in left] == ["3", "4"] and len(gone) == 2
    for path in (ROOT / "data" / "places" / "city").glob("*.json.gz"):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = json.load(fh)
        assert town_tidy.basics(data["places"], data["town"])[1] == []
        assert town_tidy.right_names(data["places"], data["town"]) == data["places"]
