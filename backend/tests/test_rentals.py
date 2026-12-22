"""Houses, rooms and PGs to rent: now property listings (see test_property.py); the board sends people there."""
from tests.sitemaps import whole_sitemap


BLR = {"X-Location": "bengaluru"}
POST = {"kind": "rent", "title": "2BHK near Whitefield bus stop", "description": "Second floor, water all day, two-wheeler parking.",
        "contact_name": "Owner", "contact_phone": "9876543210", "agree": True}


def test_board_sends_rentals_to_the_property_page(client):
    r = client.post("/api/board", json={**POST, "subtype": "house", "price_rupees": 8000})
    assert r.status_code == 422 and "Property page" in r.json()["detail"]


def test_rent_fields_only_on_rent_posts(client, editor):
    r = client.post("/api/board", json={**POST, "kind": "sell", "title": "Old cot for sale", "deposit_rupees": 500, "bedrooms": 2, "by_owner": True})
    assert r.status_code == 201, r.text
    ref = r.json()["reference"]
    row = next(p for p in client.get("/api/admin/board", headers=editor).json() if p["reference"] == ref)
    assert (row["deposit_rupees"], row["bedrooms"], row["by_owner"], row["subtype"]) == (None, None, None, None)


def test_rentals_and_property_pages_are_served_and_listed(client, tmp_path, monkeypatch):
    from app.config import get_settings
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    assert "Houses, rooms and PGs to rent in Pattikonda" in client.get("/rentals").text
    assert "to rent in Bengaluru" in client.get("/bengaluru/rentals").text
    assert "Plots for sale in Pattikonda" in client.get("/plots").text
    assert "Property in Pattikonda" in client.get("/property").text
    assert client.get("/rentals/post").status_code == 200 and client.get("/rentals/nope").status_code == 404
    assert client.get("/property/post").status_code == 200 and client.get("/property/12345").status_code == 404
    robots = client.get("/robots.txt").text
    assert "Disallow: /rentals/post" in robots and "Disallow: /property/manage" in robots
    xml = whole_sitemap(client)
    # No property listed yet: these stay out of the sitemap until the first one (seo.EMPTY_WHEN, page_facts.unlisted).
    assert "/rentals</loc>" not in xml
    assert "/plots</loc>" not in xml and "/property</loc>" not in xml
    assert 'content="noindex' in client.get("/plots").text


def test_bengaluru_helplines_start_as_drafts(client, editor):
    """Civic numbers are seeded unpublished: an editor calls each one before it goes live."""
    assert not any(n["number"] == "1533" for n in client.get("/api/essential-numbers", headers=BLR).json())
    drafts = {n["number"]: n["status"] for n in client.get("/api/admin/essential-numbers", headers={**editor, **BLR}).json()}
    assert {k: drafts.get(k) for k in ("1533", "1912", "1916")} == {"1533": "draft", "1912": "draft", "1916": "draft"}
    assert "1533" not in {n["number"] for n in client.get("/api/admin/essential-numbers", headers=editor).json()}  # not in Pattikonda
