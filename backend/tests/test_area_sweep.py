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
    assert sw.address_verdict("Kanakapur", "MYSORE MAIN ROAD", "562117") == "other-town"


def test_local_places_and_food_styles_are_left_alone():
    # "Udupi" / "Hyderabad" in a name are styles of food; Whitefield's Vijayanagar and Battarahalli's
    # Banashankari Layout are local.
    assert sw.address_verdict("Udupi Garden Restaurant", "Bengaluru") is None
    assert sw.address_verdict("Green Hyderabad Biryani House", "") is None
    assert sw.address_verdict("ELV Healthcare", "Ground Floor Vijayanagar, Whitefield, Bengaluru 560066") is None
    assert sw.address_verdict("Theartofliving-Battarahalli", "Banashankari Layout, Hosabasavanapura, Battarahalli") is None


def test_the_swept_places_are_gone_or_hidden_in_the_kodigehalli_list():
    rows = json.loads((ROOT / "data/places/kodigehalli.json").read_text())["places"]
    places = {p["name"]: p for p in rows}
    assert not {p["id"] for p in rows} & {k for k, (v, _) in sw.REVIEWED.items() if v == "other-town"}
    # These specific Apollo and Bank branches were out of town. Other branches may be local.
    assert not {p["id"] for p in rows} & {"ovt-5742a370-7e46-4640-8b5e-", "ovt-2fb118e3-f999-46a0-9d31-"}
    for name in ("Gobble Grill", "Marudhar Pharma", "Narayana Hrudayalaya", "Okinawa"):
        assert places[name].get("check") is True


def test_reviews_do_not_transfer_to_same_named_branches():
    old = "ovt-96a50ee3-10a4-4d46-8f98-"
    rows = [{"id": old, "name": "Fresh Mart"}, {"id": "ovt-local", "name": "Fresh Mart"},
            {"id": "added-shop", "name": "Local"}, {"id": "ovt-verified", "name": "Local", "verified": True}]
    addr = {p["id"]: {"text": "Hassan", "postcode": ""} for p in rows[2:]}
    assert set(sw.sweep_verdicts(rows, addr)) == {old}


def test_pin_or_road_name_alone_cannot_hide_a_local_place():
    assert sw.address_verdict("Grocery", "Whitefield", "562117") is None
    assert sw.address_verdict("Grocery", "Old Mysore Road, Bengaluru") is None
    assert sw.address_verdict("Grocery", "Mysore Road, Hassan") == "other-town"
