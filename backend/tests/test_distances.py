"""Road distances: the data file, the pages for search engines, one main page per pair, and the sitemap."""
import re
from dataclasses import replace
from pathlib import Path

from app import distances, locations, main_copy, services, titles
from tests.test_seo import site  # noqa: F401

WORDS = Path(__file__).parents[2] / "frontend/src/pages/distance/index.tsx"


def test_every_distance_was_measured_twice_and_is_possible():
    data = distances._data()
    seen = set()
    for p in distances.pairs():
        a, b = (data["places"][p[x]] for x in "ab")
        one, two = p["checks"]
        assert abs(one - two) <= 0.05 * min(one, two) + 0.1, p
        assert min(one, two) - 3 <= p["km"] <= max(one, two) + 3, p
        straight = services.haversine_km(*a["point"], *b["point"])
        assert straight <= p["km"] + 1 and p["km"] < straight * 2.6, p  # no road is shorter than a straight line
        assert p.get("other_km", 999) > p["km"]
        assert p["town"] in {"gooty", "anantapur", "adoni", "guntakal", "kurnool", "bengaluru", "pattikonda"}
        assert all(re.fullmatch(r"[a-z-]+", p[x]) for x in "ab")
        seen.add(frozenset((p["a"], p["b"])))
    assert len(seen) == len(distances.pairs()), "a pair is listed twice"
    assert re.fullmatch(r"\d{4}-\d\d-\d\d", data["measured"])


def test_every_title_fits_a_search_result_with_its_distance():
    for p in distances.pairs():
        for lang in ("en", "te", *(["kn"] if distances.kannada(p) else [])):
            title = titles.fit(distances.title(p, lang), [" · Mana Ooru", ""])
            assert titles.width(title) <= titles.ROOM and str(p["km"]) in title, title


def test_the_page_says_the_same_as_the_screen():
    screen = WORDS.read_text(encoding="utf-8")
    assert all(w in screen for words in distances.THROUGH.values() for w in words)


def test_a_distance_page_answers_in_its_title(client, site):  # noqa: F811
    r = client.get("/distance/pattikonda-to-srisailam")
    assert r.status_code == 200
    assert "<title>Pattikonda to Srisailam distance: about 265 km by road" in r.text
    assert "through Dornala" in r.text and "There and back: about 530 km" in r.text
    te = client.get("/distance/pattikonda-to-srisailam?lang=te").text
    assert "<title>పత్తికొండ నుండి శ్రీశైలం దూరం: సుమారు 265 కి.మీ." in te
    assert "6 గంటల 40 నిమిషాలు" in te
    assert client.get("/distance/nowhere-to-gooty").status_code == 404
    turned = client.get("/distance/srisailam-to-pattikonda?lang=te", follow_redirects=False)
    assert turned.status_code == 301 and turned.headers["location"] == "/distance/pattikonda-to-srisailam?lang=te"
    assert "/distance/pattikonda-to-srisailam" in client.get("/distance").text


def test_each_pair_has_one_main_page(client, site):  # noqa: F811
    listed = client.get("/sitemap-pattikonda.xml").text
    assert "/distance/pattikonda-to-srisailam<" in listed and "/distance<" in listed
    assert "/distance/gooty-to-kasapuram" not in listed  # Gooty's own


def test_the_copy_in_another_town_names_the_main_page():
    class Nothing:  # no guides, schemes or places
        def scalars(self, *_):
            return []

    pattikonda = locations.default()
    out = main_copy._copies(Nothing(), [pattikonda, replace(pattikonda, slug="gooty")])
    assert out[("pattikonda", "/distance/gooty-to-kasapuram")].slug == "gooty"
    assert ("gooty", "/distance/gooty-to-kasapuram") not in out
    assert out[("gooty", "/distance/pattikonda-to-adoni")].slug == "pattikonda"
    assert ("gooty", "/distance/kurnool-to-srisailam") not in out  # Kurnool isn't live here: each keeps its own


def test_trips_and_places_give_road_distances(client, site):  # noqa: F811
    place = client.get("/visit/kasapuram").text
    assert "Gooty to Kasapuram distance: about 34 km by road" in place
    trip = client.get("/visit/trips/kasapuram-day-trip").text
    assert re.search(r'<meta name="description" content="[^"]*Pattikonda to Kasapuram distance: about 28 km by road\.', trip)


def test_pattikondas_centre_is_in_the_town_everywhere(client):
    """Distances, weather and "nearest town" start here; it was 2.4 km from the bus stand once."""
    import re
    from pathlib import Path

    from app.config import Settings
    from app.services import haversine_km

    p = client.get("/api/locations").json()[0]
    centre = (p["latitude"], p["longitude"])
    assert p["slug"] == "pattikonda" and haversine_km(*centre, 15.39426, 77.49843) < 0.5  # the bus stand in OpenStreetMap
    assert centre == (Settings.model_fields["town_lat"].default, Settings.model_fields["town_lng"].default)
    src = Path(__file__).parents[2] / "frontend/src"
    for file, find in (("ooru.tsx", r'latitude: (15\.\d+), longitude: ([\d.]+)'), ("pages/Visit.tsx", r"TOWN = \{ lat: ([\d.]+), lng: ([\d.]+)"),
                       ("pages/MapPage.tsx", r"\?\? (15\.\d+), town\.longitude \?\? ([\d.]+)")):
        assert tuple(map(float, re.search(find, (src / file).read_text()).groups())) == centre, file
