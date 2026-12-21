from dataclasses import replace
from datetime import date

import pytest

from app import area_places, city_search, locations
from app.models import AreaPlace, ShopPosition


def add(db, ref, lat, **kw):
    data = dict(ref_id=ref, area="sample-city", list="retail", name="Fixture Blue",
                category="pharmacies", type="store", locality="Testville", band=500,
                lat=lat, lon=77.0, pos_source="osm", pos_accuracy=10)
    db.add(AreaPlace(**(data | kw)))
    db.flush()


@pytest.mark.parametrize("slug", ["bengaluru", "hyderabad", "vijayawada", "visakhapatnam"])
def test_city_search_respects_visibility_and_distance(db, slug, monkeypatch):
    monkeypatch.setattr(area_places, "city_of", lambda _: {"localities": [
        {"name": "Testville", "name_local": "పరీక్షనగర్"}]})
    add(db, "wrong-town", 12)
    town = locations.get(slug)
    with locations.using(replace(town, status="published")):
        add(db, "local", 12.001, area="local")
        add(db, "copy", 12.0012)
        add(db, "branch", 12.025)
        add(db, "inactive", 12, active=False)
        add(db, "review", 12, check=True)
        add(db, "closed", 12, gone_on=date.today())
        add(db, "moved", 12.02, name="Fixture Green")
        db.add(ShopPosition(ref_id="moved", lat=12.002, lon=77, source="editor", saved_on=date.today()))
        db.flush()

        def ids(q, km):
            query = city_search.CityQuery(q=q, lat=12, lon=77, km=km)
            return [r["id"] for r in city_search.search(db, query)]

        assert ids("fixture", 1) == ["local", "moved"]
        assert ids("fixture", 2) == ["local", "moved"]
        for km in (3, 5, 10):
            assert ids("pharmacy Testville", km) == ["local", "moved", "branch"]
        assert ids("ఔషధం", 1) == []
        assert ids("మందుల పరీక్షనగర్", 1) == ids("ಔಷಧಾಲಯಗಳು", 1) == ["local", "moved"]
        assert ids("%_", 3) == []
        assert ids("Fixture Bl", 3) == [row["id"] for row in area_places.nearby(db, 12, 77, 3000)
                                        if row["name"] == "Fixture Blue"]
    with locations.using(replace(town, status="draft")):
        assert city_search.search(db, city_search.CityQuery(q="fixture")) == []


def test_search_endpoint(client, db, monkeypatch):
    city = replace(locations.get("bengaluru"), status="published")
    monkeypatch.setitem(locations._cache, city.slug, city)
    with locations.using(city):
        add(db, "public", 12)
        db.commit()
    headers = {"X-Location": city.slug}
    response = client.post("/api/city-search", headers=headers, json={"q": "fixture"})
    assert response.status_code == 200
    assert "no-store" in response.headers["cache-control"]
    assert response.json()["items"][0]["id"] == "public"
    assert response.json()["items"][0]["metres"] is None
    for extra in ({"km": 1}, {"lat": 12}, {"lat": 12, "lon": 77, "km": 8}):
        assert client.post("/api/city-search", headers=headers, json={"q": "fixture", **extra}).status_code == 422
    assert client.post("/api/city-search", json={"q": "fixture"}).json()["items"] == []


def test_smart_keywords_keep_locality_and_reject_empty_intent(db):
    with locations.using(replace(locations.get("bengaluru"), status="published")):
        add(db, "blue", 12, locality="Hoodi")
        add(db, "other", 12.02, locality="Whitefield")
        add(db, "books", 12, locality="Hoodi", category="schools", name="Green Academy")
        add(db, "food", 12, locality="Hoodi", category="kirana", name="Value Basket")

        def ids(q):
            return {row["id"] for row in city_search.search(db, city_search.CityQuery(q=q))}

        for query in ("medical shop near Hoodi", "PHARMACYY in Hoodi", "pharmcy Hoodi",
                      "Hoodi pharamcy", "medicine nearby Hoodi", "మందుల షాపు Hoodi",
                      "ಮೆಡಿಕಲ್ ಸ್ಟೋರ್ Hoodi", "chemist near Hoodi"):
            assert ids(query) == {"blue"}, query
        assert ids("super market near me") == {"food"}
        assert ids("scools around Hoodi") == {"books"}
        assert ids("grocery store near Whitefield") == set()
        assert ids("near me") == ids("nearby") == ids("pharmacy 87") == set()
        assert ids("pharmacy near me") == {"blue", "other"}


