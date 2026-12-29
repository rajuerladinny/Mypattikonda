"""Road distances: the data file, the pages for search engines, one main page per pair, and the sitemap."""
import re
from dataclasses import replace
from pathlib import Path

from sqlalchemy import update

from app import distances, locations, main_copy, services, titles
from app.models import Location
from tests.test_seo import site  # noqa: F401

WORDS = Path(__file__).parents[2] / "frontend/src/pages/distance/index.tsx"


def test_every_distance_was_measured_twice_and_is_possible():
    data = distances._data()
    seen = set()
    for p in distances.pairs():
        if distances.is_station(p):
            continue
        a, b = (data["places"][p[x]] for x in "ab")
        one, two = p["checks"]
        assert abs(one - two) <= 0.05 * min(one, two) + 0.1, p
        assert min(one, two) - 3 <= p["km"] <= max(one, two) + 3, p
        straight = services.haversine_km(*a["point"], *b["point"])
        assert straight <= p["km"] + 1 and p["km"] < straight * 2.6, p  # no road is shorter than a straight line
        assert p.get("other_km", 999) > p["km"]
        assert p["town"] in {"gooty", "anantapur", "adoni", "guntakal", "kurnool", "bengaluru", "pattikonda", "vijayawada", "visakhapatnam", "hyderabad"}
        assert all(re.fullmatch(r"[a-z-]+", p[x]) for x in "ab")
        seen.add(frozenset((p["a"], p["b"])))
    assert len(seen) == len([p for p in distances.pairs() if not distances.is_station(p)]), "a pair is listed twice"
    assert re.fullmatch(r"\d{4}-\d\d-\d\d", data["measured"])


def test_every_title_fits_a_search_result_with_its_distance():
    for p in distances.pairs():
        for lang in ("en", "te", *(["kn"] if distances.kannada(p) else [])):
            title = titles.fit(distances.title(p, lang), [" · Mana Ooru", ""])
            assert titles.width(title) <= titles.ROOM and str(p.get("km") or p["walk_km"]) in title, title


def test_every_station_was_measured_both_ways_by_two_planners():
    data, names = distances._data(), []
    found = [p for p in distances.pairs() if distances.is_station(p)]
    assert {p["town"] for p in found} == {"adoni", "anantapur", "guntakal", "visakhapatnam", "gooty", "kurnool", "vijayawada"}
    for p in found:
        a, b = (data["places"][p[x]] for x in "ab")
        straight = services.haversine_km(*a["point"], *b["point"])
        assert p["b"] == p["town"] and p.get("km") or p.get("walk_km") and p["road"][0] < p["road"][1], p
        for km, checks in ((p.get("km"), p.get("checks")), (p.get("walk_km"), p.get("walk_checks"))):
            if km:
                assert len(checks) == 4 and all(abs(x - km) <= 0.15 for x in checks) and straight - 0.05 <= km < straight * 2.6, p
        assert p["slug"] == f"{p['a']}-to-bus-stand"
        names += [p["slug"], *p["also"]]
    assert len(names) == len(set(names))


def test_the_page_says_the_same_as_the_screen():
    screen = WORDS.read_text(encoding="utf-8")
    assert all(w in screen for words in distances.THROUGH.values() for w in words)
    station = WORDS.with_name("Station.tsx").read_text(encoding="utf-8")
    assert all(w in station for w in distances.TWO)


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


def test_a_station_page_answers_by_road_and_on_foot(client, site):  # noqa: F811
    r = client.get("/distance/adoni-railway-station-to-bus-stand")
    assert r.status_code == 200 and "<title>Adoni railway station to bus stand distance: 2.1 km" in r.text
    assert "about 2.1 km by road and about 1.8 km on foot. The walk takes about 25 minutes." in r.text
    assert "the same from the bus stand to the railway station" in r.text
    te = client.get("/distance/adoni-railway-station-to-bus-stand?lang=te").text
    assert "ఆదోని రైల్వే స్టేషన్" in re.search("<title>(.*?)</title>", te)[1] and "2.1 కి.మీ." in te
    walk = client.get("/distance/vijayawada-railway-station-to-bus-stand").text
    assert "bus stand: 1.3 km on foot" in walk and "By vehicle it is 2 to 3 km" in walk
    assert "two railway stations" in client.get("/distance/gooty-fort-railway-station-to-bus-stand").text
    for asked, right in (("adoni-bus-stand-to-railway-station", "adoni-railway-station-to-bus-stand"),
                         ("gooty-railway-station-to-bus-stand", "gooty-junction-railway-station-to-bus-stand")):
        turned = client.get(f"/distance/{asked}?lang=te", follow_redirects=False)
        assert turned.status_code == 301 and turned.headers["location"] == f"/distance/{right}?lang=te"


