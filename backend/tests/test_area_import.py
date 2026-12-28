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


def test_misfiled_apartments_go_to_review_and_rescue_marks_them_check(tmp_path):
    ov = overture_csv(tmp_path, [
        ["e" * 30, "Advaitham Apartments", "historic_site", 13.008, 77.7, 0.56],  # an apartment filed as a historic site
        ["f" * 30, "Sunrise Realty Homes", "real_estate_service", 13.009, 77.7, 0.9],  # an estate agent: never
        ["g" * 30, "Sai Residency", "hotel", 13.010, 77.7, 0.9],  # a hotel's category is believed
        ["h" * 30, "Blue Meadows", "historic_site", 13.011, 77.7, 0.1],  # too unsure to ask residents about
        ["i" * 30, "Old Fort Woods", "", 13.012, 77.7, 0.5]])
    merged = ai.merge(ai.from_overture(ov, ANCHOR, 5000))
    by = {r["name"]: r for r in merged}
    assert by["Advaitham Apartments"]["misfiled"] and ai.confidence(by["Advaitham Apartments"]) is None
    assert "Sunrise Realty Homes" not in by or ai.confidence(by["Sunrise Realty Homes"]) is None
    assert by["Sai Residency"]["category"] == "hotels-lodges"  # a hotel stays a hotel
    area = tmp_path / "area.json"
    area.write_text(json.dumps({"area": "t", "town": "bengaluru", "notes": ["first"], "places": [
        {"id": "x", "name": "Old Fort Woods", "category": "apartments", "type": "apartment", "area": "T", "band": 1500, "list": "places"}]}))
    found = ai.rescue(merged, area, "T", "2026-12-15")
    assert [p["name"] for p in found] == ["Advaitham Apartments"]  # Old Fort Woods is already listed
    data = json.loads(area.read_text())
    added = data["places"][-1]
    assert added["check"] is True and added["category"] == "apartments" and added["pos"] == "overture" and added["batch"] == 1
    assert "confidence" not in added and len(data["notes"]) == 2
    assert ai.rescue(merged, area, "T", "2026-12-15") == []  # running it again adds nothing


def test_fill_adds_hardware_shops_the_list_is_missing(tmp_path):
    rows = ai.from_osm([osm(1, "Pooja Hardware", 13.001, 77.7, shop="hardware"),
                        osm(2, "Ultra Sofas", 13.002, 77.7, shop="furniture")], ANCHOR, 5000)
    assert {r["name"]: (r["category"], r["type"]) for r in rows} == {
        "Pooja Hardware": ("home-hardware", "hardware"), "Ultra Sofas": ("home-hardware", "furniture")}
    ov = overture_csv(tmp_path, [
        ["a" * 30, "Krishna Glass Plywood and Hardware", "hardware_home_and_garden_store", 13.003, 77.7, 0.68],
        ["b" * 30, "Krishan Light and Electrical", "hardware_home_and_garden_store", 13.004, 77.7, 0.64],
        ["c" * 30, "Mamatha Hardware", "hardware_home_and_garden_store", 13.005, 77.7, 0.4],  # unsure: residents check
        ["d" * 30, "Neo Nippon Paint (India) Private Limited", "hardware_home_and_garden_store", 13.006, 77.7, 0.85],  # an office
        ["e" * 30, "Conic Electronics", "hardware_home_and_garden_store", 13.007, 77.7, 0.9],  # not hardware
        ["f" * 30, "Shivam Nursery", "hardware_home_and_garden_store", 13.008, 77.7, 0.9],
        ["g" * 30, "Sri Ram Paints", "shopping", 13.009, 77.7, 0.6],  # a broad category: the name decides
        ["h" * 30, "Old Hardware", "hardware_home_and_garden_store", 13.010, 77.7, 0.1]])  # too unsure
    merged = ai.merge(rows + ai.from_overture(ov, ANCHOR, 5000))
    area = tmp_path / "area.json"
    area.write_text(json.dumps({"area": "t", "town": "bengaluru", "notes": ["first"], "places": [
        {"id": "x", "name": "Pooja Hardware", "category": "home-hardware", "type": "hardware", "area": "T", "band": 250, "list": "retail"}]}))
    found = ai.fill(merged, area, "T", "2026-12-15", "home-hardware")
    by = {p["name"]: p for p in found}
    assert set(by) == {"Ultra Sofas", "Krishna Glass Plywood and Hardware", "Krishan Light and Electrical", "Mamatha Hardware",
                       "Sri Ram Paints"}  # Pooja Hardware is already listed
    assert by["Krishan Light and Electrical"]["type"] == "lighting" and by["Sri Ram Paints"]["type"] == "hardware" and by["Ultra Sofas"]["pos"] == "osm"
    assert by["Mamatha Hardware"]["check"] is True and "check" not in by["Krishna Glass Plywood and Hardware"]
    assert all(p["list"] == "retail" and p["batch"] == 1 and "confidence" not in p for p in found)
    assert ai.fill(merged, area, "T", "2026-12-15", "home-hardware") == []  # running it again adds nothing


