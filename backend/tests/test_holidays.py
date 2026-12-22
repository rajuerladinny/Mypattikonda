"""Holidays and festivals per state, and Rahu kalam / the next holiday on the morning card."""

from datetime import timedelta

from app import morning
from app import services as svc
from tests.sitemaps import whole_sitemap

BLR = {"X-Location": "bengaluru"}
SRC = "G.O.Rt.No. 1, General Administration Department"


def _iso(days: int) -> str:
    return (svc.local_today() + timedelta(days=days)).isoformat()


def test_import_publish_and_list(client, editor):
    lines = (f"{_iso(3)} | Sankranti | సంక్రాంతి | public\n"
             f"{_iso(10)} | Maha Shivaratri | మహాశివరాత్రి | optional\n"
             f"{_iso(1)} | Ugadi\n"  # local name and kind optional
             "2027-02-30 | Bad day | | public\n"
             "not a line\n"
             f"{_iso(5)} | Something | | holiday\n")
    r = client.post("/api/admin/holidays/import", headers=editor, json={"lines": lines, "source": SRC}).json()
    assert r["added"] == 3 and [p["line"] for p in r["problems"]] == [4, 5, 6]
    again = client.post("/api/admin/holidays/import", headers=editor, json={"lines": f"{_iso(3)} | Sankranti | సంక్రాంతి | public", "source": SRC}).json()
    assert again["added"] == 0 and again["problems"][0]["problem"] == "Already in the list."
    assert client.get("/api/holidays").json()["items"] == []  # drafts are private
    year = svc.local_today().year
    rows = client.get("/api/admin/holidays", headers=editor, params={"year": year}).json()
    for h in rows:
        client.post(f"/api/admin/holidays/{h['id']}/status/published", headers=editor)
    # Next year's rows (if the dates cross into January) are published with the year button.
    client.post(f"/api/admin/holidays/publish-year/{year + 1}", headers=editor)
    nxt_year = svc.local_today().year if (svc.local_today() + timedelta(days=10)).year == year else year + 1
    data = client.get("/api/holidays", params={"year": nxt_year}).json()
    assert data["next"]["name_en"] == "Ugadi" and data["next_in_days"] == 1
    sank = next(h for h in client.get("/api/holidays", params={"year": int(_iso(3)[:4])}).json()["items"] if h["name_en"] == "Sankranti")
    assert sank["name_te"] == "సంక్రాంతి" and sank["source"] == SRC and sank["kind"] == "public"
    assert client.post("/api/admin/holidays/import", json={"lines": lines, "source": SRC}).status_code == 401


def test_holidays_stay_in_their_state(client, editor):
    client.post("/api/admin/holidays/import", headers={**editor, **BLR},
                json={"lines": f"{_iso(2)} | Kannada Rajyotsava | ಕನ್ನಡ ರಾಜ್ಯೋತ್ಸವ | public", "source": "Karnataka GAD order"})
    year = int(_iso(2)[:4])
    client.post(f"/api/admin/holidays/publish-year/{year}", headers={**editor, **BLR})
    assert [h["name_en"] for h in client.get("/api/holidays", headers=BLR, params={"year": year}).json()["items"]] == ["Kannada Rajyotsava"]
    assert client.get("/api/holidays", params={"year": year}).json()["items"] == []  # Andhra Pradesh
    assert client.get("/api/holidays", headers={"X-Location": "adoni"}, params={"year": year}).json()["items"] == []


def test_morning_card_has_rahu_kalam_and_todays_holiday(client, editor, db):
    client.post("/api/admin/holidays/import", headers=editor,
                json={"lines": f"{_iso(0)} | Vinayaka Chavithi | వినాయక చవితి | public", "source": SRC})
    client.post(f"/api/admin/holidays/publish-year/{svc.local_today().year}", headers=editor)
    d = client.get("/api/today").json()
    assert d["timings"]["rahu"]["start"] < d["timings"]["rahu"]["end"] and d["timings"]["sunrise"] < d["timings"]["sunset"]
    assert (d["holiday"]["name_en"], d["holiday"]["in_days"]) == ("Vinayaka Chavithi", 0)
    title, body = morning.build(db)
    assert "Vinayaka Chavithi" in body["en"] and "Rahu kalam" in body["en"]
    assert "వినాయక చవితి" in body["te"] and "రాహుకాలం" in body["te"]


def test_holidays_page_for_search_engines(client, tmp_path, monkeypatch):
    from app.config import get_settings
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    assert "Holidays and festivals in Pattikonda this year" in client.get("/holidays").text
    assert "/holidays</loc>" in whole_sitemap(client)
