"""Houses, rooms and PGs to rent: board posts with rent details, filtered by area."""

BLR = {"X-Location": "bengaluru"}
POST = {"kind": "rent", "title": "2BHK near Whitefield bus stop", "description": "Second floor, water all day, two-wheeler parking.",
        "contact_name": "Owner", "contact_phone": "9876543210", "agree": True}


def _publish(client, editor, headers, body):
    r = client.post("/api/board", headers=headers, json=body)
    assert r.status_code == 201, r.text
    ref = r.json()["reference"]
    row = next(p for p in client.get("/api/admin/board", headers={**editor, **headers}).json() if p["reference"] == ref)
    client.post(f"/api/admin/board/{row['id']}/status/published", headers={**editor, **headers})
    return row


def test_rent_details_and_area_filter(client, editor):
    _publish(client, editor, BLR, {**POST, "subtype": "house", "town_slug": "whitefield", "price_rupees": 25000,
                                   "deposit_rupees": 150000, "bedrooms": 2, "for_whom": "men", "by_owner": True})
    _publish(client, editor, BLR, {**POST, "title": "PG for women, Jayanagar", "subtype": "pg", "town_slug": "jayanagar",
                                   "price_rupees": 9000, "for_whom": "women", "bedrooms": 3, "by_owner": False})
    wf = client.get("/api/board", headers=BLR, params={"kind": "rent", "area": "whitefield"}).json()
    assert [(p["subtype"], p["price_rupees"], p["deposit_rupees"], p["bedrooms"], p["for_whom"], p["by_owner"]) for p in wf] \
        == [("house", 25000, 150000, 2, None, True)]  # a whole house has no "men only"
    pg = client.get("/api/board", headers=BLR, params={"kind": "rent", "subtype": "pg"}).json()
    assert [(p["title"], p["bedrooms"], p["for_whom"], p["by_owner"]) for p in pg] == [("PG for women, Jayanagar", None, "women", False)]
    assert len(client.get("/api/board", headers=BLR, params={"kind": "rent"}).json()) == 2
    assert client.get("/api/board", headers=BLR, params={"kind": "rent", "area": "koramangala"}).json() == []


def test_rent_fields_only_on_rent_posts(client, editor):
    assert client.post("/api/board", json={**POST, "subtype": "castle"}).status_code == 422
    row = _publish(client, editor, {}, {**POST, "kind": "sell", "title": "Old cot for sale", "deposit_rupees": 500, "bedrooms": 2, "by_owner": True})
    assert (row["deposit_rupees"], row["bedrooms"], row["by_owner"], row["subtype"]) == (None, None, None, None)


def test_rentals_page_is_served_and_listed(client, tmp_path, monkeypatch):
    from app.config import get_settings
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    assert "Houses, rooms and PGs to rent in Pattikonda" in client.get("/rentals").text
    assert "to rent in Bengaluru" in client.get("/bengaluru/rentals").text
    assert client.get("/rentals/post").status_code == 200 and client.get("/rentals/nope").status_code == 404
    assert "Disallow: /rentals/post" in client.get("/robots.txt").text
    assert "/rentals</loc>" in client.get("/sitemap.xml").text


def test_bengaluru_helplines_start_as_drafts(client, editor):
    """Civic numbers are seeded unpublished: an editor calls each one before it goes live."""
    assert not any(n["number"] == "1533" for n in client.get("/api/essential-numbers", headers=BLR).json())
    drafts = {n["number"]: n["status"] for n in client.get("/api/admin/essential-numbers", headers={**editor, **BLR}).json()}
    assert {k: drafts.get(k) for k in ("1533", "1912", "1916")} == {"1533": "draft", "1912": "draft", "1916": "draft"}
    assert "1533" not in {n["number"] for n in client.get("/api/admin/essential-numbers", headers=editor).json()}  # not in Pattikonda
