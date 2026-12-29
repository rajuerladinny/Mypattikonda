import json
import sys
from pathlib import Path

from PIL import Image

from app import repo_photos

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import prepare_photos  # noqa: E402


def _folder(tmp_path: Path) -> Path:
    root = tmp_path / "photos"
    (root / "srisailam").mkdir(parents=True)
    (root / "old").mkdir()
    Image.new("RGB", (2000, 1200), "teal").save(root / "srisailam" / "gopuram.jpg")
    Image.new("RGB", (900, 600), "gray").save(root / "old" / "market-1975.jpg")
    (root / "photos.json").write_text(json.dumps({"photos": [
        {"file": "srisailam/gopuram.jpg", "place": "srisailam", "kind": "landmark", "alt": "Srisailam gopuram",
         "credit": "A. Photographer", "permission": "Written permission, 12 Nov 2026", "focal": [0.5, 0.3],
         "slide": {"title_en": "Srisailam", "action_label": "View temple", "order": 1}},
    ]}))
    return root


def test_prepare_script_adds_new_files_and_sizes(tmp_path):
    root = _folder(tmp_path)
    prepare_photos.main(root)
    data = json.loads((root / "photos.json").read_text())
    files = [e["file"] for e in data["photos"]]
    assert files == ["srisailam/gopuram.jpg", "old/market-1975.jpg"]  # new file appended
    first = data["photos"][0]
    assert (first["width"], first["height"]) == (2000, 1200)
    assert [v["width"] for v in first["variants"]] == [480, 960, 1600]
    assert all((root / v["file"]).is_file() for v in first["variants"])
    assert data["photos"][1]["permission"] == ""  # stays hidden until filled in


def test_a_detailed_photo_can_ask_for_lighter_copies(tmp_path):
    root = _folder(tmp_path)
    Image.effect_noise((900, 600), 60).convert("RGB").save(root / "old" / "market-1975.jpg")
    size = lambda: (root / "_sized/old/market-1975-900.webp").stat().st_size  # noqa: E731
    prepare_photos.main(root)
    usual, data = size(), json.loads((root / "photos.json").read_text())
    data["photos"][1]["quality"] = 40
    (root / "photos.json").write_text(json.dumps(data))
    prepare_photos.main(root)
    assert size() < usual * 0.8
    assert json.loads((root / "photos.json").read_text())["photos"][1]["quality"] == 40  # kept for the next run


def test_sync_registers_photos_and_slides(tmp_path, client, db, editor):
    root = _folder(tmp_path)
    prepare_photos.main(root)
    data = json.loads((root / "photos.json").read_text())
    data["photos"][1].update({"kind": "archive", "place": "", "credit": "Family album", "taken": "c. 1975"})
    data["photos"].append({"file": "nope/missing.jpg", "place": "not-a-place", "permission": "x"})
    (root / "photos.json").write_text(json.dumps(data))

    out = repo_photos.sync(db, root)
    assert "srisailam/gopuram.jpg: shown" in out
    assert "old/market-1975.jpg: hidden until a permission note is added" in out
    assert any("not-a-place" in line for line in out)

    page = client.get("/api/places/srisailam").json()
    assert page["photos"][0]["src"] == "/assets/photos/_sized/srisailam/gopuram-1600.webp"
    assert page["photos"][0]["variants"][0]["url"] == "/assets/photos/_sized/srisailam/gopuram-480.webp"
    assert page["cover"]["focal_y"] == 0.3
    slides = client.get("/api/slides").json()
    assert [s["title_en"] for s in slides] == ["Srisailam"] and slides[0]["action_label"] == "View temple"
    assert client.get("/api/history").json()["archive_photos"] == []  # no permission yet

    # Adding permission shows the old photo; running again doesn't duplicate anything.
    data["photos"][1]["permission"] = "Owner's consent, 20 Nov 2026"
    (root / "photos.json").write_text(json.dumps(data))
    repo_photos.sync(db, root)
    archive = client.get("/api/history").json()["archive_photos"]
    assert [(p["credit"], p["taken_label"]) for p in archive] == [("Family album", "c. 1975")]
    assert len(client.get("/api/places/srisailam").json()["photos"]) == 1

    # Editors can't delete repository photos from the admin.
    pid = page["photos"][0]["id"]
    r = client.delete(f"/api/admin/photos/{pid}", headers=editor)
    assert r.status_code == 409 and "photos.json" in r.json()["detail"]

    # Removing an entry hides the photo and its slide.
    data["photos"] = data["photos"][1:]
    (root / "photos.json").write_text(json.dumps(data))
    repo_photos.sync(db, root)
    assert client.get("/api/slides").json() == []
    assert client.get("/api/places/srisailam").json()["photos"] == []


def test_real_manifest_is_valid():
    folder = Path(__file__).resolve().parents[2] / "frontend" / "public" / "assets" / "photos"
    data = json.loads((folder / "photos.json").read_text())
    for e in data["photos"]:
        assert (folder / e["file"]).is_file(), e["file"]
