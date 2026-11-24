import json

from PIL import Image

from app import repo_photos
from app.models import Photo


def _manifest(tmp_path, entries):
    root = tmp_path / "photos"
    root.mkdir()
    for e in entries:
        (root / e["file"]).parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGB", (800, 600), "gray").save(root / e["file"])
    (root / "photos.json").write_text(json.dumps({"photos": entries}))
    return root


OK = "Family's written permission, 20 Nov 2026"


def test_manifest_pairs_show_as_then_and_now(tmp_path, client, db):
    root = _manifest(tmp_path, [
        {"file": "old/bazaar-1970.jpg", "kind": "archive", "alt": "Main Bazaar in 1970", "credit": "R. family",
         "permission": OK, "taken": "c. 1970", "now": "now/bazaar-2026.jpg"},
        {"file": "now/bazaar-2026.jpg", "alt": "Main Bazaar today", "credit": "S. Kumar", "permission": OK, "taken": "2026"},
        {"file": "old/well.jpg", "kind": "archive", "alt": "Old well", "credit": "Unknown", "permission": OK},
    ])
    log = repo_photos.sync(db, root)
    assert not any("skipped" in line for line in log), log
    h = client.get("/api/history").json()
    assert len(h["then_now"]) == 1
    pair = h["then_now"][0]
    assert pair["then"]["alt"] == "Main Bazaar in 1970" and pair["now"]["alt"] == "Main Bazaar today"
    assert [p["alt"] for p in h["archive_photos"]] == ["Old well"]  # paired photos aren't repeated in the grid


def test_pair_hidden_until_now_photo_has_permission(tmp_path, client, db):
    root = _manifest(tmp_path, [
        {"file": "old/a.jpg", "kind": "archive", "alt": "Then", "credit": "X", "permission": OK, "now": "now/a.jpg"},
        {"file": "now/a.jpg", "alt": "Now", "credit": "Y", "permission": ""},
    ])
    repo_photos.sync(db, root)
    h = client.get("/api/history").json()
    assert h["then_now"] == [] and [p["alt"] for p in h["archive_photos"]] == ["Then"]


def test_missing_now_file_is_reported(tmp_path, db):
    root = _manifest(tmp_path, [
        {"file": "old/a.jpg", "kind": "archive", "alt": "Then", "credit": "X", "permission": OK, "now": "now/missing.jpg"},
    ])
    assert any("pair skipped" in line for line in repo_photos.sync(db, root))


def test_admin_links_and_unlinks_a_pair(client, db, editor):
    def photo(kind, alt):
        p = Photo(kind=kind, storage_key=f"photos/{alt}.jpg", variants=[], width=10, height=10, alt_text=alt, credit="C",
                  permission_recorded=True, status="published")
        db.add(p)
        db.commit()
        return p.id
    old, new, other = photo("archive", "old"), photo("archive", "new"), photo("archive", "other")
    r = client.patch(f"/api/admin/photos/{old}", headers=editor, json={"now_photo_id": new})
    assert r.status_code == 200 and r.json()["now_photo_id"] == new
    assert client.get("/api/history").json()["then_now"][0]["now"]["id"] == new
    assert client.patch(f"/api/admin/photos/{old}", headers=editor, json={"now_photo_id": old}).status_code == 422
    assert client.patch(f"/api/admin/photos/{other}", headers=editor, json={"now_photo_id": 9999}).status_code == 422
    assert client.patch(f"/api/admin/photos/{new}", headers=editor, json={"now_photo_id": old}).status_code == 422  # no chains
    client.patch(f"/api/admin/photos/{old}", headers=editor, json={"now_photo_id": None})
    h = client.get("/api/history").json()
    assert h["then_now"] == [] and len(h["archive_photos"]) == 3
