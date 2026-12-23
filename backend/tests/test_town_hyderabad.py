"""Hyderabad's codes, offices, universities, banks and places to visit (app/town_hyderabad.py)."""

import gzip
import json
import re
from pathlib import Path

from sqlalchemy import select

from app import locations, town_data, town_hyderabad, town_landmarks
from app.models import EssentialNumber, Place

CITY = Path(__file__).resolve().parents[2] / "data" / "places" / "city"
HYD = {"X-Location": "hyderabad"}


def test_details_are_public_but_phone_numbers_wait_for_a_call(client, db):
    town_data.seed(db)
    d = client.get("/api/directory", headers=HYD).json()
    facts = {f["key"]: f["value"] for f in d["facts"]}
    assert facts["std"] == "040" and facts["state"] == "Telangana" and "500072" in facts["pin"] and all(f["source"] for f in d["facts"])
    shown = client.get("/api/essential-numbers", headers=HYD).text + client.get("/api/directory", headers=HYD).text
    for p in town_hyderabad.PLACES:
        page = client.get(f"/api/places/{p['slug']}", headers=HYD)
        assert page.status_code == 200 and p["address"] in page.text
        shown += page.text
    local = [n["number"] for n in town_hyderabad.NUMBERS]
    assert len(local) == len(set(local)) and not [n for n in local if f'"{n}"' in shown]
    with locations.using("hyderabad"):
        rows = {n.number: n for n in db.scalars(select(EssentialNumber))}
        assert all(rows[n].status == "draft" and "Source: hyderabad.telangana.gov.in" in rows[n].note_en for n in local)


def test_banks(client, db):
    town_data.seed(db)
    rows = town_hyderabad.BANKS
    codes = [b["ifsc"] for b in rows]
    assert len(codes) > 1500 and len(codes) == len(set(codes)) and all(re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", c) for c in codes)
    assert all(re.search(r"(Hyder|Secunder)abad 5000\d\d$", b["address"]) and b["branch"] and b["bank_te"] and "phone" not in b for b in rows)
    page = client.get("/api/banks", headers=HYD).json()
    assert page["in_town"] == len(codes) and {b["ifsc"] for b in page["branches"]} == set(codes)


def test_places_to_visit(client, db):
    town_landmarks.seed(db)
    with locations.using("hyderabad"):  # one added before it had a map position gets it; an editor's own stays
        first, second = (db.scalar(select(Place).where(Place.slug == s)) for s in ("charminar", "golconda-fort"))
        first.latitude = first.longitude = None
        second.latitude, second.longitude = 17.39, 78.41
        db.commit()
        town_landmarks.seed(db)
        db.refresh(first), db.refresh(second)
        assert (first.latitude, first.longitude) == (17.36159, 78.47468) and second.latitude == 17.39
    there = {p["slug"] for p in client.get("/api/places?group=visit&limit=60", headers=HYD).json()["items"]}
    assert {"charminar", "hussain-sagar-lake", "golconda-fort", "qutub-shahi-tombs", "paigah-tombs"} <= there


def test_city_corporation_link_says_whose_areas_it_covers(client):
    ghmc = next(o for o in client.get("/api/issues", headers=HYD).json()["offices"] if o["key"] == "ghmc")
    assert "Cyberabad" in ghmc["name_en"] and "Malkajgiri" in ghmc["name_en"]


def test_place_list_has_real_areas_and_no_entries_left_out():
    data = json.load(gzip.open(CITY / "hyderabad.json.gz"))
    areas = {x["name"] for x in data["localities"]}
    assert {"Madhapur", "Kukatpally", "Secunderabad", "KPHB Phase 3"} <= areas
    assert not [a for a in areas if re.search(r"^Ward \d|^Phase \d|;|Interior Designer|^Colony Name", a)]
    left = json.loads((CITY / "left-out.json").read_text(encoding="utf-8"))["hyderabad"]
    assert left and not {p["id"] for p in data["places"]} & set(left)
