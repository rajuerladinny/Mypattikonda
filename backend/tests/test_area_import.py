"""scripts/area_import.py: build an area list from OpenStreetMap and Overture, merging duplicates."""

import csv
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("area_import", ROOT / "scripts" / "area_import.py")
ai = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ai)

ANCHOR = (13.0, 77.7)


def osm(i, name, lat, lon, **tags):
    return {"type": "node", "id": i, "lat": lat, "lon": lon, "tags": {"name": name, **tags}}


def overture_csv(tmp_path, rows):
    p = tmp_path / "ov.csv"
    with p.open("w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["id", "name", "category", "lat", "lon", "confidence"])
        w.writerows(rows)
    return p


def test_bands_lists_and_names():
    assert [ai.band(m) for m in (40, 100, 101, 260, 999, 1001)] == [100, 100, 250, 500, 1000, 1250]
    assert (ai.list_for("schools"), ai.list_for("kirana"), ai.list_for("apartments")) == ("education", "retail", "places")
    assert ai.same_name(ai.norm("Sri Balaji Rosewoods Apartments"), ai.norm("Balaji Rosewoods"))
    assert not ai.same_name(ai.norm("Sai"), ai.norm("Sai Baba Temple"))  # too short to match inside a longer name


def test_osm_rows_keep_only_our_categories_and_apartment_like_names():
    els = [osm(1, "Green Pharmacy", 13.001, 77.7, amenity="pharmacy"),
           osm(2, "Kodigehalli", 13.002, 77.7, landuse="residential"),  # a whole village, not an apartment
           osm(3, "Lake View Residency", 13.003, 77.7, building="apartments"),
           osm(4, "St Mary's Church", 13.004, 77.7, amenity="place_of_worship", religion="christian"),
           osm(5, "Far Away Clinic", 13.2, 77.7, amenity="clinic"),
           osm(6, "Car Showroom", 13.001, 77.701, shop="car_parts")]
    rows = ai.from_osm(els, ANCHOR, 5000)
    assert [(r["name"], r["category"], r["type"]) for r in rows] == [
        ("Green Pharmacy", "pharmacies", "pharmacy"), ("Lake View Residency", "apartments", "apartment"),
        ("St Mary's Church", "places-of-worship", "church")]
    assert rows[0]["id"] == "osm-node-1"


def test_merge_prefers_osm_and_confidence_decides_the_list(tmp_path):
    ov = overture_csv(tmp_path, [
        ["a" * 30, "Green Pharmacy", "pharmacy_and_drug_store", 13.0012, 77.7, 0.95],  # same place, 22 m away
        ["b" * 30, "Cake Corner", "restaurant", 13.005, 77.7, 0.97],  # bakery by its name
        ["c" * 30, "Maybe Tiffins", "restaurant", 13.006, 77.7, 0.6],  # low confidence: review
        ["d" * 30, "Sunrise Apartments", "real_estate_service", 13.007, 77.7, 0.92]])
    rows = ai.from_osm([osm(1, "Green Pharmacy", 13.001, 77.7, amenity="pharmacy")], ANCHOR, 5000)
    merged = ai.merge(rows + ai.from_overture(ov, ANCHOR, 5000))
    by = {r["name"]: r for r in merged}
    assert len(merged) == 4 and by["Green Pharmacy"]["src"] == {"osm", "overture"} and by["Green Pharmacy"]["lat"] == 13.001
    assert by["Cake Corner"]["category"] == "bakeries" and by["Sunrise Apartments"]["category"] == "apartments"
    assert [ai.confidence(by[n]) for n in ("Green Pharmacy", "Cake Corner", "Maybe Tiffins")] == ["high", "medium", None]
    p = ai.place(by["Cake Corner"], "Testpur")
    assert p["pos"] == "overture" and p["acc"] == 50 and p["area"] == "Testpur" and p["list"] == "retail"


def test_written_file_is_a_valid_area_file(tmp_path, monkeypatch):
    cache = tmp_path / "osm.json"
    cache.write_text(json.dumps({"node/7": {"lat": 13.001, "lon": 77.7, "amenity": "school", "name": "Testpur Public School"}}))
    out = tmp_path / "places" / "testpur.json"
    out.parent.mkdir()
    monkeypatch.setattr(sys, "argv", ["area_import", "--area", "testpur", "--town", "bengaluru", "--name", "Testpur",
                                      "--anchor", "13.0,77.7", "--osm", str(cache), "--out", str(out)])
    ai.main()
    data = json.loads(out.read_text())
    assert data["area"] == "testpur" and data["anchor"]["lat"] == 13.0
    (p,) = data["places"]
    assert p == {"id": "osm-node-7", "name": "Testpur Public School", "category": "schools", "type": "school", "area": "Testpur",
                 "band": 250, "list": "education", "lat": 13.001, "lon": 77.7, "pos": "osm", "acc": 30, "confidence": "high",
                 "sources": ["osm"]}
    assert json.loads((out.parent / "review" / "testpur.json").read_text()) == []
