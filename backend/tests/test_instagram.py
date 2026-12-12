"""Instagram without Meta's API: the town's account in the WhatsApp tab, Story shares counted, and the
link-in-bio page (/links) served in every town."""


def _health(client, editor, slug="pattikonda"):
    return next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == slug)["health"]


def test_instagram_account_per_town(client, editor):
    assert client.get("/api/whatsapp/links").json()["instagram"] is None
    for given in ("@manaooru_pattikonda", "manaooru_pattikonda", "https://www.instagram.com/manaooru_pattikonda/?hl=en"):
        r = client.put("/api/admin/whatsapp/links", headers=editor, json={"instagram": given})
        assert r.status_code == 200 and r.json()["instagram"] == "manaooru_pattikonda"
    assert client.put("/api/admin/whatsapp/links", headers=editor, json={"instagram": "not a name!"}).status_code == 422
    assert client.put("/api/admin/whatsapp/links", json={"instagram": "x"}).status_code in (401, 403)
    # Each town has its own account
    assert client.get("/api/whatsapp/links?ooru=adoni").json()["instagram"] is None
    # Saving the channel keeps working alongside it
    r = client.put("/api/admin/whatsapp/links", headers=editor, json={"channel_url": "https://whatsapp.com/channel/0029VaTest123", "instagram": "@manaooru_pattikonda"})
    assert r.json()["channel_url"] and r.json()["instagram"] == "manaooru_pattikonda"


def test_story_shares_and_follow_taps(client, editor):
    for card in ("story", "story", "instagram"):
        assert client.post("/api/share", json={"card": card}).status_code == 204
    h = _health(client, editor)
    assert h["shares_by_card"] == {"story": 2} and h["shares"] == 2 and h["instagram_taps"] == 1


def test_links_page_served(client, tmp_path, monkeypatch):
    from app.config import get_settings
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    assert "prices, property, jobs and more" in client.get("/links").text
    assert client.get("/adoni/links").status_code == 200
    assert client.get("/links/nope").status_code == 404


def test_facebook_page_per_town(client, editor):
    assert client.get("/api/whatsapp/links").json()["facebook"] is None
    for given, kept in (("https://www.facebook.com/manaooru.pattikonda", "manaooru.pattikonda"),
                        ("facebook.com/manaooru.pattikonda/?ref=bookmarks", "manaooru.pattikonda"),
                        ("https://m.facebook.com/profile.php?id=61550000000000", "profile.php?id=61550000000000"),
                        ("manaooru.pattikonda", "manaooru.pattikonda")):
        r = client.put("/api/admin/whatsapp/links", headers=editor, json={"facebook": given})
        assert r.status_code == 200 and r.json()["facebook"] == kept, given
    for bad in ("https://evil.example.com/manaooru", "https://www.facebook.com/groups", "not a page!"):
        assert client.put("/api/admin/whatsapp/links", headers=editor, json={"facebook": bad}).status_code == 422, bad
    assert client.get("/api/whatsapp/links?ooru=adoni").json()["facebook"] is None
