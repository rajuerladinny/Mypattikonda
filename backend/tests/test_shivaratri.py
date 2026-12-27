"""The Maha Shivaratri page: one date everywhere, nearest temples first, and out of the sitemap after the festival."""

from datetime import date
from pathlib import Path

from app import services as svc
from app import shivaratri
from app.routers.pages import section_paths
from tests.test_seo import site  # noqa: F401  (fixture)

PAGES = Path(__file__).parents[2] / "frontend/src/pages/shivaratri"


def test_the_page_and_the_server_agree():
    assert f'"{shivaratri.DAY.isoformat()}"' in (PAGES / "day.ts").read_text()
    page = (PAGES / "index.tsx").read_text()
    assert all(f'"{slug}"' in page for slug in shivaratri.TEMPLES)
    assert all(words in page for name, about in shivaratri.CUSTOMS for words in (*name, *about))


def test_search_engines_get_the_date_and_the_nearest_temples(client, site, monkeypatch):  # noqa: F811
    rows = [{"slug": s, "name": s.title(), "te": None, "kn": None, "page": f"/visit/{s}", "latitude": lat, "longitude": 78.0}
            for s, lat in (("srisailam", 16.0), ("yaganti", 15.4), ("ahobilam", 15.41))]
    monkeypatch.setattr("app.routers.trip_places.trip_places", lambda db: rows)
    r = client.get("/shivaratri")
    assert r.status_code == 200 and "Maha Shivaratri: Saturday, 6 March 2027" in r.text and "bilva leaves" in r.text
    assert 0 < r.text.index('href="/visit/yaganti"') < r.text.index('href="/visit/srisailam"')
    assert "Ahobilam:" not in r.text and "km from Pattikonda" in r.text  # not a Shiva temple
    assert "మారేడు దళాలు" in client.get("/shivaratri?lang=te").text
    kn = client.get("/bengaluru/shivaratri?lang=kn").text
    assert "ಬಿಲ್ವಪತ್ರೆ" in kn and "ಮಹಾ ಶಿವರಾತ್ರಿ 2027" in kn


def test_in_the_sitemap_until_two_weeks_after(db, monkeypatch):
    for day, listed in ((date(2026, 12, 28), True), (date(2027, 3, 20), True), (date(2027, 3, 21), False)):
        monkeypatch.setattr(svc, "local_today", lambda d=day: d)
        assert ("shivaratri" in section_paths(db)) is listed
