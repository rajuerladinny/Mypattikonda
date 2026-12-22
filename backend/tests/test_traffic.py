"""Events by area, lost and found matches, advertiser reports, and the Rahu kalam / sunrise page."""

from datetime import date, timedelta

from app import services as svc
from app import suntimes
from tests.test_ads import _create
from tests.sitemaps import whole_sitemap

BLR = {"X-Location": "bengaluru"}
ADONI = {"X-Location": "adoni"}


# ---------- events by area ----------

def _event(client, hdr, title, **over):
    body = {"title_en": title, "starts_at": (svc.local_now() + timedelta(days=2)).isoformat(), **over}
    r = client.post("/api/admin/events", headers=hdr, json=body)
    assert r.status_code == 201, r.text
    client.post(f"/api/admin/events/{r.json()['id']}/status/published", headers=hdr)


def test_events_by_area(client, editor):
    hdr = {**editor, **BLR}
    _event(client, hdr, "Whitefield flea market", town_slug="whitefield")
    _event(client, hdr, "Koramangala cleanup drive", town_slug="koramangala")
    _event(client, hdr, "City marathon")  # whole city
    assert len(client.get("/api/events", headers=BLR).json()) == 3
    wf = client.get("/api/events", headers=BLR, params={"area": "whitefield"}).json()
    assert sorted(e["title_en"] for e in wf) == ["City marathon", "Whitefield flea market"]
    assert next(e for e in wf if e["title_en"] == "Whitefield flea market")["area"]["name_en"] == "Whitefield"
    assert client.get("/api/events", headers=BLR, params={"area": "BAD"}).status_code == 422


# ---------- lost and found ----------

POST = {"contact_name": "Ravi", "contact_phone": "9876543210", "agree": True}


def _post(client, kind, title, description, **over):
    r = client.post("/api/board", json={**POST, "kind": kind, "title": title, "description": description, **over})
    assert r.status_code == 201, r.text
    return r.json()["reference"]


def test_lost_and_found_matches(client, editor):
    lost = _post(client, "lost", "Lost black leather purse", "Black leather purse with Aadhaar card, near the bus stand.")
    found = _post(client, "found", "Found a purse", "Black purse found near the market, leather, has some cards.")
    _post(client, "found", "Found a dog", "Brown dog with a red collar near the temple.")
    _post(client, "sell", "Black leather purse for sale", "New black leather purse.")  # not lost/found
    matches = client.get("/api/admin/board/matches", headers=editor).json()
    assert [(m["lost"]["reference"], m["found"]["reference"]) for m in matches] == [(lost, found)]
    assert {"black", "leather", "purse"} <= set(matches[0]["words"])
    # Another town's editors don't see it, and "not the same item" hides the pair.
    assert client.get("/api/admin/board/matches", headers={**editor, **ADONI}).json() == []
    assert client.post(f"/api/admin/board/matches/{matches[0]['pair']}/dismiss", headers=editor).json() == {"ok": True}
    assert client.get("/api/admin/board/matches", headers=editor).json() == []
    assert client.post("/api/admin/board/matches/1;drop/dismiss", headers=editor).status_code == 422
    assert client.get("/api/admin/board/matches").status_code == 401


def test_lost_and_found_needs_same_place(client, editor):
    _post(client, "lost", "Lost black leather purse", "Black leather purse.")
    _post(client, "found", "Found black leather purse", "Black leather purse.", town_slug="jonnagiri")
    assert client.get("/api/admin/board/matches", headers=editor).json() == []


# ---------- advertiser report ----------

def test_advertiser_report_link(client, editor):
    ad = _create(client, editor)
    client.post(f"/api/admin/ads/{ad['id']}/status/published", headers=editor)
    client.post("/api/admin/campaigns", headers=editor, json={"kind": "ad", "id": ad["id"], "towns": ["adoni"]})
    client.post("/api/ads/views", json={"ids": [ad["id"]]})
    adoni_ad = client.get("/api/ads", params={"placement": "home"}, headers=ADONI).json()[0]
    client.post("/api/ads/views", json={"ids": [adoni_ad["id"]]}, headers=ADONI)
    client.get(adoni_ad["click_url"], follow_redirects=False)

    link = client.post(f"/api/admin/ads/{ad['id']}/report-link", headers=editor).json()["link"]
    assert "/ad-report#" in link
    key = link.split("#", 1)[1]
    rep = client.get("/api/ad-report", headers={"X-Report-Key": key}).json()
    assert (rep["advertiser"], rep["views"], rep["clicks"]) == ("Sri Lakshmi Jewellers", 2, 1)
    assert sorted(t["town"] for t in rep["towns"]) == ["Adoni", "Pattikonda"] and all(t["running"] for t in rep["towns"])
    month = rep["months"][0]
    assert {t["town"]: (t["views"], t["clicks"]) for t in month["towns"]} == {"Adoni": (1, 1), "Pattikonda": (1, 0)}
    assert "price_note" not in rep and "link_url" not in rep
    # A new link replaces the old one; bad keys get nothing.
    client.post(f"/api/admin/ads/{ad['id']}/report-link", headers=editor)
    assert client.get("/api/ad-report", headers={"X-Report-Key": key}).status_code == 404
    assert client.get("/api/ad-report").status_code == 404
    assert client.post(f"/api/admin/ads/{ad['id']}/report-link").status_code == 401


def test_report_page_is_private(client, tmp_path, monkeypatch):
    from app.config import get_settings
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    assert "noindex" in client.get("/ad-report").text
    assert "Disallow: /ad-report" in client.get("/robots.txt").text
    assert "/ad-report" not in whole_sitemap(client)


# ---------- sunrise, sunset, Rahu kalam ----------

def test_sun_times_match_published_tables():
    # Hyderabad, 21 June 2026 (a Sunday): sunrise 05:42, sunset 18:52 in published tables.
    d = suntimes.for_day(date(2026, 6, 21), 17.385, 78.4867)
    assert (d["sunrise"], d["sunset"]) == ("05:42", "18:52")
    # Sunday: Rahu is the 8th part of the day, Yamagandam the 5th, Gulika the 7th.
    assert d["rahu"]["end"] == d["sunset"] and d["yamagandam"]["start"] == d["noon"]


def test_rahu_kalam_parts_for_each_weekday():
    # With a 06:00-18:00 day the parts are the familiar printed times.
    expected = {0: "07:30", 1: "15:00", 2: "12:00", 3: "13:30", 4: "10:30", 5: "09:00", 6: "16:30"}
    from datetime import datetime, timezone
    rise = datetime(2026, 1, 1, 0, 30, tzinfo=timezone.utc)  # 06:00 IST
    sset = rise + timedelta(hours=12)
    for wd, start in expected.items():
        a, _ = suntimes._part(rise, sset, suntimes.RAHU[wd])
        assert suntimes._hm(a) == start


def test_timings_page_and_api(client, tmp_path, monkeypatch):
    from app.config import get_settings
    days = client.get("/api/timings").json()["days"]
    assert len(days) == 7 and days[0]["date"] == svc.local_today().isoformat()
    blr = client.get("/api/timings", headers=BLR, params={"days": 1}).json()
    assert blr["town"] == "Bengaluru" and blr["days"][0]["sunrise"] != days[0]["sunrise"]
    assert client.get("/api/timings", params={"days": 99}).status_code == 422
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    assert "Rahu kalam today in Pattikonda" in client.get("/timings").text
    assert "/timings</loc>" in whole_sitemap(client)
