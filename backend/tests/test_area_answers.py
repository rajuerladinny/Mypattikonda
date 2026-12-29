"""The places named at the top of an area page: only ones whose own name says what they are."""

import gzip
import json
import re
from pathlib import Path

import pytest
from sqlalchemy import update

from app import area_answers, area_places, locations
from app.models import Location
from tests.test_city import HOODI, _place
from tests.test_saved_area_pages import BLR, _forget
from tests.test_seo import site  # noqa: F401

LAT, LON = HOODI


@pytest.mark.parametrize("category, name", [
    ("hospitals", "Liberty Hospitals"), ("hospitals", "Primary Health Centre, Baptist Palem"), ("hospitals", "Geetha Nursing Home"),
    ("pharmacies", "Sravani Medicals"), ("pharmacies", "MedPlus"), ("pharmacies", "Apollo Pharmacy"),
    ("schools", "Nalanda Vidya Niketan"), ("schools", "Zphs Thotagaruvu"), ("banks-atms", "Axis Bank ATM"), ("kirana", "DMart"), ("kirana", "More"),
])
def test_a_name_that_says_so(category, name):
    assert area_answers.says_so(category, name)


@pytest.mark.parametrize("category, name", [
    ("hospitals", "Ap Govt Grameen Cattle Hospital"), ("hospitals", "Port Hospital Bus Stop"), ("hospitals", "Trust Hospital Blood Bank"),
    ("hospitals", "Siddhardha Multi Speciality Dental Hospital"), ("hospitals", "Khyathi Eye Hospital"), ("hospitals", "Zoo Hospital-ER"),
    ("hospitals", "Vijaya Diagnostic Centre"), ("hospitals", "Dr. A | Best Oncologist | Hospital"), ("hospitals", "RKTurramAcupuncture"),
    ("pharmacies", "Apollo Pharmacy Kodumur"), ("pharmacies", "Fabindia Home"), ("schools", "AECC Study abroad Consultants"),
    ("schools", "Great Oaks Play School"), ("schools", "SVOH school ground"), ("banks-atms", "Muthoot FinCorp Gold Loan"),
    ("banks-atms", "Axis bank loan processing center"), ("kirana", "More For You"), ("kirana", "Mangalore Fish Mart"),
])
def test_a_name_that_doesnt(category, name):
    assert not area_answers.says_so(category, name)


def test_metro_list_is_the_planners():
    root = Path(__file__).resolve().parents[2]
    planner = re.findall(r'\("([^"]+)", (1[23]\.\d+), (7[78]\.\d+)\)', (root / "wasm/metro/src/data.rs").read_text(encoding="utf-8"))
    ours = json.loads((root / "data/metro-stations.json").read_text(encoding="utf-8"))["stations"]
    assert [(n, float(a), float(b)) for n, a, b in planner] == [(s["name"], s["lat"], s["lon"]) for s in ours]
    assert all(re.search(r"[\u0c80-\u0cff]", s["name_local"]) for s in ours)


def test_stations_of_the_town():
    with locations.using("vijayawada"):
        assert [(r["kind"], r["dist"] // 1000) for r in area_answers.travel(16.49805, 80.65378)] == [("railway", 4), ("bus", 4)]
    with locations.using("bengaluru"):
        assert area_answers.travel(12.97329, 77.64047)[0]["name"] == "Indiranagar"
        assert area_answers.travel(13.3, 77.2) == []  # too far from any metro to be an answer


@pytest.fixture
def city(db, site, tmp_path, monkeypatch):  # noqa: F811
    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    db.commit()
    locations.refresh(db)
    names = {"hospitals": ["Test Dental Clinic", "Test Cattle Hospital", "Test <General> Hospital"], "banks-atms": ["Test Gold Loans", "Test Bank"]}
    places = [_place(f"ovt-r{i}", f"Test Darshini {i}", "restaurants", LAT, LON + i * 0.0002) for i in range(90)]
    for c, first in names.items():
        places += [_place(f"ovt-{c}{i}", n, c, LAT + 0.001 * (i + 1), LON) for i, n in enumerate(first + [f"Other {i}" for i in range(12)])]
    cdir = tmp_path / "city"
    cdir.mkdir()
    (cdir / "bengaluru.json.gz").write_bytes(gzip.compress(json.dumps({
        "area": "bengaluru-city", "town": "bengaluru", "kind": "city", "anchor": {"name": "Bengaluru", "lat": 12.9716, "lon": 77.5946},
        "localities": [{"name": "Azad Nagar", "name_kn": "ಆಜಾದ್ ನಗರ", "lat": LAT, "lon": LON}], "places": places}).encode()))
    monkeypatch.setattr(area_places, "CITY", cdir)
    _forget()
    area_places.sync_city(db)
    yield
    _forget()


def test_the_page_names_them_first(client, city):
    d = client.get("/api/near/azad-nagar", headers=BLR).json()
    assert [(a["category"], a["name"]) for a in d["answers"]] == [("hospitals", "Test <General> Hospital"), ("banks-atms", "Test Bank")]
    page = client.get("/bengaluru/near/azad-nagar").text
    description = re.search(r'<meta name="description" content="(.*?)"', page).group(1)
    assert description.startswith("Close to Azad Nagar: Test &lt;General&gt; Hospital (300 m), Test Bank (200 m).")
    assert "<h2>Close to Azad Nagar</h2>" in page and "Straight-line distance" in page and "<General>" not in page
    kn = client.get("/bengaluru/near/azad-nagar?lang=kn").text
    # A shared area page shows its own name in the picture; an area that doesn't exist shows the town's.
    assert "share.jpg?v=" in page and "card=near/azad-nagar" in page and "lang=kn&amp;card=near/azad-nagar" in kn
    pictures = [client.get(f"/api/brand/bengaluru/share.jpg?card={c}").content for c in ("near/azad-nagar", "near/no-such-area", "near/../x", "")]
    assert pictures[0] != pictures[3] and pictures[1] == pictures[2] == pictures[3]
    assert "ಆಜಾದ್ ನಗರ ಹತ್ತಿರದಲ್ಲೇ: Test" in kn and "300 ಮೀ" in kn and not re.search(r"[\u0c00-\u0c7f]", re.search(r'<meta name="description" content="(.*?)"', kn).group(1))


def test_a_city_with_several_main_stations_gives_the_nearest():
    with locations.using("hyderabad"):
        def near(lat, lon):
            return [(x["kind"], x["name"]) for x in area_answers.travel(lat, lon)]

        assert near(17.4400, 78.4980) == [("railway", "Secunderabad station"), ("bus", "Jubilee Bus Station (JBS), Secunderabad")]
        assert near(17.3616, 78.4747) == [("railway", "Nampally railway station"), ("bus", "Mahatma Gandhi Bus Station (MGBS), Hyderabad")]  # Charminar
        assert near(17.4948, 78.3250)[0] == ("railway", "Lingampally railway station")
