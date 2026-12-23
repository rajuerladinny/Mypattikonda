"""Vijayawada's codes, offices, police stations, banks, area names and places to visit (app/town_vijayawada.py)."""

import gzip
import json
import re
from pathlib import Path

from sqlalchemy import select

from app import locations, town_data, town_landmarks, town_vijayawada
from app.models import AreaPlace, EssentialNumber, Place

VJA = {"X-Location": "vijayawada"}
CITY = Path(__file__).resolve().parents[2] / "data" / "places" / "city"


def test_details_are_public_but_phone_numbers_wait_for_a_call(client, db):
    town_data.seed(db)
    d = client.get("/api/directory", headers=VJA).json()
    facts = {f["key"]: f["value"] for f in d["facts"]}
    assert facts["std"] == "0866" and facts["district"] == "NTR" and "520010" in facts["pin"]
    assert all(f["source"] for f in d["facts"])
    groups = {g["slug"]: [p["name_en"] for p in g["places"]] for g in d["groups"]}
    assert len(groups["police"]) == 13 and "Vijayawada Municipal Corporation" in groups["government-offices"]
    shown = client.get("/api/essential-numbers", headers=VJA).text + client.get("/api/directory", headers=VJA).text
    for p in town_vijayawada.PLACES:
        page = client.get(f"/api/places/{p['slug']}", headers=VJA)
        assert page.status_code == 200 and p["address"] in page.text
        shown += page.text
    local = [n["number"] for n in town_vijayawada.NUMBERS]
    assert len(local) == len(set(local)) and not [n for n in local if f'"{n}"' in shown]
    with locations.using("vijayawada"):
        rows = {n.number: n for n in db.scalars(select(EssentialNumber))}
        assert all(rows[n].status == "draft" and "Source: ntr.ap.gov.in" in rows[n].note_en for n in local)


def test_banks(client, db):
    town_data.seed(db)
    rows = town_vijayawada.BANKS
    codes = [b["ifsc"] for b in rows]
    assert len(codes) > 200 and len(codes) == len(set(codes)) and all(re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", c) for c in codes)
    assert all(re.search(r"Vijayawada 5200\d\d$", b["address"]) and "phone" not in b for b in rows)
    page = client.get("/api/banks", headers=VJA).text
    assert all(c in page for c in codes)


def test_places_to_visit(client, db):
    town_landmarks.seed(db)
    with locations.using("vijayawada"):
        here = {p.slug: p for p in db.scalars(select(Place).where(Place.slug.in_([x["slug"] for x in town_landmarks.LANDMARKS["vijayawada"]])))}
    assert len(here) == 13 and all(p.status == "published" and p.name_te and p.source for p in here.values())
    assert client.get("/api/places/prakasam-barrage", headers=VJA).status_code == 200


def test_well_known_areas_have_their_telugu_name():
    names = json.loads((CITY / "names-te.json").read_text(encoding="utf-8"))["vijayawada"]
    assert "ntr.ap.gov.in" in names["source"]
    data = json.load(gzip.open(CITY / "vijayawada.json.gz"))
    have = {x["name"]: x.get("name_te") for x in data["localities"]}
    assert all(have[n] == te for n, te in names["names"].items())
    assert not [te for te in have.values() if te and re.search("[\u0c66-\u0c6f]", te)]  # a zero typed as a letter


def test_a_kind_on_the_towns_list_is_not_still_being_collected(client, db):
    with locations.using("vijayawada"):
        for n, (kind, active) in enumerate((("pharmacies", True), ("petrol-bunks", False))):
            db.add(AreaPlace(ref_id=f"t{n}", area="vijayawada-city", list="retail", name=f"Example {n}", category=kind, type="Shop",
                             locality="Patamata", band=1, active=active))
        db.commit()
    on_map = {g["slug"]: g["on_map"] for g in client.get("/api/directory", headers=VJA).json()["groups"]}
    assert on_map["pharmacies"] and not on_map["petrol-bunks"] and not on_map["ration-shops"]
