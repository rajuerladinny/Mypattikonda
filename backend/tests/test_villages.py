"""The villages around a town: what the map data adds, and that an editor's words win over it."""

import json
import re
from pathlib import Path

import pytest
from sqlalchemy import select

from app import villages
from app.models import Place, Town

from tests.test_seo import site  # noqa: F401

FILES = sorted((Path(__file__).resolve().parents[2] / "data" / "places" / "villages").glob("*.json"))


def _publish(db, *slugs):
    rows = db.scalars(select(Town).where(Town.slug.in_(slugs))).all()
    for t in rows:
        t.status = "published"
    db.commit()
    return {t.slug: t for t in rows}


@pytest.mark.parametrize("file", FILES, ids=lambda f: f.stem)
def test_village_files_hold_only_checked_places(file):
    data = json.loads(file.read_text(encoding="utf-8"))
    for slug, v in data["villages"].items():
        if "site" in v:
            continue
        a, b = v["checks"]
        assert abs(a - b) <= 0.05 * max(a, b) and abs(v["km"] - (a + b) / 2) <= 1, slug  # two route planners agree
        ids = [p["id"] for p in v["places"]]
        assert ids and len(ids) == len(set(ids)) and not set(ids) & set(data["out"]), slug
        for p in v["places"]:
            assert p["kind"] in villages.KINDS and re.match(r"(osm-(node|way)-\d+|ovt-[0-9a-f-]{36})$", p["id"])
            assert set(p) == {"id", "name", "kind", "lat", "lon"}  # no phone numbers or hours
            assert villages._km((v["lat"], v["lon"]), (p["lat"], p["lon"])) < 4.5


def test_village_answers_and_editor_words_win(client, db):
    rows = _publish(db, "maddikera", "krishnagiri")
    towns = {t["slug"]: t for t in client.get("/api/towns").json()}
    m = towns["maddikera"]
    assert m["road_km"] == 21 and m["near"] and {"hospital", "train", "temple"} <= set(m["kinds"]) and m["latitude"]
    assert "railway station" in m["summary_en"] and "రైల్వే స్టేషన్" in m["summary_te"]
    assert not towns["krishnagiri"]["near"]  # 59 km: its page stays, the home page's row leaves it out
    assert not towns["adoni"]["near"] and towns["adoni"]["road_km"]  # a town of its own
    around = client.get("/api/towns/maddikera").json()["around"]
    assert [p["dist"] for p in around] == sorted(p["dist"] for p in around) and around[0]["kind_te"]
    assert {p["category"] for p in around if p["kind"] in ("hospital", "clinic")} == {"hospitals"}  # the app leaves these out
    rows["maddikera"].road_km, rows["maddikera"].summary_en = 23, "Known for its temple."
    db.commit()
    m = client.get("/api/towns/maddikera").json()["town"]
    assert m["road_km"] == 23 and m["summary_en"] == "Known for its temple."


def test_a_bigger_town_in_another_district(client, db):
    _publish(db, "hosur", "dhone")
    towns = {t["slug"]: t for t in client.get("/api/towns").json()}
    assert towns["hosur"]["near"] and towns["hosur"]["road_km"] == 4.5 and towns["hosur"]["district_en"] is None
    assert towns["dhone"]["district_en"] == "Nandyal" and "పట్టణం" in towns["dhone"]["summary_te"]
    assert towns["dhone"]["summary_en"].startswith("A town in Dhone mandal")


def test_drafts_stay_hidden_and_unknown_villages_still_work(client, db, site):  # noqa: F811
    assert client.get("/api/towns/tuggali").status_code == 404 and "/towns/tuggali" not in client.get("/towns/jonnagiri").text
    db.add(Town(slug="new-village", name_en="New Village", name_te="కొత్త ఊరు", kind="village", status="published", location_id=db.scalar(select(Town.location_id).where(Town.slug == "adoni"))))
    db.commit()
    d = client.get("/api/towns/new-village").json()
    assert d["around"] == [] and d["town"]["road_km"] is None and not d["town"]["near"]


def test_search_engines_read_the_village(client, db, site):  # noqa: F811
    _publish(db, "maddikera", "aspari")
    en, te = client.get("/towns/maddikera").text, client.get("/towns/maddikera?lang=te").text
    assert "21 km by road from Pattikonda" in en and "Maddamma Temple" in en and 'href="/towns/aspari"' in en
    assert "రోడ్డు దూరం 21 కి.మీ." in te and "ఆసుపత్రి" in te
    assert "Aspari</a> (16 km)" in client.get("/towns").text


def test_a_resident_adds_a_shop_to_a_village(client, db):
    t = _publish(db, "maddikera")["maddikera"]
    sent = {"device": "village-phone-1", "name": "Sample Village Kirana", "category": "kirana", "town": "maddikera", "latitude": 15.2493, "longitude": 77.4159}
    assert client.post("/api/places/add", json=sent).json()["result"] == "waiting"
    p = db.scalar(select(Place).where(Place.name_en == "Sample Village Kirana"))
    assert p.town_id == t.id and p.locality == "Maddikera" and p.latitude == 15.2493 and p.status == "draft"
    assert client.post("/api/places/add", json={**sent, "name": "Nowhere Shop", "town": "not-a-village"}).status_code in (200, 404, 422)
