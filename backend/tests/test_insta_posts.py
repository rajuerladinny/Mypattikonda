"""Instagram posts: editors paste a link, residents suggest one; only the link's code is stored."""

import pytest

from app.models import InstaPost
from app.routers.instagram import parse_post


@pytest.mark.parametrize("url,expected", [
    ("https://www.instagram.com/p/C1a2B3c4D5e/", ("p", "C1a2B3c4D5e")),
    ("instagram.com/reel/DAbc_12-xyz?igsh=abc123", ("reel", "DAbc_12-xyz")),
    ("https://www.instagram.com/someone.local/p/C1a2B3c4D5e/?img_index=1", ("p", "C1a2B3c4D5e")),
    ("https://m.instagram.com/reels/DAbc12xyz/", ("reel", "DAbc12xyz")),
])
def test_parse_post_links(url, expected):
    assert parse_post(url) == expected


@pytest.mark.parametrize("url", ["https://www.instagram.com/someone/", "https://example.com/p/C1a2B3c4D5e/",
                                 "https://www.instagram.com/p/C1/", "javascript:alert(1)//instagram.com/p/C1a2B3c4D5e/"])
def test_parse_rejects_other_links(url):
    with pytest.raises(ValueError):
        parse_post(url)


def test_resident_suggestion_waits_for_an_editor(client, db, editor):
    r = client.post("/api/instagram/suggest", json={"url": "https://www.instagram.com/reel/DAbc12xyz/?igsh=x", "handle": "@Town.Pics",
                                                     "note": "Tomato market at dawn", "contact": "9000000000"})
    assert r.status_code == 201
    assert client.get("/api/instagram").json()["items"] == []
    assert client.get("/api/sections").json()["instagram"] == 0
    # Same post again: no second row.
    assert client.post("/api/instagram/suggest", json={"url": "https://instagram.com/reel/DAbc12xyz"}).json()["already"] is True
    rows = client.get("/api/admin/instagram", headers=editor).json()
    assert len(rows) == 1 and rows[0]["status"] == "draft" and rows[0]["source"] == "resident"
    assert rows[0]["contact"] == "9000000000" and rows[0]["handle"] == "town.pics"
    client.post(f"/api/admin/instagram/{rows[0]['id']}/status/published", headers=editor)
    items = client.get("/api/instagram").json()["items"]
    assert items[0]["url"] == "https://www.instagram.com/reel/DAbc12xyz/"
    assert items[0]["embed_url"] == "https://www.instagram.com/p/DAbc12xyz/embed/"
    assert "contact" not in items[0] and "9000000000" not in str(items)
    assert client.get("/api/sections").json()["instagram"] == 1
    live = [i for i in client.get("/api/live").json()["items"] if i["kind"] == "instagram"]
    assert live[0]["title_en"] == "@town.pics on Instagram" and live[0]["url"] == "/instagram"


def test_suggest_validation_and_honeypot(client, db):
    assert client.post("/api/instagram/suggest", json={"url": "https://example.com/x"}).status_code == 422
    assert client.post("/api/instagram/suggest", json={"url": "https://www.instagram.com/p/C1a2B3c4D5e/", "handle": "bad name!"}).status_code == 422
    assert client.post("/api/instagram/suggest", json={"url": "https://www.instagram.com/p/C1a2B3c4D5e/", "website": "spam"}).status_code == 201
    assert db.query(InstaPost).count() == 0


def test_editor_adds_hides_and_deletes(client, db, editor):
    assert client.post("/api/admin/instagram", json={"url": "https://www.instagram.com/p/C1a2B3c4D5e/"}).status_code == 401
    p = client.post("/api/admin/instagram", headers=editor, json={"url": "https://www.instagram.com/p/C1a2B3c4D5e/", "handle": "pattikonda_pics",
                                                                   "note": "Temple festival"}).json()
    assert [i["id"] for i in client.get("/api/instagram").json()["items"]] == [p["id"]]
    client.post(f"/api/admin/instagram/{p['id']}/status/archived", headers=editor)
    assert client.get("/api/instagram").json()["items"] == []
    assert client.delete(f"/api/admin/instagram/{p['id']}", headers=editor).status_code == 204
    assert db.query(InstaPost).count() == 0


def test_pages_allow_instagram_frames_only():
    from app.security import content_security_policy

    for ads in (False, True):
        frame = next(d for d in content_security_policy(ads=ads).split("; ") if d.startswith("frame-src"))
        assert "https://www.instagram.com" in frame and "'none'" not in frame
    assert "instagram" not in next(d for d in content_security_policy(ads=False).split("; ") if d.startswith("script-src"))
