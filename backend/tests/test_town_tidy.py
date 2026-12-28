"""scripts/town_tidy.py: the places of worship and stops of a town's list, without wrong kinds and repeats."""

import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import town_tidy  # noqa: E402


def row(i, name, kind, pos="overture", lat=15.8, cat="places-of-worship"):
    return {"id": str(i), "name": name, "category": cat, "type": kind, "pos": pos, "lat": lat, "lon": 78.0}


def test_the_kind_follows_the_name():
    for name, kind in (("Jain Swetamber Temple", "temple"), ("Astana-e-Rasheedia Dargah", "dargah"), ("Prardhana Mandiram Church", "church"),
                       ("Lal Masjid", "mosque"), ("Sri Uttaradi Math", "temple"), ("Hosanna Mandir Kurnool", "church")):
        assert town_tidy.worship_type(name, "church") == kind, name


def test_what_is_not_a_place_of_worship_or_a_stop_is_left_out():
    kept, gone = town_tidy.tidy([
        row(1, "Meghana Pooja Samagri", "temple"), row(2, "Ambedkar Nagar", "temple"), row(3, "venkaipalle", "temple", "osm"),
        row(4, "Platform 1", "rail", "osm", cat="transport-stops"), row(5, "Adoni railway station", "rail", cat="transport-stops"),
        row(6, "Adoni", "rail", "osm", cat="transport-stops"), row(7, "APSRTC Bus Station , Adoni", "bus", "osm", cat="transport-stops"),
        row(8, "Ambedkar Nagar", "school", cat="schools")])
    assert [(p["id"], p["type"]) for p in kept] == [("3", "temple"), ("6", "rail"), ("7", "stand"), ("8", "school")]
    assert len(gone) == 4


def test_a_place_entered_twice_is_kept_once_and_openstreetmap_wins():
    kept, _ = town_tidy.tidy([row(1, "Sri Rama Temple", "temple"), row(2, "Rama Temple", "temple", "osm", 15.802),
                              row(3, "Rama Temple", "temple", "osm", 15.9), row(4, "Masjid", "mosque", "osm"), row(5, "Masjid", "mosque", "osm")])
    assert [p["id"] for p in kept] == ["2", "3", "4", "5"]  # nameless ones can't be told apart, so both stay


def test_the_six_lists_are_tidied():
    for town in town_tidy.TOWNS:
        with gzip.open(ROOT / "data" / "places" / "city" / f"{town}.json.gz", "rt", encoding="utf-8") as fh:
            data = json.load(fh)
        assert town_tidy.tidy(data["places"], town if town == "vijayawada" else "") == (data["places"], []), town
        kinds = {p["type"] for p in data["places"] if p["category"] in ("places-of-worship", "transport-stops")}
        # Bus stands come from OpenStreetMap: Gurugram's first download is the next monthly refresh.
        first = town == "gurugram" and not data.get("osm_date")
        assert ({"temple"} if first else {"temple", "stand"}) <= kinds <= {"temple", "church", "mosque", "dargah", "stand", "bus", "rail"}


def test_home_visit_brands_nameless_pins_and_merged_banks_are_left_out():
    shop = lambda i, name, cat="salons": row(i, name, "x", cat=cat)  # noqa: E731
    kept, gone = town_tidy.tidy([
        shop(1, "Urban Company"), shop(2, "Shop"), shop(3, "Tea"), shop(4, "The Mobile Store"), shop(5, "KFC", "restaurants"),
        shop(6, "Andhra Bank", "banks-atms"), shop(7, "Union Bank of India", "banks-atms"), shop(8, "Ration shop"),
        row(9, "Masjid", "mosque", "osm")], "vijayawada")
    assert [p["id"] for p in kept] == ["4", "5", "7", "8", "9"] and len(gone) == 4


def test_entries_looked_at_by_hand_are_left_out_of_their_own_town_only():
    listed = town_tidy.left_out("vijayawada")
    data = json.load(gzip.open(ROOT / "data/places/city/vijayawada.json.gz"))
    assert listed and not {p["id"] for p in data["places"]} & set(listed)
    assert not town_tidy.left_out("gooty") and not set(town_tidy.left_out("kurnool")) & set(listed)


def test_two_names_on_the_map_become_the_first():
    kept, _ = town_tidy.tidy([row(1, "Jagadamba Cinemas;Jagadamba multiplex", "cinema", "osm")])
    assert [p["name"] for p in kept] == ["Jagadamba Cinemas"]


def test_a_city_list_leaves_out_area_centre_pins_hospital_doctors_and_repeats():
    def p(i, name, category="restaurants", lat=17.4, lon=78.4, pos="overture"):
        return {"id": f"ovt-{i}", "name": name, "category": category, "type": "x", "lat": lat, "lon": lon, "pos": pos}

    kinds = ["restaurants", "gyms-yoga", "salons", "colleges", "restaurants", "salons"]
    centre = [p(i, f"Place {i} here", k) for i, k in enumerate(kinds)]
    mall = [p(20 + i, f"Eatery number {i}", "restaurants", 17.41) for i in range(8)]  # one kind of place: a food court
    doctors = [p(40 + i, f"Dr. Name {i}", "hospitals", 17.42) for i in range(3)] + [p(50, "Dr. Alone Clinic", "hospitals", 17.43)]
    police = [p(60, "Market Police Station, Hyderabad City, Telangana State", "police", 17.44), p(61, "Market Police Station", "police", 17.445),
              p(62, "Police Station", "police", 17.45), p(63, "Market Police Station", "police", 17.5)]
    everything = centre + mall + doctors + police
    kept = {x["id"] for x in town_tidy.tidy(everything, "hyderabad")[0]}
    assert kept == {x["id"] for x in mall} | {"ovt-50", "ovt-61", "ovt-63"}
    # An OpenStreetMap position is someone's own mapping, and smaller towns keep places pinned near enough.
    assert {x["id"] for x in centre} <= {x["id"] for x in town_tidy.tidy([{**x, "pos": "osm"} for x in centre], "hyderabad")[0]}
    assert {x["id"] for x in centre} <= {x["id"] for x in town_tidy.tidy(everything, "vijayawada")[0]}


def test_no_city_file_has_an_entry_twice():
    """The database takes each entry once per list: a repeat would stop the site from starting."""
    for path in sorted((Path(__file__).resolve().parents[2] / "data" / "places" / "city").glob("*.json.gz")):
        ids = [p["id"] for p in json.load(gzip.open(path))["places"]]
        assert len(ids) == len(set(ids)), path.name
    row = {"id": "ovt-1", "name": "Pharmacy opposite Post Office", "type": "x", "lat": 17.4, "lon": 78.4, "pos": "overture"}
    assert len(town_tidy.tidy([{**row, "category": "pharmacies"}, {**row, "category": "post-offices"}], "gooty")[0]) == 1
