"""The finder of wrong places suggests; it never changes a list (scripts/odd_places.py)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import city_refresh  # noqa: E402
import odd_places  # noqa: E402

AREAS = [{"name": "HSR Layout", "lat": 12.912, "lon": 77.638}, {"name": "K.R Market", "lat": 12.962, "lon": 77.576},
         {"name": "Bengaluru", "lat": 12.97, "lon": 77.59}, {"name": "Yelahanka", "lat": 13.1, "lon": 77.596}]


def place(name, category, lat=12.9626, lon=77.5727, area="K.R Market"):
    return {"id": name, "name": name, "category": category, "lat": lat, "lon": lon, "area": area}


def found(*places):
    return {p["name"]: kind for p, kind, _ in odd_places.odd(list(places), AREAS)}


def test_companies_and_milk_booths_are_not_places_to_eat():
    assert found(place("Silikal India Pvt Ltd", "restaurants"), place("Nandini milk products", "restaurants"),
                 place("Epson Pvt. Ltd.", "hospitals")) == {
        "Silikal India Pvt Ltd": "kind", "Nandini milk products": "kind", "Epson Pvt. Ltd.": "kind"}


def test_a_name_that_says_what_it_is_stays():
    assert not found(place("Adyar Ananda Bhavan Sweets India Pvt Ltd", "restaurants"), place("The Thickshake Factory", "restaurants"),
                     place("Nandini Grand", "restaurants"), place("Aster Hospitals Private Limited", "hospitals"))


def test_a_branch_pinned_far_from_the_area_in_its_name():
    assert found(place("Bangalore - HSR Layout, 27th Main", "banks-atms"), place("Junior Kuppanna Hosur", "restaurants")) == {
        "Bangalore - HSR Layout, 27th Main": "place", "Junior Kuppanna Hosur": "place"}
    assert not found(place("Canara Bank - HSR Layout", "banks-atms", 12.915, 77.64, "HSR Layout"),
                     place("State Bank of India, Bengaluru", "banks-atms", 13.1, 77.6, "Yelahanka"),
                     place("Apollo Clinic - HSR Layout", "hospitals", area="HSR Layout Sector 2"))


def test_an_odd_space_in_a_name_hides_nothing():
    assert not found(place("Octa\u00a0fit\u00a0private limited", "gyms-yoga"))


def test_the_monthly_update_lists_only_new_ones():
    old = {"places": [place("Silikal India Pvt Ltd", "restaurants")], "localities": AREAS}
    new = {"places": [*old["places"], place("Epson Pvt. Ltd.", "hospitals"), place("City Hospital", "hospitals")], "localities": AREAS}
    odd = city_refresh.new_odd(old, new)
    assert len(odd) == 1 and odd[0].startswith("Epson Pvt. Ltd. (hospitals, K.R Market)")
    text = city_refresh.summary_md("bengaluru", "a", "b", city_refresh.compare(old, new) | {"odd": odd})
    assert "New places to check: 1" in text and "Epson" in text


def test_what_was_left_out_by_hand_is_in_no_list():
    for town in odd_places.ALL:
        data = odd_places.load(town)
        assert not {p["id"] for p in data["places"]} & set(odd_places.left_out(town)), town
