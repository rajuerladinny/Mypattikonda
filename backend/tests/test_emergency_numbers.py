"""Every town has 112, 108, 100, 101 and the national helplines from its first minute (town_data.seed_emergency)."""

from sqlalchemy import select

from app import locations, town_data
from app.models import EssentialNumber, Location

FIRST = ["112", "108", "100", "101"]
HELPLINES = {"181", "1098", "1930"}


def _numbers(client, town):
    return client.get("/api/essential-numbers", headers={"X-Location": town}).json()


def test_every_town_has_the_emergency_numbers(client, db):
    town_data.seed(db)
    db.commit()
    towns = db.scalars(select(Location.slug)).all()
    assert len(towns) >= 10
    for town in towns:
        rows = _numbers(client, town)
        assert [n["number"] for n in rows if n["is_emergency"]] == FIRST, town
        assert HELPLINES <= {n["number"] for n in rows if not n["is_emergency"]}, town
        assert len({n["number"] for n in rows}) == len(rows), town  # none twice


def test_labels_are_in_the_towns_language(client, db):
    town_data.seed(db)
    db.commit()
    assert _numbers(client, "bengaluru")[1]["label_te"] == "ಆಂಬ್ಯುಲೆನ್ಸ್"
    assert _numbers(client, "kurnool")[1]["label_te"] == "అంబులెన్స్"


def test_a_number_an_editor_hid_stays_hidden(client, db):
    town_data.seed(db)
    with locations.using("kurnool"):
        db.scalar(select(EssentialNumber).where(EssentialNumber.number == "181")).status = "archived"
        db.commit()
    town_data.seed(db)
    db.commit()
    assert "181" not in {n["number"] for n in _numbers(client, "kurnool")}
    assert "181" in {n["number"] for n in _numbers(client, "adoni")}


def test_a_new_town_has_them_at_once_but_still_needs_its_own(client, editor):
    town = {"slug": "sample-town", "name_en": "Sample Town", "name_te": "నమూనా ఊరు", "district": "Kurnool", "state": "Andhra Pradesh",
            "latitude": 15.3, "longitude": 77.6, "mandi_market": "Pattikonda"}
    r = client.post("/api/admin/locations", headers=editor, json=town)
    assert r.status_code == 201, r.text
    assert [n["number"] for n in _numbers(client, "sample-town") if n["is_emergency"]] == FIRST
    own = next(c for c in r.json()["readiness"] if c["key"] == "numbers")
    assert own["ok"] is False and own["have"] == 0


def test_the_first_page_a_phone_gets_has_them(client, db, monkeypatch, tmp_path):
    from app.config import get_settings

    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html><head><title>x</title></head><body><div id=\"root\"></div></body></html>")
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    monkeypatch.setattr(get_settings(), "site_url", "https://pattikonda.example")
    town_data.seed(db)
    db.commit()
    for address, word in (("/kurnool/emergency", "Ambulance"), ("/kurnool/emergency?lang=te", "అంబులెన్స్"),
                          ("/bengaluru/emergency", "Ambulance"), ("/bengaluru/emergency?lang=kn", "ಆಂಬ್ಯುಲೆನ್ಸ್")):
        page = client.get(address).text
        assert all(f'href="tel:{n}"' in page for n in FIRST), address
        assert f'{word}: <a href="tel:108"' in page, address
