"""Anantapur, Guntakal and Gooty: codes, offices and bank branches from official sources (app/town_anantapur.py)."""

import re

import pytest
from sqlalchemy import select

from app import locations, town_data
from app.models import EssentialNumber
from app.town_anantapur import TOWNS

EXPECTED = {
    "anantapur": ("08554", "515001, 515002, 515003, 515004, 515005", 86),
    "guntakal": ("08552", "515801, 515802", 24),
    "gooty": ("08552", "515401, 515402", 8),
}


@pytest.mark.parametrize("town", EXPECTED)
def test_details_are_public_but_phone_numbers_wait_for_a_call(client, db, town):
    town_data.seed(db)
    here, (std, pins, banks) = {"X-Location": town}, EXPECTED[town]
    d = client.get("/api/directory", headers=here)
    facts = {f["key"]: f["value"] for f in d.json()["facts"]}
    assert (facts["std"], facts["pin"], d.json()["bank_branches"]) == (std, pins, banks)
    assert all(f["source"] for f in d.json()["facts"])
    listed = {p["name_en"] for g in d.json()["groups"] for p in g["places"]}
    assert {p["name_en"] for p in TOWNS[town].PLACES} <= listed

    numbers = client.get("/api/essential-numbers", headers=here)
    assert numbers.status_code == 200
    shown = numbers.text + d.text
    for p in TOWNS[town].PLACES:
        page = client.get(f"/api/places/{p['slug']}", headers=here)
        assert page.status_code == 200 and p["address"] in page.text
        shown += page.text
    assert TOWNS[town].NUMBERS and not [n["number"] for n in TOWNS[town].NUMBERS if n["number"] in shown]
    with locations.using(town):
        rows = {n.number: n for n in db.scalars(select(EssentialNumber))}
        for n in TOWNS[town].NUMBERS:
            assert rows[n["number"]].status == "draft" and "Source: ananthapuramu.ap.gov.in" in rows[n["number"]].note_en


@pytest.mark.parametrize("town", EXPECTED)
def test_banks(client, db, town):
    town_data.seed(db)
    rows = TOWNS[town].BANKS
    codes = [b["ifsc"] for b in rows]
    assert len(codes) == len(set(codes)) and all(re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", c) for c in codes)
    assert not [b for b in rows if "phone" in b]
    assert all(b.get("note") for b in rows if b["status"] == "draft")
    page = client.get("/api/banks", headers={"X-Location": town}).text
    assert all((b["ifsc"] in page) == (b["status"] == "published") for b in rows)
    for other in EXPECTED.keys() - {town}:
        assert not [c for c in codes if c in client.get("/api/banks", headers={"X-Location": other}).text]
