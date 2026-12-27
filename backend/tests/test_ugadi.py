"""The Ugadi page: one date everywhere (the panchangam's own), nearest temples, and out of the sitemap after the festival."""

from datetime import date, timedelta
from pathlib import Path

from app import panchang, ugadi
from app import services as svc
from app.routers.pages import section_paths
from tests.test_seo import site  # noqa: F401  (fixture)

PAGES = Path(__file__).parents[2] / "frontend/src/pages/ugadi"


def test_the_page_the_server_and_the_panchangam_agree():
    assert f'"{ugadi.DAY.isoformat()}"' in (PAGES / "day.ts").read_text()
    page = (PAGES / "index.tsx").read_text()
    said = [w for pair in (ugadi.TORANAM, ugadi.PACHADI, ugadi.BEVU_BELLA, ugadi.SRAVANAM, *ugadi.TASTES) for part in pair for w in part]
    assert all(w in page for w in (*said, *ugadi.YEAR))
    before, day = (panchang.for_day(d, 15.4, 77.5) for d in (ugadi.DAY - timedelta(days=1), ugadi.DAY))
    assert day["tithi"]["index"] == 0 and day["samvatsara"]["name"]["en"] == ugadi.YEAR[0] != before["samvatsara"]["name"]["en"]


def test_search_engines_get_the_date_the_tastes_and_the_nearest_temples(client, site, monkeypatch):  # noqa: F811
    rows = [{"slug": s, "name": s.title(), "te": None, "kn": None, "kind": kind, "page": f"/visit/{s}", "latitude": lat, "longitude": 77.5}
            for s, kind, lat in (("far", "temples", 18.9), ("yaganti", "temples", 15.6), ("fort", "forts-heritage", 15.4), ("near", "temples", 15.41))]
    monkeypatch.setattr("app.routers.trip_places.trip_places", lambda db: rows)
    r = client.get("/ugadi")
    assert r.status_code == 200 and "Ugadi: Wednesday, 7 April 2027" in r.text and "Bitter: Neem flowers" in r.text
    assert 0 < r.text.index('href="/visit/near"') < r.text.index('href="/visit/yaganti"')
    assert "/visit/far" not in r.text and "/visit/fort" not in r.text
    te = client.get("/ugadi?lang=te").text
    assert "వేప పువ్వు" in te and "ఉగాది పచ్చడి" in te
    kn = client.get("/bengaluru/ugadi?lang=kn").text
    assert "ಬೇವು-ಬೆಲ್ಲ" in kn and "ಯುಗಾದಿ 2027" in kn


def test_in_the_sitemap_until_two_weeks_after(db, monkeypatch):
    for day, listed in ((date(2026, 12, 28), True), (date(2027, 4, 21), True), (date(2027, 4, 22), False)):
        monkeypatch.setattr(svc, "local_today", lambda d=day: d)
        assert ("ugadi" in section_paths(db)) is listed
