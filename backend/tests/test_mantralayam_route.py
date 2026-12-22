"""The "Going to Mantralayam?" travellers' page shows up only in a town that lists Mantralayam."""

from tests.test_seo import site  # noqa: F401  (fixture: a built index.html and a site URL)
from tests.sitemaps import whole_sitemap


def _flag(client):
    return client.get("/api/sections").json()["mantralayam_route"]


def test_mantralayam_route_follows_the_mantralayam_page(client, site, editor):
    if client.get("/api/places/mantralayam").status_code == 200:  # seeded already: the page is on
        assert _flag(client) == 1
        assert "/mantralayam-route</loc>" in whole_sitemap(client)
        return
    assert _flag(client) == 0
    assert "/mantralayam-route</loc>" not in whole_sitemap(client)
    assert 'content="noindex' in client.get("/mantralayam-route").text

    body = {"slug": "mantralayam", "category_slug": "temples", "name_en": "Mantralayam", "status": "published"}
    r = client.post("/api/admin/places", headers=editor, json=body)
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    client.post(f"/api/admin/places/{pid}/status/published", headers=editor)
    assert _flag(client) == 1
    assert "/mantralayam-route</loc>" in whole_sitemap(client)
    page = client.get("/mantralayam-route").text
    assert "Going to Mantralayam?" in page and 'content="noindex' not in page
