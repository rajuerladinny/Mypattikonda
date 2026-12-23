"""Kurnool's codes, offices and bank branches from official sources (app/town_kurnool.py)."""

import re

from sqlalchemy import select

from app import locations, town_data, town_kurnool
from app.models import BankBranch, EssentialNumber, Place

KNL = {"X-Location": "kurnool"}


def test_kurnool_details_are_public_but_phone_numbers_wait_for_a_call(client, db):
    town_data.seed(db)
    d = client.get("/api/directory", headers=KNL).json()
    facts = {f["key"]: f["value"] for f in d["facts"]}
    assert facts["std"] == "08518" and facts["pin"] == "518001, 518002, 518003, 518004"
    assert all(f["source"] for f in d["facts"])
    groups = {g["slug"]: [p["name_en"] for p in g["places"]] for g in d["groups"]}
    assert len(groups["police"]) == 5 and "Government General Hospital, Kurnool" in groups["hospitals"]
    assert "Collector's Office, Kurnool" in groups["government-offices"]

    numbers = client.get("/api/essential-numbers", headers=KNL)
    assert numbers.status_code == 200
    shown = numbers.text + client.get("/api/directory", headers=KNL).text
    for p in town_kurnool.PLACES:
        page = client.get(f"/api/places/{p['slug']}", headers=KNL)
        assert page.status_code == 200 and p["address"] in page.text
        shown += page.text
    assert not [n["number"] for n in town_kurnool.NUMBERS if n["number"] in shown]
    with locations.using("kurnool"):
        rows = {n.number: n for n in db.scalars(select(EssentialNumber))}
        assert all(rows[n["number"]].status == "draft" and "Source: kurnool.ap.gov.in" in rows[n["number"]].note_en for n in town_kurnool.NUMBERS)


def test_kurnool_banks(client, db):
    town_data.seed(db)
    rows = town_kurnool.BANKS
    codes = [b["ifsc"] for b in rows]
    assert len(codes) == len(set(codes)) and all(re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", c) for c in codes)
    assert not [b for b in rows if "phone" in b]
    assert all(b.get("note") for b in rows if b["status"] == "draft")
    page = client.get("/api/banks", headers=KNL).text
    assert all((b["ifsc"] in page) == (b["status"] == "published") for b in rows)
    assert codes[0] not in client.get("/api/banks", headers={"X-Location": "adoni"}).text


def test_an_editors_change_is_kept(client, db):
    town_data.seed(db)
    with locations.using("kurnool"):
        place = db.scalar(select(Place).where(Place.slug == "kurnool-collectorate"))
        place.address = "Changed by an editor"
        db.commit()
        count = len(db.scalars(select(BankBranch)).all())
    town_data.seed(db)
    with locations.using("kurnool"):
        assert db.scalar(select(Place.address).where(Place.slug == "kurnool-collectorate")) == "Changed by an editor"
        assert len(db.scalars(select(BankBranch)).all()) == count


def test_nobody_can_claim_a_police_station(client, db):
    town_data.seed(db)
    r = client.post("/api/places/kurnool-3-town-police-station/claim", headers=KNL, json={"name": "Somebody", "role": "owner", "phone": "9845012345"})
    assert r.status_code == 422 and "public office" in r.text
