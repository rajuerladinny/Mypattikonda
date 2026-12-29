"""A town's home page names a hospital, medical shop, bank and the bus station close by."""

from types import SimpleNamespace as P

from app import area_answers


def _row(name, type_="x"):
    return (0, False, P(name=name, type=type_))


def test_only_places_whose_name_says_what_they_are():
    near = {"hospitals": [_row("Sample Eye Hospital"), _row("Sample Dental Clinic"), _row("Sample Hospital")],
            "banks-atms": [_row("Sample Gold Loans"), _row("Sample Bank ATM")], "pharmacies": []}
    assert [t[2].name for t in area_answers.named(near)] == ["Sample Hospital", "Sample Bank ATM"]


def test_a_bus_station_is_never_a_roadside_stop():
    stops = [_row("Sample Village Bus Stop", "bus"), _row("Sample Stand", "stand"), _row("Sample Bus Station", "stand")]
    assert area_answers.bus_station(stops)[2].name == "Sample Bus Station"
    assert area_answers.bus_station(stops[:2]) is None


def test_far_from_the_town_there_is_nothing(client):
    r = client.get("/api/nearby/close", params={"lat": 8.0883, "lon": 77.5385}, headers={"X-Location": "bengaluru"})
    assert r.status_code == 200 and r.json()["places"] == []
