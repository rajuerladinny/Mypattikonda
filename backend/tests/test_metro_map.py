"""The metro page of a city with a map of its stations (data/metro/<town>.json)."""

import pytest

from app import area_answers, locations, metro_map
from app.area_places import _metres
from app.routers.pages import section_paths

HERE = {"X-Location": "gurugram"}


@pytest.mark.parametrize("town", [f.stem for f in metro_map.FOLDER.glob("*.json")])
def test_a_station_file_fits_its_town(town):
    data, here = metro_map.of(town), locations.get(town)
    ids = [s["id"] for s in data["stations"]]
    assert len(ids) == len(set(ids)) and town in locations.METRO
    assert {i for x in data["lines"] for i in x["stops"]} == set(ids)  # every station is on a line, every stop is known
    at = {s["id"]: (s["lat"], s["lon"]) for s in data["stations"]}
    for x in data["lines"]:
        assert len(x["stops"]) == len(set(x["stops"]))
        assert all(200 < _metres(*at[a], *at[b]) < 5000 for a, b in zip(x["stops"], x["stops"][1:]))  # none is pinned far off
        assert set(x.get("joins", [])) <= set(x["stops"])
    assert all(_metres(*p, here.latitude, here.longitude) < 30_000 for p in at.values())


def test_the_wrong_pin_of_the_old_name_is_not_used():
    data = metro_map.of("gurugram")
    assert not [s for s in data["stations"] if "HUDA" in s["name"]]
    s = next(s for s in data["stations"] if s["id"] == "millennium-city-centre")
    assert _metres(s["lat"], s["lon"], 28.4592693, 77.0724192) < 60  # Wikipedia's point; the wrong pin is in Udyog Vihar
    assert metro_map.lines_of(data, "sikanderpur") == ["Yellow Line", "Rapid Metro"]


def test_the_page_is_on_the_menu_and_in_the_town_page_list(client, db):
    assert client.get("/api/sections", headers=HERE).json()["metro"] == 1
    assert client.get("/api/sections", headers={"X-Location": "hyderabad"}).json()["metro"] == 0
    with locations.using("gurugram"):
        assert "metro" in section_paths(db)
        body = metro_map.body()
    assert "Sikanderpur (सिकंदरपुर)" in body and "Rapid Metro" in body
    assert metro_map.of("bengaluru") is None  # its page is the journey planner


def test_an_area_page_gives_the_nearest_station():
    with locations.using("gurugram"):
        metro = [x for x in area_answers.travel(28.4705, 77.0930) if x["kind"] == "metro"]
        assert [x["name"] for x in metro] == ["Phase 1"]
        assert not [x for x in area_answers.travel(28.30, 76.90) if x["kind"] == "metro"]  # too far to be an answer
    with locations.using("bengaluru"):
        assert [x["kind"] for x in area_answers.travel(12.99507, 77.75777)][0] == "metro"
    with locations.using("hyderabad"):
        assert not [x for x in area_answers.travel(17.44, 78.38) if x["kind"] == "metro"]
