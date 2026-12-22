"""Each town has its own emblem, app icons, installable-app details and share picture."""

from app import logos
from app.routers.brand import ICONS


def test_each_starter_town_has_its_own_emblem():
    picks = {slug: logos.choice(slug, None) for slug in logos.BUILT_IN}
    assert len({m for m, _ in picks.values()}) == len(picks)  # no two towns share a picture
    assert logos.choice("tuggali", None)[0] == "letter"
    assert logos.choice("adoni", ("temple", "#112233")) == ("temple", "#112233")
    assert logos.choice("adoni", ("unknown", "#112233"))[0] == "cotton"


def test_logo_icons_and_share_picture(client):
    pk = client.get("/api/brand/pattikonda/logo.svg")
    ad = client.get("/api/brand/adoni/logo.svg")
    assert pk.status_code == ad.status_code == 200 and pk.headers["content-type"].startswith("image/svg+xml")
    assert pk.text != ad.text and "#2F6690" in ad.text and "max-age" in ad.headers["cache-control"]
    for name, (size, _) in ICONS.items():
        r = client.get(f"/api/brand/adoni/{name}.png")
        assert r.status_code == 200 and r.content[:8] == b"\x89PNG\r\n\x1a\n", name
        assert int.from_bytes(r.content[16:20], "big") == size
    share = client.get("/api/brand/bengaluru/share.png")
    assert share.status_code == 200 and int.from_bytes(share.content[16:20], "big") == 1200
    assert client.get("/api/brand/nowhere/logo.svg").status_code == 404
    assert client.get("/api/brand/adoni/other.png").status_code == 404


def test_installable_app_is_per_town(client):
    m = client.get("/api/brand/adoni/manifest.webmanifest").json()
    assert m["name"].startswith("Mana Ooru Adoni") and m["short_name"] == "Adoni"
    assert m["start_url"] == "/adoni/?source=app" and m["scope"] == "/adoni/" and m["id"] == "/adoni/"
    assert all("/api/brand/adoni/" in i["src"] for i in m["icons"])
    assert [s["url"] for s in m["shortcuts"]][:2] == ["/adoni/market-prices", "/adoni/buses"]
    home = client.get("/api/brand/pattikonda/manifest.webmanifest").json()
    assert home["start_url"] == "/?source=app" and home["scope"] == "/"
    kn = client.get("/api/brand/bengaluru/manifest.webmanifest").json()
    assert "Kannada" in kn["description"] and "ಬಸ್ಸುಗಳು" in kn["shortcuts"][1]["name"]


def test_admin_chooses_a_logo_and_the_version_changes(client, editor):
    before = next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == "adoni")["logo"]
    assert before == {**before, "motif": "cotton", "custom": False}
    assert client.get("/api/admin/logo-motifs", headers=editor).json()[0]["motif"] == "tomato"
    assert client.get("/api/brand-preview.svg", params={"motif": "temple", "colour": "#6B4C9A"}).status_code == 200
    assert client.get("/api/brand-preview.svg", params={"motif": "nope", "colour": "#6B4C9A"}).status_code == 422
    bad = client.get("/api/brand-preview.svg", params={"motif": "letter", "colour": "#6B4C9A", "name": "<script>"}).text
    assert "<script" not in bad and "&lt;" in bad
    assert client.put("/api/admin/locations/adoni/logo", headers=editor, json={"motif": "temple", "colour": "red"}).status_code == 422
    out = client.put("/api/admin/locations/adoni/logo", headers=editor, json={"motif": "temple", "colour": "#6b4c9a"}).json()
    assert (out["motif"], out["colour"], out["custom"]) == ("temple", "#6B4C9A", True)
    assert "#6B4C9A" in client.get("/api/brand/adoni/logo.svg").text
    after = next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == "adoni")["logo"]
    assert after["v"] != before["v"]
    back = client.put("/api/admin/locations/adoni/logo", headers=editor).json()
    assert (back["motif"], back["custom"]) == ("cotton", False)
    assert client.put("/api/admin/locations/adoni/logo", json={"motif": "temple", "colour": "#6B4C9A"}).status_code in (401, 403)


def test_town_api_and_page_head_use_the_towns_own_icons(client, monkeypatch, tmp_path):
    from app.config import get_settings
    pub = client.get("/api/location", headers={"X-Location": "adoni"}).json()
    assert len(pub["logo_v"]) == 8
    (tmp_path / "index.html").write_text(
        '<html lang="en"><head><link rel="icon" href="/favicon.svg" type="image/svg+xml" />'
        '<link rel="manifest" href="/manifest.webmanifest" /><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />'
        '<meta name="apple-mobile-web-app-title" content="Pattikonda" /><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", str(tmp_path))
    html = client.get("/adoni/").text
    assert f'/api/brand/adoni/logo.svg?v={pub["logo_v"]}' in html and "/api/brand/adoni/manifest.webmanifest" in html
    assert "/api/brand/adoni/apple-touch-icon.png" in html and 'content="Adoni"' in html
    assert "/api/brand/adoni/share.png" in html  # WhatsApp preview
    assert "/favicon.svg" not in html and "/manifest.webmanifest\"" not in html
    # The first page of the address carries the site's own icon: Google shows it for every town.
    home = client.get("/").text
    assert 'rel="icon" href="/site-icon-192.png"' in home and "/api/brand/pattikonda/logo.svg" not in home
    assert "/api/brand/pattikonda/apple-touch-icon.png" in home


def test_every_page_carries_its_own_towns_details(client, tmp_path, monkeypatch):
    import json
    import re

    from app.config import get_settings

    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)

    for path, slug in (("/", "pattikonda"), ("/bengaluru/", "bengaluru"), ("/adoni/buses", "adoni")):
        page = client.get(path).text
        [found] = re.findall(r'<script type="application/json" id="ooru-town">(.*?)</script>', page)
        assert json.loads(found) == client.get("/api/location", headers={"X-Location": slug}).json()
        assert json.loads(found)["slug"] == slug
