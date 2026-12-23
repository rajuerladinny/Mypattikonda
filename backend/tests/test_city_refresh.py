"""scripts/city_refresh.py: comparing two city lists and keeping ids Overture changed (no network)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import city_refresh as cr  # noqa: E402


def _p(id_, name, cat="pharmacies", lat=12.99, lon=77.71, area="Hoodi"):
    return {"id": id_, "name": name, "category": cat, "lat": lat, "lon": lon, "area": area}


def test_compare_counts_and_keeps_renumbered_places():
    old = {"places": [_p("a", "Apollo Pharmacy"), _p("b", "Closed Medicals"), _p("c", "Old Name"),
                      _p("d", "Moved Clinic", "hospitals"), _p("e", "Same Place")],
           "localities": [{"name": "Hoodi"}]}
    new = {"places": [_p("a", "Apollo Pharmacy"), _p("c", "New Name"), _p("d", "Moved Clinic", "hospitals", lat=12.995),
                      _p("x", "Same Place", lat=12.9901), _p("n", "Brand New Store", "kirana")],
           "localities": [{"name": "Hoodi"}, {"name": "Mahadevapura"}]}
    assert cr.keep_ids(old, new) == 1  # "Same Place", 11 m away, keeps its old id
    assert [p["id"] for p in new["places"]] == ["a", "c", "d", "e", "n"]
    d = cr.compare(old, new)
    assert (d["before"], d["after"], d["new"], d["gone"], d["moved"], d["renamed"]) == (5, 5, 1, 1, 1, 1)
    assert d["per_category"]["kirana"] == {"before": 0, "after": 1, "new": 1, "gone": 0}
    assert d["localities"]["new"] == ["Mahadevapura"] and not d["too_big_a_loss"]
    text = cr.summary_md("bengaluru", "2026-11-18.0", "2026-12-16.0", d | {"kept_ids": 1})
    assert "release **2026-12-16.0**" in text and "| pharmacies |" in text and "Brand New Store (Hoodi)" in text


def test_refuses_a_big_drop():
    old = {"places": [_p(str(i), f"Shop {i}") for i in range(300)]}
    new = {"places": [_p(str(i), f"Shop {i}") for i in range(200)]}
    d = cr.compare(old, new)
    assert d["too_big_a_loss"] == ["all places", "pharmacies"]
    assert "Big drop in: all places, pharmacies" in cr.summary_md("bengaluru", "", "r", d)


def test_an_area_entered_twice_keeps_the_pin_that_has_its_local_name():
    import city_import

    here = (16.5, 80.6)
    rows = [{"name": "Auto Nagar", "kind": "suburb", "lat": 16.5, "lon": 80.6},
            {"name": "Auto Nagar", "kind": "hamlet", "lat": 16.51, "lon": 80.61, "name_te": "ఆటోనగర్"}]
    for order in (rows, rows[::-1]):
        (one,) = city_import.picker(order, here, 9000)
        assert one["name_te"] == "ఆటోనగర్" and one["lat"] == 16.5
    whole = city_import.WHOLE_ADDRESS
    assert whole.search("Dwaraka Nagar, Visakhapatnam, Andhra Pradesh, India Ph: 0891") and whole.search("behind vizag central")
    assert not [s for s in ("Beach Road", "Sector 1 MVP", "Kommadi 100 Feet Rd", "Philip Street") if whole.search(s)]
    named = city_import.named([{"name": "Gunadala"}, {"name": "Yerrupalem", "name_te": "యర్రబాలె౦"}, {"name": "Elsewhere"}, {"name": "Sector 10", "name_te": "సెక్టార్ ౧౦"}], "vijayawada")
    assert [r.get("name_te") for r in named] == ["గుణదల", "యర్రబాలెం", None, "సెక్టార్ 10"]
