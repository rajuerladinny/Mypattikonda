"""scripts/town_civic.py: petrol bunks, post offices, police stations and cinemas, without wrong entries and repeats."""

import csv
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import town_civic as tc  # noqa: E402
import town_tidy  # noqa: E402

M = 1 / 111195  # a metre, in degrees of latitude


def found(tmp_path, *overture, osm=()):
    """(name, category) kept from rows of (name, Overture category, metres north of the centre, confidence)."""
    path = tmp_path / "o.csv"
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["id", "name", "category", "lat", "lon", "confidence"])
        w.writerows([f"id{i}", name, cat, 15 + m * M, 78, conf] for i, (name, cat, m, conf) in enumerate(overture))
    elements = [{"type": "node", "id": i, "lat": 15 + m * M, "lon": 78, "tags": {"name": name, "amenity": amenity, "brand": by}}
                for i, (name, amenity, m, by) in enumerate(osm)]
    return tc.rows(elements, path, (15, 78), 9000, "kurnool")


def names(rows):
    return sorted(r["name"] for r in rows)


def test_a_place_counts_only_when_its_name_says_so():
    for source, name, cat in (
        ("gas_station", "Siddham Filling Station - Bharat Petroleum", "petrol-bunks"), ("gas_station", "Indian Traders Paints and Hardware", None),
        ("gas_station", "Renuka Ellamma Temple", None), ("electronics_store", "HP World", None),
        ("natural_gas_utility_provider", "Indane - Sudarshan", None),
        ("shipping_or_delivery_service", "Balaji Nagar Post Office", "post-offices"), ("shipping_or_delivery_service", "DTDC Courier", None),
        ("police_station", "Kurnool 4th Town Police Station", "police"), ("government_office", "Guntakal 2 Town Ps .", "police"),
        ("police_station", "Police Training College", None), ("police_station", "Andhra Pradesh Special Police Force Station", None),
        ("police_station", "Collectorate Circle", None), ("police_station", "Police Head Quarters", None),
        ("movie_theater", "Lakshmi Takies Pattikonda", "cinemas"), ("movie_theater", "S.M.B Function Hall, Adoni", None),
        ("movie_theater", "movie with aditya", None), ("music_venue", "Municipal Open Air Theatre", None),
        ("electronics_store", "Samsung Store - Raj Talkies Road", None)):
        assert tc.category(source, name) == cat, name


def test_the_number_of_a_town_station():
    for name, n in (("II Town Police Station", 2), ("Police Station-Two Town", 2), ("Kurnool 4th Town Police Station", 4),
                    ("Anantapuram 2 town police", 2), ("One Town Police Station", 1), ("Gooty Town Police Station", None)):
        assert tc.number(name) == n, name


def test_low_confidence_and_far_away_are_left_out(tmp_path):
    assert names(found(tmp_path, ("Nirmal Talkies", "movie_theater", 0, .42), ("Far Talkies", "movie_theater", 9500, .9),
                       ("Near Talkies", "movie_theater", 100, .5))) == ["Near Talkies"]


def test_repeats_are_kept_once_and_openstreetmap_wins(tmp_path):
    rows = found(tmp_path, ("Indianoil", "gas_station", 120, .94), ("Hindustan Petroleum", "gas_station", 60, .95), ("Gutti Petrol Bank", "gas_station", 65, .97),
                 osm=(("Indian Oil", "fuel", 0, ""),))
    assert names(rows) == ["Hindustan Petroleum", "Indian Oil"]  # the nameless company's entry is the bunk beside it
    rows = found(tmp_path, ("II Town Police Station", "police_station", 0, .6), ("Police Station-Two Town", "police_station", 150, .5),
                 ("One Town Police Station", "police_station", 200, .7), ("Traffic Police Station", "police_station", 210, .6))
    assert names(rows) == ["II Town Police Station", "One Town Police Station", "Traffic Police Station"]


def test_the_company_can_be_in_a_tag_of_its_own(tmp_path):
    assert names(found(tmp_path, ("Hindustan Petroleum", "gas_station", 50, .95), osm=(("chowrastha", "fuel", 0, "india oil"),))) \
        == ["Hindustan Petroleum", "chowrastha"]


def test_cinemas_twins_stay_apart_and_new_names_replace_old(tmp_path):
    rows = found(tmp_path, ("Gowri Theater", "movie_theater", 0, .95), ("Ganga Talkies", "movie_theater", 12, .88),
                 ("BIG Cinemas", "movie_theater", 1000, .9), ("V megha", "movie_theater", 1009, .69),
                 ("UV Celluloids - Anand Cine Complex", "movie_theater", 2005, .91), ("Anand Cine Complex", "movie_theater", 2041, .91),
                 osm=(("V Mega Talkies", "cinema", 2000, ""),))
    assert names(rows) == ["Ganga Talkies", "Gowri Theater", "V Mega Talkies", "V megha"]


def test_the_six_lists_have_them_once_each():
    for town in town_tidy.TOWNS:
        with gzip.open(ROOT / "data" / "places" / "city" / f"{town}.json.gz", "rt", encoding="utf-8") as fh:
            places = [p for p in json.load(fh)["places"] if p["category"] in tc.CATEGORIES]
        assert {"petrol-bunks", "police", "cinemas"} <= {p["category"] for p in places}, town
        assert {(p["category"], p["type"]) for p in places} <= {*tc.CATEGORIES.items(), ("petrol-bunks", "cng")}
        assert len({p["id"] for p in places}) == len(places)
        assert all(p["list"] == "places" and p["pos"] in ("osm", "overture") for p in places)
