"""Our own offer, "A website or app for your shop": hidden until an admin fills in an email or WhatsApp
number, then linked from the menus and the sitemap of every town."""

from app.routers.pages import _town_pages


def test_hidden_until_a_contact_is_filled_in(client, db, editor, writer):
    s = client.get("/api/studio").json()
    assert s == {"name": "Websites & apps by Mana Ooru", "email": None, "whatsapp": None, "ready": False, "wa": None}
    assert client.get("/api/sections").json()["studio"] == 0
    assert ("/get-a-website", None) not in _town_pages(db)
    assert client.put("/api/admin/studio", json={"whatsapp": "98765 43210"}, headers=writer).status_code == 403
    assert client.put("/api/admin/studio", json={"email": "not an email"}, headers=editor).status_code == 422
    r = client.put("/api/admin/studio", json={"whatsapp": "98765 43210", "email": "hello@example.com"}, headers=editor).json()
    assert r["ready"] and r["wa"] == "919876543210" and r["email"] == "hello@example.com"
    for town in ({}, {"X-Location": "bengaluru"}):
        assert client.get("/api/sections", headers=town).json()["studio"] == 1
    assert ("/get-a-website", None) in _town_pages(db)
    assert client.put("/api/admin/studio", json={"email": "", "whatsapp": ""}, headers=editor).json()["ready"] is False
