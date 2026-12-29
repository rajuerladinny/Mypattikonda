"""Bengaluru's metro station pages: the data, the text for search engines, the API and what is offered in the sitemap."""

import json
import re
from pathlib import Path

import pytest

from app import area_answers, locations, metro_stations
from app.routers.pages import _town_pages
from tests.sitemaps import whole_sitemap
from tests.test_area_answers import city  # noqa: F401  (fixture)
from tests.test_seo import site  # noqa: F401  (fixture)

BLR = {"X-Location": "bengaluru"}
ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(autouse=True)
def bengaluru():
    with locations.using("bengaluru"):
        yield


def test_lines_agree_with_the_planner_and_the_fares():
    d = metro_stations.data()
    names = {s["name"]: s for s in d["stations"]}
    rust = (ROOT / "wasm/metro/src/data.rs").read_text(encoding="utf-8")
    fares = json.loads((ROOT / "frontend/src/components/metroFares.json").read_text(encoding="utf-8"))
    for x in d["lines"]:
        stops = re.search(rf'id: "{x["id"]}".*?stations: &\[(.*?)\]', rust, re.S).group(1)
        assert x["stops"] == re.findall(r'"([^"]+)"', stops)
        ids = [names[s]["fare"] for s in x["stops"]]
        assert fares["lines"][x["id"]] in (ids, ids[::-1])
        for a, b in zip(x["stops"], x["stops"][1:]):  # neighbours are a train stop apart
            a, b = names[a], names[b]
            from app.area_places import _metres
            assert 500 < _metres(a["lat"], a["lon"], b["lat"], b["lon"]) < 2500, (a["name"], b["name"])
    assert len(names) == len({s["slug"] for s in d["stations"]}) == 88
    assert str(len(names)) in metro_stations.INDEX["en"][1] and str(len(names)) in metro_stations.INDEX["kn"][1]


def test_before_after_and_changes():
    majestic = metro_stations.lines_of("majestic-kempegowda")
    assert [x["id"] for x in majestic] == ["purple", "green"]
    assert majestic[0]["before"]["name"] == "Central College" and majestic[0]["after"]["name"] == "City Railway Station"
    assert metro_stations.lines_of("whitefield-kadugodi")[0]["before"] is None
    assert area_answers.travel(12.92951, 77.58014)[0]["name"] == "Jayanagar"  # was South End Circle


def test_page_and_api(client, city):  # noqa: F811
    page = client.get("/bengaluru/metro/indiranagar").text
    assert "<title>Indiranagar metro station: hospitals, ATMs, food nearby" in page
    assert '"SubwayStation"' in page and "Swami Vivekananda Road" in page and "card=metro/indiranagar" in page
    kn = client.get("/bengaluru/metro/indiranagar?lang=kn").text
    assert "ಇಂದಿರಾನಗರ ಮೆಟ್ರೋ ನಿಲ್ದಾಣ" in kn and 'hreflang="kn-IN"' in kn
    index = client.get("/bengaluru/metro").text
    assert index.count("/bengaluru/metro/") >= 88 and "What is" not in index.split("<title>")[1].split("</title>")[0]
    s = client.get("/api/metro/stations/indiranagar", headers=BLR).json()
    assert s["fare"] and s["lines"][0]["after"]["name"] == "Halasuru"
    assert len(client.get("/api/metro/stations", headers=BLR).json()["stations"]) == 88
    assert client.get("/bengaluru/metro/nowhere").status_code == client.get("/api/metro/stations/nowhere", headers=BLR).status_code == 404


def test_only_bengaluru(client, site):  # noqa: F811
    assert client.get("/metro/indiranagar").status_code == 404
    assert client.get("/api/metro/stations").json() == {"lines": [], "stations": []}
    assert client.get("/gurugram/metro/indiranagar").status_code == 404


def test_quiet_stations_are_open_but_not_offered(client, db, city):  # noqa: F811
    paths = metro_stations.paths()
    assert len(paths) == 88 - sum(1 for s in metro_stations.data()["stations"] if s.get("few")) >= 80
    offered = {p for p, _ in _town_pages(db)}
    assert "/metro" in offered and set(paths) <= offered and "/metro/silk-institute" not in offered
    assert "noindex" in client.get("/bengaluru/metro/silk-institute").text
    assert not re.search(r'name="robots" content="noindex', client.get("/bengaluru/metro/indiranagar").text)
    text = whole_sitemap(client)
    assert "/bengaluru/metro/indiranagar</loc>" in text and "/metro/silk-institute" not in text


def test_link_pictures(client, city):  # noqa: F811
    a, b, none = (client.get(f"/api/brand/bengaluru/share.jpg?card={c}").content for c in ("metro/indiranagar", "metro/jayanagar", "metro/nowhere"))
    assert len({a, b, none}) == 3 and none == client.get("/api/brand/bengaluru/share.jpg").content