def test_bus_and_train_pages_lead_to_the_station_page(client, site, monkeypatch):  # noqa: F811
    monkeypatch.setattr(distances, "stations", lambda town: [p for p in distances.pairs() if p.get("slug", "").startswith("adoni")])
    for page in ("/buses", "/trains", "/buses?lang=te"):
        assert "/distance/adoni-railway-station-to-bus-stand" in client.get(page).text


def test_stations_come_last_and_stay_out_of_the_about_page():
    from app import town_facts

    assert [distances.is_station(p) for p in distances.of_town("gooty")][-3:] == [False, True, True]
    with locations.using(replace(locations.default(), slug="adoni")):
        near = [r["slug"] for r in town_facts.roads()]
    assert "adoni-to-mantralayam" in near and not any("station" in x for x in near)


def test_every_pair_of_our_nearby_towns_has_a_distance():
    from itertools import combinations

    have = {frozenset((p["a"], p["b"])) for p in distances.pairs() if not distances.is_station(p)}
    towns = ("pattikonda", "adoni", "guntakal", "gooty", "kurnool", "anantapur")
    assert [x for x in combinations(towns, 2) if frozenset(x) not in have] == []


def test_a_towns_list_is_nearest_first_and_says_so_in_its_description():
    with locations.using(replace(locations.default(), slug="vijayawada", name_en="Vijayawada")):
        mine = [p for p in distances.of_town("vijayawada") if not distances.is_station(p)]
        assert [p["km"] for p in mine] == sorted(p["km"] for p in mine) and len(mine) >= 8
        told = distances.summary("en")
        assert told.startswith("By road from Vijayawada: ") and f"{distances.place(distances.other(mine[0], 'vijayawada'))['name'][0]} {mine[0]['km']} km" in told
    with locations.using(replace(locations.default(), slug="gurugram")):
        assert distances.summary("en") is None


def test_a_kannada_town_gets_kannada_names():
    from app import bus_page, town_facts

    with locations.using(replace(locations.default(), slug="bengaluru", second_lang="kn")):
        roads = town_facts.roads(99)
        assert len(roads) >= 8 and all(re.search("[\u0c80-\u0cff]", r["name_te"]) for r in roads), roads
        assert bus_page.trains() == []  # Anantapur's station is no help to somebody in Bengaluru
        assert all(distances.kannada(p) for p in distances.pairs() if p["town"] == "bengaluru")
        assert distances.title(distances.get("bengaluru-to-mysuru"), "kn").startswith("ಬೆಂಗಳೂರು – ಮೈಸೂರು ದೂರ")


def test_search_finds_a_distance_either_way_round(client):
    items = {i["url"]: i for i in client.get("/api/search-index").json()["items"] if i["kind"] == "distance"}
    one = items["/distance/pattikonda-to-kurnool"]
    assert {"Pattikonda to Kurnool distance", "Kurnool to Pattikonda distance"} <= set(one["names"]) and one["sub_en"].endswith("km by road")
    assert "Kurnool" in one["keywords"] and "Pattikonda" not in one["keywords"]


def test_no_distance_is_much_longer_than_going_through_another_measured_place():
    """The planners like fast highways: Adoni to Anantapur came out as 155 km where everybody drives 125 through Pattikonda."""
    km = {}
    for p in distances.pairs():
        if not distances.is_station(p):
            km[p["a"], p["b"]] = km[p["b"], p["a"]] = sum(p["checks"]) / 2
    best, spots = dict(km), {a for a, _ in km}
    for m in spots:
        for a in spots:
            for b in spots - {a}:
                if (a, m) in best and (m, b) in best:
                    best[a, b] = min(best.get((a, b), 1e9), best[a, m] + best[m, b])
    assert [(a, b, round(k), round(best[a, b])) for (a, b), k in km.items() if best[a, b] < k * 0.95] == []


def test_a_draft_citys_own_roads_stay_out_of_the_open_towns(client, db, site):  # noqa: F811
    db.execute(update(Location).where(Location.slug == "hyderabad").values(status="draft"))
    db.commit()
    locations.refresh(db)
    assert "hyderabad-to-warangal" not in client.get("/sitemap-kurnool.xml").text
    assert "/hyderabad/distance/" not in client.get("/kurnool/distance/kurnool-to-hyderabad").text
    with locations.using("hyderabad"):
        assert distances.summary("en").startswith("By road from Hyderabad: Secunderabad station 9 km, Shamshabad airport 23 km, Yadagirigutta 61 km")
