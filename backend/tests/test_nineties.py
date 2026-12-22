"""90s Memories: 'I remember!' counts once per device, and residents' memories wait for an editor."""

import io

from PIL import Image
from tests.sitemaps import whole_sitemap

MEMORY = {"body": "We watched the cricket on one black and white TV near the bus stand.", "place": "Bus stand",
          "year_text": "around 1996", "name": "Ravi", "contact_phone": "9876543210", "confirm": "true", "lang": "en"}


def test_remember_counts_once_per_device(client):
    assert client.get("/api/nineties").json()["counts"] == {}
    r = client.post("/api/nineties/remember/antenna")
    assert r.status_code == 200 and r.json() == {"card": "antenna", "count": 1, "mine": True}
    assert client.post("/api/nineties/remember/antenna").json()["count"] == 1  # same device, no double count
    client.post("/api/nineties/remember/goli-soda")
    data = client.get("/api/nineties").json()
    assert data["counts"] == {"antenna": 1, "goli-soda": 1}
    assert data["mine"] == ["antenna", "goli-soda"]
    assert client.post("/api/nineties/remember/not-a-card").status_code == 404


def test_memory_waits_for_editor_and_hides_phone(client, editor):
    assert client.post("/api/nineties/memories", data={**MEMORY, "confirm": "false"}).status_code == 422
    assert client.post("/api/nineties/memories", data={**MEMORY, "contact_phone": "12345"}).status_code == 422
    assert client.post("/api/nineties/memories", data={**MEMORY, "body": "See www.example.com for my old photos of the town"}).status_code == 422
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "olive").save(buf, "JPEG")
    r = client.post("/api/nineties/memories", data=MEMORY, files={"photo": ("old.jpg", buf.getvalue(), "image/jpeg")})
    assert r.status_code == 201 and r.json()["reference"].startswith("MEM-")
    assert client.get("/api/nineties").json()["memories"] == []  # not before an editor approves it

    assert client.get("/api/admin/nineties").status_code == 401
    rows = client.get("/api/admin/nineties", headers=editor).json()["memories"]
    row = next(m for m in rows if m["reference"] == r.json()["reference"])
    assert row["contact_phone"] == "9876543210" and row["status"] == "draft" and row["photo"]["width"]
    assert client.post(f"/api/admin/nineties/{row['id']}/status/published", headers=editor).json() == {"status": "published"}

    shown = client.get("/api/nineties").json()["memories"]
    assert len(shown) == 1 and shown[0]["name"] == "Ravi" and shown[0]["photo"]
    assert "contact_phone" not in shown[0] and "reference" not in shown[0]
    assert client.delete(f"/api/admin/nineties/{row['id']}", headers=editor).status_code == 204
    assert client.get("/api/nineties").json()["memories"] == []


def test_honeypot_saves_nothing(client, editor):
    assert client.post("/api/nineties/memories", data={**MEMORY, "website": "spam"}).status_code == 201
    assert client.get("/api/admin/nineties", headers=editor).json()["memories"] == []


def test_ninety_page_is_reserved_and_in_sitemap(client):
    from app import locations
    assert "90s" in locations.RESERVED
    assert "/90s" in whole_sitemap(client)
