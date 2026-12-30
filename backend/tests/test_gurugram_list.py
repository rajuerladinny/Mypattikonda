"""Gurugram's place list: inside the district's border (Delhi is next door), and only real areas, each under one name."""

import gzip
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import city_import  # noqa: E402

CITY = ROOT / "data" / "places" / "city"


def test_the_border_leaves_delhi_out_and_other_towns_alone():
    cyber_city, dwarka = {"lat": 28.4950, "lon": 77.0890}, {"lat": 28.5921, "lon": 77.0460}
    assert city_import.inside("gurugram", [cyber_city, dwarka]) == [cyber_city]
    assert city_import.inside("hyderabad", [cyber_city, dwarka]) == [cyber_city, dwarka]


def test_only_sectors_and_known_areas_each_under_one_name():
    at = {"lat": 28.4812, "lon": 77.0970}
    names = ["Sector 56", "Sector 9A", "DLF I", "DLF Phase 1", "The Icon", "HUDA Sector 27", "Sikanderpur"]
    rows = [{"name": n, **at} for n in names] + [{"name": "Sikanderpur", "lat": 28.40198, "lon": 76.95633}]
    kept = city_import.known_areas("gurugram", rows)
    assert [r["name"] for r in kept] == ["Sector 56", "Sector 9A", "DLF Phase 1", "DLF Phase 1", "Sikanderpur"]
    assert kept[-1]["lat"] == at["lat"]
    assert city_import.known_areas("kurnool", rows) == rows


def test_manesar_numbers_its_own_sectors():
    rows = [{"name": "Sector 5", "lat": 28.4804, "lon": 77.0191}, {"name": "Sector 5", "lat": 28.3674, "lon": 76.9267},
            {"name": "Sector 86", "lat": 28.3980, "lon": 76.9440}]
    assert [r["name"] for r in city_import.known_areas("gurugram", rows)] == ["Sector 5", "IMT Manesar Sector 5", "Sector 86"]


def test_the_list_itself():
    data = json.load(gzip.open(CITY / "gurugram.json.gz"))
    known = json.loads((CITY / "area-names.json").read_text(encoding="utf-8"))["gurugram"]
    good = {v for v in known.values() if isinstance(v, str)}
    assert data["town"] == "gurugram" and data["lang"] == "hi"
    assert len(data["places"]) > 10_000
    assert city_import.inside("gurugram", data["places"]) == data["places"]
    for name in (loc["name"] for loc in data["localities"]):
        assert name in good or re.fullmatch(r"(IMT Manesar )?Sector \d+[A-Z]?", name), name
    assert len({p["id"] for p in data["places"]}) == len(data["places"])
    at = {loc["name"]: loc for loc in data["localities"]}
    assert at["Sector 5"]["lon"] > 77 > at["IMT Manesar Sector 5"]["lon"]