def test_fill_leaves_out_street_names_web_addresses_and_misfiled_shops():
    assert ai.only_a_place_name("Ramamurthy Nagar") and not ai.only_a_place_name("Celeb's")
    assert not ai.only_a_place_name("Biggies Burger: AECS Layout")
    for name in ("gonative.live", "Lenskart.com", "SMOOR Chocolates", "Priya Cycle Mart", "Cue Hunter Snooker Lounge",
                 "OYO 10918 Home Coorg Coffee Nest", "Green Valley Homestay"):
        assert ai.FILL_SKIP.search(name), name
    for name in ("Meghana Foods", "Sri Venkateshwara Provision Store", "Apollo Pharmacy", "Cafe Coffee Day", "Coorg Bakery and Sweets", "Joyous Toys"):
        assert not ai.FILL_SKIP.search(name), name


def test_closed_banks_stay_out_of_kodigehallis_list():
    """Merged into Indian Bank and Union Bank in 2020; taken out on the owner's word, 28 December 2026."""
    names = [p["name"] for p in json.loads((ai.ROOT / "data" / "places" / "kodigehalli.json").read_text(encoding="utf-8"))["places"]]
    assert len(names) > 3000 and not [n for n in names if "Allahabad Bank" in n or "Andhra Bank" in n]
    assert ai.FILL_SKIP.search("Andhra Bank Whitefield") and not ai.FILL_SKIP.search("Union Bank of India")


def test_tailors_laundry_and_phone_repair_are_found_by_tag_and_name():
    assert ai.repairs_type("laundry_service", "Spin Cycles") == "laundry"
    assert ai.repairs_type("shopping", "Vivek Tailors") == "tailor"
    assert ai.repairs_type("electronics_store", "Sri Durga mobiles") == "mobile"
    assert ai.repairs_type("shopping", "Sigosoft Mobile Apps") is None  # software company
    assert ai.repairs_type("automotive_service", "Sparkle Car Wash") is None
    assert ai.repairs_type("restaurant", "Mobile Dosa Cart") is None  # only broad categories are read by name
    rows = ai.from_osm([{"type": "node", "id": 1, "lat": 13.0050, "lon": 77.7306, "tags": {"name": "Raju Tailors", "shop": "tailor"}},
                        {"type": "node", "id": 2, "lat": 13.0051, "lon": 77.7306, "tags": {"name": "Emmanuel Electrical Service", "shop": "mobile_phone"}}],
                       (13.004874, 77.730565), 5000)
    assert [(r["category"], r["type"]) for r in rows] == [("repairs-services", "tailor"), ("repairs-services", "electrician")]


def test_a_kind_guessed_only_from_the_name_waits_for_residents(tmp_path):
    """Overture had a Coorg OYO pinned in Kodigehalli with no category; "Coffee" in its name made it a café."""
    csv_file = tmp_path / "o.csv"
    csv_file.write_text("id,name,category,lat,lon,confidence\n"
                        "a1,Vidur Cafe,,13.0050,77.7306,0.85\n"
                        "a2,Cafe Coffee Day,cafe,13.0051,77.7307,0.85\n", encoding="utf-8")
    rows = {r["name"]: r for r in ai.from_overture(csv_file, (13.004874, 77.730565), 5000)}
    assert rows["Vidur Cafe"]["guessed"] and not rows["Cafe Coffee Day"]["guessed"]
