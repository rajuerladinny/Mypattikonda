"""Draft cities can preview sourced landmarks without sharing records."""

import ast
from pathlib import Path

from sqlalchemy import select

from app import locations, town_landmarks
from app.models import Place


def test_one_landmark_list_per_city():
    # A duplicate dictionary key silently masks earlier city entries at import time.
    tree = ast.parse(Path(town_landmarks.__file__).read_text(encoding="utf-8"))
    lists = next(node.value for node in tree.body if isinstance(node, ast.AnnAssign)
                 and isinstance(node.target, ast.Name) and node.target.id == "LANDMARKS")
    keys = [ast.literal_eval(key) for key in lists.keys]
    assert len(set(keys)) == len(keys)
    for rows in town_landmarks.LANDMARKS.values():
        assert len({row["slug"] for row in rows}) == len(rows)


def test_city_previews_keep_editor_changes_and_town_boundaries(client, db):
    town_landmarks.seed(db)
    for city, count in (("hyderabad", 8), ("visakhapatnam", 17)):
        assert locations.get(city).status == "draft"
        with locations.using(city):
            slugs = [row["slug"] for row in town_landmarks.LANDMARKS[city] if row["category"] != "landmarks"]
            places = db.scalars(select(Place).where(Place.slug.in_(slugs))).all()
            assert len(places) >= count
            assert all(p.name_te and p.source and ("https://" in p.source) for p in places)
        listed = client.get("/api/places?group=visit&limit=60", headers={"X-Location": city}).json()["items"]
        if city == "visakhapatnam":
            assert {"ramakrishna-beach", "vuda-park", "kailasagiri", "submarine-museum",
                    "tu-142-aircraft-museum"} <= set(slugs)
        assert set(slugs) <= {p["slug"] for p in listed}
    with locations.using("hyderabad"):
        db.scalar(select(Place).where(Place.slug == "charminar")).summary = "Editor update"
        db.commit()
    town_landmarks.seed(db)
    path = "/api/places/charminar"
    assert client.get(path, headers={"X-Location": "hyderabad"}).json()["summary"] == "Editor update"
    assert client.get(path, headers={"X-Location": "visakhapatnam"}).status_code == 404
