"""scripts/area_sweep.py: places whose own address says they are somewhere else."""

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("area_sweep", ROOT / "scripts" / "area_sweep.py")
sw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sw)


def test_another_town_in_the_address_drops_the_place():
    assert sw.address_verdict("Apollo Pharmacy JN Road Dandeli", "No 19, JN South Road Uttara Kannada IN-KA") == "other-town"
    assert sw.address_verdict("Bank of Maharashtra", "Samayak Arcade, Penshan Hassan IN-KA") == "other-town"


def test_a_distant_part_of_bengaluru_or_a_branch_name_needs_residents():
    assert sw.address_verdict("Okinawa", "Block 4, Dr Rajkumar Road, Rajajinagar Bengaluru") == "far"
    assert sw.address_verdict("Nandhini Restaurant Jayanagar", "Bengaluru IN-KA") == "far"
    assert sw.address_verdict("Kanakapur", "MYSORE MAIN ROAD", "562117") is not None


def test_local_places_and_food_styles_are_left_alone():
    # "Udupi" / "Hyderabad" in a name are styles of food; Whitefield's Vijayanagar and Battarahalli's
    # Banashankari Layout are local.
    assert sw.address_verdict("Udupi Garden Restaurant", "Bengaluru") is None
    assert sw.address_verdict("Green Hyderabad Biryani House", "") is None
    assert sw.address_verdict("ELV Healthcare", "Ground Floor Vijayanagar, Whitefield, Bengaluru 560066") is None
    assert sw.address_verdict("Theartofliving-Battarahalli", "Banashankari Layout, Hosabasavanapura, Battarahalli") is None


def test_the_swept_places_are_gone_or_hidden_in_the_kodigehalli_list():
    places = {p["name"]: p for p in json.loads((ROOT / "data/places/kodigehalli.json").read_text())["places"]}
    for name in ("Apollo Pharmacy JN Road Dandeli", "Bank of Maharashtra", "Fresh and Honest Cafe"):
        assert name not in places
    for name in ("Gobble Grill", "Marudhar Pharma", "Narayana Hrudayalaya", "Okinawa"):
        assert places[name].get("check") is True
