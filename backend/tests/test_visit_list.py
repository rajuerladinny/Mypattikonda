"""The "Places to visit" page of any town, and the bus route pages that have no times yet."""

import json
from dataclasses import replace
from datetime import time

from app import locations, seo, trip_roads, visit_list
from app.models import BusDeparture, BusRoute, Photo, Place, Slide
from app.titles import ROOM, width
from sqlalchemy import select

from tests.test_seo import site  # noqa: F401


def _photo(db, slug, slide=False):
    """The test database has no photos: this place gets one, and a slide if asked."""
    place = db.scalar(select(Place).where(Place.slug == slug))
    photo = Photo(place_id=place.id, kind="landmark", storage_key="t/a.webp", variants=[{"width": w, "height": w, "key": f"t/a-{w}.webp"} for w in (480, 960)],
                  width=960, height=960, alt_text="Sample", credit="A photographer", permission_recorded=True, status="published")
    db.add(photo)
    db.flush()
    if slide:
        db.add(Slide(photo_id=photo.id, place_id=place.id, title_en=place.name_en, sort_order=-1, status="published"))
    db.commit()
    db.expire_all()
    return place


def _town(slug, **kw):
    return locations.using(replace(locations.default(), slug=slug, name_en=slug.title(), **kw))


def test_places_come_nearest_first_with_the_measured_road(client):
    d = client.get("/api/visit/page").json()
    by = {p["slug"]: p for p in d["places"]}
    far = [p["road_km"] or p["km"] for p in d["places"] if p["road_km"] or p["km"]]
    assert far == sorted(far) and by["kasapuram"]["road_km"] == 28 and by["mantralayam"]["road_km"] == 70
    # the two route planners disagree about the way to Tadipatri: no road number is shown
    assert by["tadipatri-bugga-ramalingeswara"]["road_km"] is None and by["tadipatri-bugga-ramalingeswara"]["km"] > 70
    assert "open" not in by["kasapuram"]  # its hours are a travel guide's, not the temple's


def test_the_best_known_place_is_the_towns_own_choice_or_not_claimed(db, client):
    assert (visit_list.data(db)["lead"], visit_list.data(db)["best"]) == (None, False)  # no photos at all
    _photo(db, "yaganti")
    d = visit_list.data(db)
    assert (d["lead"], d["best"]) == ("yaganti", False)  # the nearest with a photo, not called the best known
    _photo(db, "mantralayam", slide=True)
    d = visit_list.data(db)
    assert (d["lead"], d["best"]) == ("mantralayam", True)
    assert [p["slug"] for p in d["places"] if "summary" in p] == ["mantralayam"]
    copies = {p["slug"]: [v["width"] for v in p["photo"]["variants"]] for p in d["places"] if p["photo"]}
    assert copies == {"mantralayam": [480, 960], "yaganti": [480]}  # small cards get the small copy
    with _town("vijayawada"):  # the better known one, if it is there with a photo
        assert visit_list.first(db, [c.model_copy(update={"slug": "kanaka-durga-vijayawada"}) for c in visit_list.cards(db) if c.cover]) == "kanaka-durga-vijayawada"


def test_a_photo_is_shared_only_with_the_same_place_in_another_town(db, client):
    here = _photo(db, "mantralayam")
    copy = lambda **kw: Place(slug=kw.get("slug", "mantralayam"), latitude=kw.get("lat", here.latitude), longitude=here.longitude, photos=[])  # noqa: E731
    with db.no_autoflush:
        assert visit_list.shared_photos(db, [copy()])["mantralayam"].credit
        assert visit_list.shared_photos(db, [copy(lat=here.latitude + 0.1)]) == {}
        assert visit_list.shared_photos(db, [copy(slug="some-other-temple")]) == {}
    db.rollback()


def test_a_trip_that_takes_two_days_is_not_called_a_day_trip():
    assert trip_roads.name("Day trip to Mantralayam", 2, "en") == "Trip to Mantralayam"
    assert trip_roads.name("మంత్రాలయం ఒక్క రోజు యాత్ర", 2, "te") == "మంత్రాలయం యాత్ర"
    assert trip_roads.name("Day trip to Mantralayam", 1, "en") == "Day trip to Mantralayam"
    assert trip_roads.name("Mahanandi and Srisailam", 2, "en") == "Mahanandi and Srisailam"


def test_the_words_for_google_name_real_places_and_keep_a_fuller_title(db, client, site):  # noqa: F811
    page = seo.build("/visit", db, "en")
    assert page.title == "Places to visit near Pattikonda: temples, forts and trips"  # the one Google already shows
    assert "Mantralayam (70 km)" in page.description and "Kasapuram (28 km)" in page.description
    assert "మంత్రాలయం (70 కి.మీ.)" in seo.build("/visit", db, "te").description
    d = visit_list.data(db)
    for lang, plain in (("en", "Places to visit near Newtown"), ("te", "కొత్తూరు దగ్గర దర్శనీయ స్థలాలు"), ("kn", "ಹೊಸೂರು ಸಮೀಪ ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು")):
        title, _text = visit_list.words(d, lang, plain)
        assert title.startswith(plain + ": ") and width(title) <= ROOM
    assert visit_list.words({**d, "places": d["places"][:2]}, "en", "x") is None


def test_the_page_carries_its_own_list(client, site):  # noqa: F811
    text = client.get("/visit").text
    data = json.loads(text.split('id="page-data">')[1].split("</script>")[0])["data"]
    assert [v for k, v in data if k == ["visit-page"]][0]["places"]


def test_a_route_without_times_promises_none_until_it_has_them(db, client, site):  # noqa: F811
    route = db.scalar(select(BusRoute).where(BusRoute.slug == "pattikonda-to-gooty"))
    if route is None:
        route = BusRoute(slug="pattikonda-to-gooty", origin="Pattikonda", destination="Gooty", destination_te="గుత్తి", boarding_point="Pattikonda bus station",
                         operator="APSRTC", status="published")
        db.add(route)
    route.status, route.departures = "published", []
    db.commit()
    en, te = seo.build("/buses/pattikonda-to-gooty", db, "en"), seo.build("/buses/pattikonda-to-gooty", db, "te")
    assert en.title == "Pattikonda to Gooty bus: 37 km, where to board"
    assert te.title == "పత్తికొండ నుండి గుత్తి బస్సు: 37 కి.మీ., ఎక్కే చోటు"
    assert "Bus times are not added yet." in en.description and "ఇంకా చేర్చలేదు" in te.description
    assert en.found and not en.noindex
    route.departures = [BusDeparture(departs=time(7, 15))]
    db.commit()
    again = seo.build("/buses/pattikonda-to-gooty", db, "en")
    assert again.title == "Pattikonda to Gooty bus timings" and "not added yet" not in again.description
