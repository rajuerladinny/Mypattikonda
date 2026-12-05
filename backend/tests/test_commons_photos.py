"""Photos from Wikimedia Commons for landmarks: only nearby, named, freely licensed files, with credit."""

import io
from datetime import date

import pytest
from PIL import Image
from sqlalchemy import select

from app import commons_photos
from app.models import Category, Photo, Place


def _jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), (200, 120, 60)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture
def storage(tmp_path, monkeypatch):
    from app.storage import LocalStorage

    monkeypatch.setattr(commons_photos, "get_storage", lambda: LocalStorage(tmp_path, "/media"))


def _landmark(db, slug="sample-lepakshi-test", name="Veerabhadra Temple, Lepakshi") -> Place:
    p = Place(slug=slug, name_en=name, category=db.scalar(select(Category).where(Category.slug == "temples")),
              latitude=13.80, longitude=77.61, status="published")
    db.add(p)
    db.commit()
    return p


def _meta(licence="CC BY-SA 4.0", artist="<a href='x'>Sample Photographer</a>"):
    return {"LicenseShortName": {"value": licence}, "Artist": {"value": artist},
            "LicenseUrl": {"value": "https://creativecommons.org/licenses/by-sa/4.0"}}


def fake_api(files):
    """files: title -> (distance in m, licence)"""
    def api(params):
        if params.get("list") == "geosearch":
            return {"query": {"geosearch": [{"title": t, "dist": d} for t, (d, _l) in files.items() if d <= params["gsradius"]]}}
        titles = params["titles"].split("|")
        return {"query": {"pages": [{"title": t, "imageinfo": [{"url": f"https://upload.example/{i}.jpg", "thumburl": f"https://upload.example/{i}-1600.jpg",
                                                                "descriptionurl": f"https://commons.wikimedia.org/wiki/{t}",
                                                                "extmetadata": _meta(files[t][1])}]} for i, t in enumerate(titles)]}}
    return api


def test_named_nearby_free_photo_added_with_credit(db, storage):
    p = _landmark(db)
    files = {"File:Lepakshi Nandi.jpg": (120, "CC BY-SA 4.0"), "File:Temple gopuram.jpg": (40, "CC BY 4.0")}
    got = []
    assert commons_photos.run_town(db, date(2026, 12, 5), fake_api(files), lambda url: got.append(url) or _jpeg(), pause=0) >= 1
    ph = db.scalar(select(Photo).where(Photo.place_id == p.id))
    assert ph.status == "published" and ph.credit == "Sample Photographer / Wikimedia Commons, CC BY-SA 4.0"
    assert ph.source_url.endswith("File:Lepakshi Nandi.jpg") and "https://upload.example/0-1600.jpg" in got
    # A place with a photo isn't looked up again (nor is one tried in the last 90 days).
    assert commons_photos.run_town(db, date(2026, 12, 6), fake_api(files), lambda url: _jpeg(), pause=0) == 0


@pytest.mark.parametrize("files", [
    {"File:Temple gopuram.jpg": (40, "CC BY 4.0")},  # doesn't name the place ("temple" is too general)
    {"File:Lepakshi Nandi.jpg": (900, "CC BY 4.0")},  # too far away
    {"File:Lepakshi Nandi.jpg": (50, "All rights reserved")},  # not free to reuse
    {"File:Lepakshi map.svg": (50, "CC0")},  # not a photo
])
def test_unsure_photos_are_skipped(db, storage, files):
    p = _landmark(db)
    commons_photos.run_town(db, date(2026, 12, 5), fake_api(files), lambda url: _jpeg(), pause=0)
    assert db.scalar(select(Photo).where(Photo.place_id == p.id)) is None


def test_looked_up_once_every_90_days(db, storage):
    _landmark(db)
    calls = []

    def api(params):
        calls.append(params.get("list"))
        return {"query": {"geosearch": []}}

    commons_photos.run_town(db, date(2026, 12, 5), api, lambda url: _jpeg(), pause=0)
    n = len(calls)
    commons_photos.run_town(db, date(2027, 1, 5), api, lambda url: _jpeg(), pause=0)
    assert len(calls) == n
    commons_photos.run_town(db, date(2027, 3, 10), api, lambda url: _jpeg(), pause=0)
    assert len(calls) > n


def test_shops_never_get_commons_photos(db, storage):
    p = Place(slug="sample-lepakshi-kirana", name_en="Lepakshi Kirana", category=db.scalar(select(Category).where(Category.slug == "kirana")),
              latitude=13.80, longitude=77.61, status="published")
    db.add(p)
    db.commit()
    files = {"File:Lepakshi Kirana.jpg": (10, "CC0")}
    commons_photos.run_town(db, date(2026, 12, 5), fake_api(files), lambda url: _jpeg(), pause=0)
    assert db.scalar(select(Photo).where(Photo.place_id == p.id)) is None


def test_editors_see_added_photos(client, db, editor, storage):
    _landmark(db)
    commons_photos.run_town(db, None, fake_api({"File:Lepakshi Nandi.jpg": (120, "CC0")}), lambda url: _jpeg(), pause=0)
    kinds = [c["kind"] for c in client.get("/api/admin/resident-changes", headers=editor).json()]
    assert "photo" in kinds


def test_distinctive_words():
    assert commons_photos.distinctive_words("Sri Mahayogi Lakshmamma Avva, Adoni") == {"mahayogi", "lakshmamma", "adoni"}
    assert commons_photos.distinctive_words("Sri Anjaneya Swamy Temple") == set()