def test_hours_and_category_rank(db, monkeypatch):
    monkeypatch.setattr(city_search, "BENGALURU_HOURS", {"known": "09:00-18:00"})
    with locations.using(replace(locations.get("bengaluru"), status="published")):
        add(db, "incidental", 12, name="A college of pharmacy", category="colleges")
        add(db, "known", 12.02, name="Zen")
        add(db, "hidden", 12, name="Zed", decided="hidden")
        for i in range(25):
            add(db, f"other-{i}", 12, name=f"Blue {i}")
        hits = city_search.search(db, city_search.CityQuery(q="pharmacy"))
        assert len(hits) == 24
        assert all(hit["id"].startswith("other-") for hit in hits)
        query = city_search.CityQuery(q="pharmacy", with_hours=True)
        assert [(hit["id"], hit["hours"]) for hit in city_search.search(db, query)] == [
            ("known", "09:00-18:00")]
        assert not city_search.search(db, city_search.CityQuery(q="pharmacy", with_hours=True,
                                                               lat=12, lon=77, km=1))
    with locations.using(replace(locations.get("hyderabad"), status="published")):
        add(db, "known", 12)
        assert not city_search.search(db, query)


def test_corrected_positions_at_kodigehalli_boundary(db):
    import math

    lat, lon = 13.004874, 77.730565

    def north(metres):
        return lat + math.degrees(metres / 6371000)

    with locations.using(replace(locations.get("bengaluru"), status="published")):
        for ref, original, corrected in [
            ("edge", 2999, None), ("outside", 3001, None),
            ("moved-in", 4500, 500), ("moved-out", 100, 3500), ("new-pin", None, 900),
        ]:
            add(db, ref, north(original) if original else None, lon=lon, name="Boundary " + ref)
            if corrected:
                db.add(ShopPosition(ref_id=ref, lat=north(corrected), lon=lon,
                                    source="editor", saved_on=date.today()))
        add(db, "suppressed", north(100), lon=lon, name="Boundary hidden", decided="hidden")
        db.flush()
        for km, expected in [(3, {"edge", "moved-in", "new-pin"}),
                             (5, {"edge", "outside", "moved-in", "moved-out", "new-pin"})]:
            query = city_search.CityQuery(q="Boundary", lat=lat, lon=lon, km=km)
            assert {h["id"] for h in city_search.search(db, query)} == expected
            assert {h["id"] for h in area_places.nearby(db, lat, lon, km * 1000)
                    if h["name"].startswith("Boundary ")} == expected


def test_alias_scope_and_publication(db):
    from sqlalchemy import select
    from app import services
    from app.models import Category, Place

    for slug in ("bengaluru", "hyderabad"):
        with locations.using(replace(locations.get(slug), status="published")):
            add(db, "value", 12, name="ValueBasket")
            add(db, "hidden-value", 13, name="ValueBasket", decided="hidden")
            category = db.scalar(select(Category).where(Category.status == "published"))
            for status in ("published", "draft"):
                db.add(Place(name_en="ValueBasket", status=status, category_id=category.id,
                             slug="value-" + status))
            db.flush()
            term = "The Daily Shop"
            hits = city_search.search(db, city_search.CityQuery(q=term))
            assert [row["id"] for row in hits] == (["value"] if slug == "bengaluru" else [])
            stmt = services.public_places_query().where(services.search_condition(term))
            assert [row.slug for row in db.scalars(stmt).unique()] == (
                ["value-published"] if slug == "bengaluru" else [])
