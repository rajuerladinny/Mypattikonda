"""Visakhapatnam's codes, offices, hospital, post offices, banks, area names and places to visit (app/town_visakhapatnam.py)."""

import gzip
import json
import re
from pathlib import Path

from sqlalchemy import select

from app import locations, town_data, town_landmarks, town_visakhapatnam
from app.models import EssentialNumber, Place

VSP = {"X-Location": "visakhapatnam"}
CITY = Path(__file__).resolve().parents[2] / "data" / "places" / "city"


def test_details_are_public_but_phone_numbers_wait_for_a_call(client, db):
    town_data.seed(db)
    d = client.get("/api/directory", headers=VSP).json()
    facts = {f["key"]: f["value"] for f in d["facts"]}
    assert facts["std"] == "0891" and facts["district"] == "Visakhapatnam" and "530016" in facts["pin"]
    assert all(f["source"] for f in d["facts"])
    groups = {g["slug"]: [p["name_en"] for p in g["places"]] for g in d["groups"]}
    assert groups["police"] == ["Office of the Police Commissioner, Visakhapatnam City"] and len(groups["post-offices"]) == 2
    shown = client.get("/api/essential-numbers", headers=VSP).text + client.get("/api/directory", headers=VSP).text
    for p in town_visakhapatnam.PLACES:
        page = client.get(f"/api/places/{p['slug']}", headers=VSP)
        assert page.status_code == 200 and p["address"] in page.text
        shown += page.text
    local = [n["number"] for n in town_visakhapatnam.NUMBERS]
    assert len(local) == len(set(local)) and not [n for n in local if f'"{n}"' in shown]
    with locations.using("visakhapatnam"):
        rows = {n.number: n for n in db.scalars(select(EssentialNumber))}
        assert all(rows[n].status == "draft" and "Source: visakhapatnam.ap.gov.in" in rows[n].note_en for n in local)


def test_banks(client, db):
    town_data.seed(db)
    rows = town_visakhapatnam.BANKS
    codes = [b["ifsc"] for b in rows]
    assert len(codes) > 300 and len(codes) == len(set(codes)) and all(re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", c) for c in codes)
    assert all(re.search(r"Visakhapatnam 5300\d\d$", b["address"]) and b["branch"] and b["bank_te"] and "phone" not in b for b in rows)
    page = client.get("/api/banks", headers=VSP).text
    assert all(c in page for c in codes)


def test_places_to_visit(client, db):
    town_landmarks.seed(db)
    listed = town_landmarks.LANDMARKS["visakhapatnam"]
    with locations.using("visakhapatnam"):
        here = {p.slug: p for p in db.scalars(select(Place).where(Place.slug.in_([x["slug"] for x in listed])))}
    assert len(here) == len(listed) == 19 and all(p.status == "published" and p.name_te and p.source for p in here.values())
    assert not [p.slug for p in here.values() if p.latitude and not (17.6 < p.latitude < 17.9 and 83.2 < p.longitude < 83.5)]
    listed_there = {p["slug"] for p in client.get("/api/places?group=visit&limit=60", headers=VSP).json()["items"]}
    assert {"ramakrishna-beach", "submarine-museum", "kailasagiri", "thotlakonda"} <= listed_there
    assert client.get("/api/places/kailasagiri", headers=VSP).status_code == 200


def test_area_names_and_entries_left_out():
    names = json.loads((CITY / "names-te.json").read_text(encoding="utf-8"))["visakhapatnam"]
    assert "visakhapatnam.ap.gov.in" in names["source"]
    data = json.load(gzip.open(CITY / "visakhapatnam.json.gz"))
    have = {x["name"]: x.get("name_te") for x in data["localities"]}
    assert all(have[n] == te for n, te in names["names"].items())
    assert have["Sector 10"] == "సెక్టార్ 10" and not [te for te in have.values() if te and re.search("[\u0c66-\u0c6f]", te)]
    left = json.loads((CITY / "left-out.json").read_text(encoding="utf-8"))["visakhapatnam"]
    assert not {p["id"] for p in data["places"]} & set(left)
