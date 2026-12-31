"""One kind of place around an area ("Hospitals near X"): the closest by name, the groups, the small map and Google's words."""

import html
import json
import re
from datetime import date

import pytest
from sqlalchemy import select, update

from app import area_answers, area_places, locations
from app.models import AreaName, AreaPlace, Location
from tests.test_area_answers import city  # noqa: F401
from tests.test_saved_area_pages import BLR
from tests.test_seo import site  # noqa: F401


@pytest.mark.parametrize("type_, name, kind", [
    ("hospital", "G G Hospital", "hospital"), ("clinic", "Motherhood Hospital, Indiranagar", "hospital"), ("hospital", "Geetha Nursing Home", "hospital"),
    ("hospital", "AnupamaHospitals", "hospital"), ("hospital", "Dr. Rao Hospital", "hospital"),
    ("hospital", "Dentakraft Oral Care Clinic", "dental"), ("dental", "Smile Lounge", "dental"), ("hospital", "City Dental Hospital", "dental"),
    ("hospital", "Student Health Clinic", "clinic"), ("hospital", "Kasper Multispeciality Clinic", "clinic"), ("hospital", "Dr. Patil's Child Clinic", "clinic"),
    ("hospital", "Dr. Anupama S", "doctor"), ("lab", "Dr. Prasanthi Y", "doctor"), ("lab", "NURA Screening", "lab"), ("hospital", "Vijaya Diagnostic Centre", "lab"),
    ("hospital", "Cattle Hospital", "animal"), ("clinic", "Zoa Vet Clinic", "animal"), ("hospital", "Trust Hospital Canteen", "clinic"),
])
def test_what_a_hospital_entry_really_is(type_, name, kind):
    assert area_answers.kind("hospitals", type_, name) == kind
    assert kind in area_answers.CARE


def test_other_lists_keep_the_maps_kind():
    assert area_answers.kind("banks-atms", "atm", "Hospital Road ATM") == "atm"


@pytest.mark.parametrize("name, out", [("Apollo Pharmacy", True), ("Apollo Hospital Pharmacy", False), ("Lakshmi Clinic and Pharmacy", False), ("Sai Medicals", False)])
def test_a_medical_shop_among_the_hospitals(name, out):
    assert area_answers.misfiled("hospitals", name) is out
    assert not area_answers.misfiled("pharmacies", name)


def test_the_list_page_answers_first(client, city):  # noqa: F811
    slug = "azad-nagar"
    d = client.get(f"/api/near/{slug}/hospitals", headers=BLR).json()
    assert d["first"]["name"] == "Test <General> Hospital" and d["nearest"]  # not the closer dental clinic
    assert d["grouped"] and d["total"] == sum(k["count"] for k in d["kinds"])
    order = [area_answers.CARE.index(k["kind"]) for k in d["kinds"]]
    assert order == sorted(order)  # hospitals come first, whatever is closer
    assert area_answers.says_so("hospitals", d["first"]["name"])
    assert len(d["dots"]) <= area_places.NEAR_DOTS and all(x[4] <= d["reach"] for x in d["dots"])
    assert {"sure", "list"}.isdisjoint(d)
    assert client.get(f"/api/near/{slug}", headers=BLR).json()["counts"]["hospitals"] == d["total"]  # one number everywhere
    assert client.get(f"/api/near/{slug}/parks", headers=BLR).status_code == client.get("/api/near/nowhere/hospitals", headers=BLR).status_code == 404

    page = client.get(f"/bengaluru/near/{slug}/hospitals").text
    assert "<General>" not in page
    says = html.unescape(re.search(r'name="description" content="(.*?)"', page).group(1))
    assert says.startswith(f"{d['total']} hospitals and clinics within 3 km of ") and f"Close by: {d['first']['name']} (" in says and len(says) <= 160
    assert f"<h2>Hospitals ({d['kinds'][0]['count']})</h2>" in page
    carried = json.loads(re.search(r'<script[^>]*id="page-data"[^>]*>(.*?)</script>', page, re.S).group(1))["data"]
    assert [v for k, v in carried if k == ["near-list", slug, "hospitals"]][0]["first"] == d["first"]


def test_kannada_pages_write_the_areas_beside_the_places_in_kannada(client, db, city):  # noqa: F811
    with locations.using("bengaluru"):
        db.execute(update(AreaPlace).values(locality="Azad Nagar"))
        db.execute(update(AreaPlace).where(AreaPlace.name == "Test Bank").values(locality="An Area Without A Kannada Name"))
    db.commit()
    en, kn = (client.get("/bengaluru/near/azad-nagar/banks-atms" + q).text.split('<div id="root">')[1].split("<script")[0] for q in ("", "?lang=kn"))
    assert "Other 1 — Azad Nagar ·" in en and "ಆಜಾದ್" not in en
    assert "Other 1 — ಆಜಾದ್ ನಗರ ·" in kn and "— Azad Nagar" not in kn
    assert "Test Bank — An Area Without A Kannada Name ·" in kn  # never spelled out by us
    nav = re.search(r"<nav.*?</nav>", kn, re.S).group(0)
    assert not re.search("[A-Za-z]", re.sub(r"<[^>]+>", "", nav)), nav
    rows = client.get("/api/near/azad-nagar/banks-atms", headers=BLR).json()["rows"]
    assert {r["area"]: r.get("area_local") for r in rows} == {"Azad Nagar": "ಆಜಾದ್ ನಗರ", "An Area Without A Kannada Name": None}


def test_a_name_an_editor_checks_shows_beside_the_places_at_once(client, db, city):  # noqa: F811
    with locations.using("bengaluru"):
        db.execute(update(AreaPlace).values(locality="Azad Nagar"))
    db.commit()

    def seen():
        return client.get("/api/near/azad-nagar/banks-atms", headers=BLR).json()["rows"][1]["area_local"]

    assert seen() == "ಆಜಾದ್ ನಗರ"
    here = db.scalar(select(Location.id).where(Location.slug == "bengaluru"))
    db.add(AreaName(location_id=here, name="Azad Nagar", name_local="ಆಝಾದ್ ನಗರ", checked_on=date(2026, 12, 31)))
    db.commit()
    try:
        area_places.load_names(db)
        assert seen() == "ಆಝಾದ್ ನಗರ"
    finally:
        area_places._with_names.clear()
        area_places._checked_names = {}
