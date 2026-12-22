import io

from PIL import Image
from tests.sitemaps import whole_sitemap


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "gray").save(buf, "PNG")
    return buf.getvalue()


def test_history_is_sourced_and_labelled(client):
    h = client.get("/api/history").json()
    assert h["name"] and h["timeline"]
    for e in h["name"] + h["timeline"]:
        assert e["sources"], e["title_en"]
        assert e["confidence"] in ("recorded", "reported", "tradition")


def test_cannot_publish_unsourced_entry(client, editor):
    r = client.post("/api/admin/history", headers=editor, json={
        "title_en": "Unsourced claim", "body_en": "Something nobody has checked yet."})
    assert r.status_code == 201
    eid = r.json()["id"]
    assert client.post(f"/api/admin/history/{eid}/status/published", headers=editor).status_code == 409
    titles = [e["title_en"] for e in client.get("/api/history").json()["timeline"]]
    assert "Unsourced claim" not in titles


def test_archive_photo_needs_permission_to_appear(client, editor):
    r = client.post("/api/admin/photos", headers=editor, files={"file": ("old.png", _png(), "image/png")},
                    data={"kind": "archive", "alt_text": "Market street", "credit": "Family album",
                          "taken_label": "c. 1970s"})
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    assert r.json()["place_slug"] is None and r.json()["taken_label"] == "c. 1970s"
    assert client.patch(f"/api/admin/photos/{pid}", headers=editor, json={"status": "published"}).status_code == 409
    assert client.get("/api/history").json()["archive_photos"] == []
    client.patch(f"/api/admin/photos/{pid}", headers=editor,
                 json={"permission_recorded": True, "permission_note": "Owner's written consent", "status": "published"})
    photos = client.get("/api/history").json()["archive_photos"]
    assert [p["taken_label"] for p in photos] == ["c. 1970s"]


def test_non_archive_photo_needs_place(client, editor):
    r = client.post("/api/admin/photos", headers=editor, files={"file": ("x.png", _png(), "image/png")},
                    data={"kind": "landmark", "alt_text": "x x x", "credit": "Me"})
    assert r.status_code == 422


def test_stories_are_sourced_and_separate(client):
    h = client.get("/api/history").json()
    titles = [s["title_en"] for s in h["stories"]]
    assert any("Jonnagiri" in t for t in titles) and any("Diamonds" in t for t in titles)
    assert all(s["sources"] and s["title_te"] and s["body_te"] for s in h["stories"])
    assert not set(titles) & {e["title_en"] for e in h["timeline"] + h["name"]}
    legend = next(s for s in h["stories"] if "Krishnadevaraya" in s["title_en"])
    assert legend["confidence"] == "tradition"
    assert "/stories" in whole_sitemap(client)
