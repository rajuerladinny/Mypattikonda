"""Draft cities can preview sourced landmarks without sharing records."""

from sqlalchemy import select

from app import locations, town_landmarks
from app.models import Place


def test_city_previews_keep_editor_changes_and_town_boundaries(client, db):
    town_landmarks.seed(db)
    for city, count in (("hyderabad", 8), ("visakhapatnam", 5)):
        assert locations.get(city).status == "draft"
        with locations.using(city):
            slugs = [row["slug"] for row in town_landmarks.LANDMARKS[city]]
            places = db.scalars(select(Place).where(Place.slug.in_(slugs))).all()
            assert len(places) >= count
            assert all(p.name_te and ".gov.in/" in p.source for p in places)
        listed = client.get("/api/places?group=visit&limit=60", headers={"X-Location": city}).json()["items"]
        assert set(slugs) <= {p["slug"] for p in listed}
    with locations.using("hyderabad"):
        db.scalar(select(Place).where(Place.slug == "charminar")).summary = "Editor update"
        db.commit()
    town_landmarks.seed(db)
    path = "/api/places/charminar"
    assert client.get(path, headers={"X-Location": "hyderabad"}).json()["summary"] == "Editor update"
    assert client.get(path, headers={"X-Location": "visakhapatnam"}).status_code == 404
