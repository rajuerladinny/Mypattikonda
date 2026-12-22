from datetime import timedelta

from app import services as svc


def test_demo_shop_is_public_and_marked_fictional(client):
    r = client.get("/api/places/demo")
    assert r.status_code == 200
    body = r.json()
    assert body["is_fictional"] is True
    assert body["verified"] is False
    assert [o["title"] for o in body["offerings"]] == ["Cotton sarees", "Festive sarees", "Dress materials"]
    assert body["phone"] is None and body["whatsapp"] is None


def test_starter_entries_are_drafts(client):
    assert client.get("/api/places/lakshmi-theatre").status_code == 404
    slugs = [p["slug"] for p in client.get("/api/places", params={"limit": 100}).json()["items"]]
    assert "demo" in slugs
    assert not {"lakshmi-theatre", "pattikonda-tomato-market", "government-degree-college-pattikonda"} & set(slugs)


def test_no_slides_without_published_photos(client):
    assert client.get("/api/slides").json() == []


def test_search_telugu_alt_spelling_and_landmark(client, editor):
    for slug in ("pattikonda-tomato-market", "lakshmi-theatre"):
        client.post(f"/api/admin/places/{slug}/status/published", headers=editor)
    assert [p["slug"] for p in client.get("/api/places", params={"q": "పత్తికొండ"}).json()["items"]] == [
        "pattikonda-tomato-market"
    ]
    assert client.get("/api/places", params={"q": "Laxmi"}).json()["items"][0]["slug"] == "lakshmi-theatre"
    assert client.get("/api/places", params={"q": "main bus stand"}).json()["items"][0]["slug"] == "demo"
    assert client.get("/api/places", params={"q": "mainbusstand"}).json()["total"] == 1


def test_submission_returns_reference_and_is_private(client, editor):
    r = client.post("/api/submissions", json={
        "kind": "correction", "place_slug": "demo", "message": "The shop moved near Ambedkar Circle.",
        "reply_contact": "98480 00000",
    })
    assert r.status_code == 201
    ref = r.json()["reference"]
    assert ref.startswith("PTK-")
    assert "reply_contact" not in r.json()
    assert client.get("/api/admin/submissions").status_code == 401
    inbox = client.get("/api/admin/submissions", headers=editor).json()
    assert inbox[0]["reference"] == ref and inbox[0]["reply_contact"] == "98480 00000"
    # A submission never changes the listing.
    assert client.get("/api/places/demo").json()["landmark"].startswith("Sample landmark")


def test_past_screenings_hidden(client, editor):
    client.post("/api/admin/places/lakshmi-theatre/status/published", headers=editor)
    now = svc.local_now()
    for delta, title in ((-2, "Past"), (3, "Future")):
        r = client.post("/api/admin/screenings", headers=editor, json={
            "theatre_slug": "lakshmi-theatre", "film_title": title, "language": "Telugu",
            "starts_at": (now + timedelta(hours=delta)).isoformat(),
        })
        assert r.status_code == 201
    assert [s["film_title"] for s in client.get("/api/screenings").json()] == ["Future"]
    assert [s["film_title"] for s in client.get("/api/places/lakshmi-theatre").json()["upcoming_screenings"]] == ["Future"]


def test_new_category_appears_after_publish(client, editor):
    r = client.post("/api/admin/categories", headers=editor,
                    json={"slug": "tailors", "group": "shops", "name_en": "Tailors", "name_te": "దర్జీలు"})
    assert r.status_code == 201
    assert "tailors" not in [c["slug"] for c in client.get("/api/categories").json()]
    client.post("/api/admin/categories/tailors/status/published", headers=editor)
    assert "tailors" in [c["slug"] for c in client.get("/api/categories").json()]


def test_bus_routes_draft_until_published(client, editor):
    # The common destinations are published (residents report timings); the starter routes are drafts.
    slugs = {r["slug"] for r in client.get("/api/bus-routes").json()}
    assert "pattikonda-to-gooty" in slugs and "pattikonda-to-kurnool" not in slugs
    client.post("/api/admin/bus-routes/pattikonda-to-kurnool/status/published", headers=editor)
    routes = {r["slug"]: r for r in client.get("/api/bus-routes").json()}
    kurnool = routes["pattikonda-to-kurnool"]
    assert kurnool["operator"] == "APSRTC" and kurnool["confirmed_departures"] == []


def test_verified_directory_excludes_demo_before_pagination(client):
    result = client.get("/api/places?verified=true&limit=100").json()
    assert all(p["verified"] and p["slug"] != "demo" for p in result["items"])
    assert result["total"] < client.get("/api/places").json()["total"]


def test_radius_before_rounding_and_pagination(client, db):
    from math import degrees
    from sqlalchemy import select
    from app.models import Category, Place

    cat = db.scalar(select(Category).where(Category.slug == "pharmacies"))
    for i, km in enumerate([3.001, 1, 2.999, 5.001, 0.5]):
        db.add(Place(slug=f"radius-{i}", name_en=f"Radiusfixture {i}", category_id=cat.id,
                     status="published", verified_at=svc.local_today(), is_fictional=i == 4,
                     latitude=13 + degrees(km / 6371), longitude=77.73))
    db.commit()
    params = dict(q="Radiusfixture", near_lat=13, near_lng=77.73, verified="true", radius_km=3)
    first = client.get("/api/places", params={**params, "limit": 1}).json()
    assert first["total"] == 2 and first["items"][0]["slug"] == "radius-1"
    assert client.get("/api/places", params={**params, "offset": 1}).json()["items"][0]["slug"] == "radius-2"
    assert client.get("/api/places", params={**params, "radius_km": 5}).json()["total"] == 3
    for query in ("radius_km=3", "near_lat=13&radius_km=3", "radius_km=-1&near_lat=13&near_lng=77.73"):
        assert client.get("/api/places?" + query).status_code == 422


def test_category_counts_do_not_read_every_imported_draft(client, db):
    """A city holds thousands of imported drafts. Counting the published places once took 28 seconds on the live site."""
    from sqlalchemy import event, text
    here = db.scalar(text("SELECT id FROM locations WHERE slug = 'pattikonda'"))
    db.execute(text("""INSERT INTO places (slug, category_id, name_en, alt_names, hours, offerings, status, is_fictional, location_id)
        SELECT 'draft-' || g, (SELECT min(id) FROM categories), 'Draft ' || g, '{}', '{}', '[]', 'draft', false, :here
        FROM generate_series(1, 2000) g"""), {"here": here})
    db.commit()
    db.execute(text("ANALYZE places"))
    db.commit()
    sent = []
    engine = db.get_bind()
    note = lambda conn, cursor, statement, parameters, context, many: sent.append((statement, parameters))  # noqa: E731
    event.listen(engine, "before_cursor_execute", note)
    try:
        shown = client.get("/api/categories").json()
    finally:
        event.remove(engine, "before_cursor_execute", note)
    assert sum(c["place_count"] for c in shown) == client.get("/api/places").json()["total"]

    def read(node):  # rows of `places` looked at, over every repeat of the step
        own = (node["Actual Rows"] + node.get("Rows Removed by Filter", 0)) * node["Actual Loops"] if node.get("Relation Name") == "places" else 0
        return own + sum(read(n) for n in node.get("Plans", []))
    plans = [db.connection().exec_driver_sql("EXPLAIN (ANALYZE, FORMAT JSON) " + q, p).scalar() for q, p in sent if q.startswith("SELECT") and "places" in q]
    assert plans and sum(read(p[0]["Plan"]) for p in plans) < 2000
