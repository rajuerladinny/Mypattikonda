"""This week's prices against last week's, the Sunday alert, and a search-friendly page per crop."""

from datetime import datetime, time, timedelta

from app import auto_alerts, locations, price_trends, push
from app import services as svc
from app.models import MarketPrice
from tests.sitemaps import whole_sitemap


def _prices(db, crop: str, days_and_paise: list[tuple[int, int]], market: str = "Pattikonda"):
    today = svc.local_today()
    for d, p in days_and_paise:
        db.add(MarketPrice(market=market, commodity=crop, price_date=today - timedelta(days=d),
                           min_paise=p - 200, max_paise=p + 200, modal_paise=p, source="test"))
    db.commit()


def test_week_against_last_week(db):
    _prices(db, "tomato", [(0, 2200), (2, 2000), (8, 1800), (10, 2200)])  # this week 21, last week 20
    _prices(db, "groundnut", [(1, 6500), (3, 6300), (9, 7000), (12, 7000)])  # quintal crop: falls ~9%
    _prices(db, "onion", [(1, 2500)])  # one day only: no change shown
    _prices(db, "cotton", [(9, 7000), (11, 7100)])  # nothing this week: left out
    items = {x["slug"]: x for x in price_trends.week(db, "Pattikonda", svc.local_today())}
    assert set(items) == {"tomato", "groundnut", "onion"}
    t = items["tomato"]
    assert (t["average"], t["last_average"], t["change_pct"], t["days"], t["last_days"]) == (21.0, 20.0, 5, 2, 2)
    assert t["high"]["price"] == 24.0 and t["low"]["price"] == 18.0 and t["latest"]["price"] == 22.0
    g = items["groundnut"]
    assert (g["unit"], g["average"], g["change_pct"]) == ("quintal", 6400, -9)
    assert items["onion"]["change_pct"] is None
    lines = price_trends.summary_lines(list(items.values()))
    assert lines["en"] == "Groundnut ₹6,400/quintal ▼9% · Tomato ₹21/kg ▲5%"
    assert lines["te"].startswith("వేరుశనగ క్వింటాలుకు ₹6,400 ▼9%")


def test_week_api(client, db):
    _prices(db, "tomato", [(0, 2200), (2, 2000), (8, 1800), (10, 2200)])
    r = client.get("/api/market-prices/week").json()
    assert r["market"] == "Pattikonda" and [x["slug"] for x in r["items"]] == ["tomato"]
    assert client.get("/api/market-prices/week?market=Nowhere").status_code == 404


def test_sunday_evening_alert_once(db, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, url="/", tag=None, area_id=None:
                        sent.append((locations.here().slug, topic, title["en"], body["en"], url)))
    today = svc.local_today()
    sunday = today + timedelta(days=(6 - today.weekday()))
    at = lambda day, h: datetime.combine(day, time(h), tzinfo=svc.local_now().tzinfo)  # noqa: E731
    _prices(db, "tomato", [(0, 2200), (2, 2000), (8, 1800), (10, 2200)])
    monkeypatch.setattr(svc, "local_today", lambda: sunday)
    # prices are relative to the real today; compute the week on the real today so the data lines up
    monkeypatch.setattr(price_trends, "week", lambda db, m, d, _w=price_trends.week: _w(db, m, today))
    assert auto_alerts.send_price_week(db, at(sunday - timedelta(days=1), 19)) == 0  # Saturday: nothing
    assert auto_alerts.send_price_week(db, at(sunday, 12)) == 0  # Sunday noon: nothing
    assert auto_alerts.send_price_week(db, at(sunday, 19)) == 1
    assert auto_alerts.send_price_week(db, at(sunday, 20)) == 0  # once a week
    assert sent == [("pattikonda", "prices", "📊 Prices this week · Pattikonda market", "Tomato ₹21/kg ▲5% (vs last week)",
                     "/market-prices#week")]


def test_no_alert_without_two_weeks_of_prices(db, monkeypatch):
    monkeypatch.setattr(push, "send_topic", lambda *a, **k: (_ for _ in ()).throw(AssertionError("sent")))
    _prices(db, "tomato", [(0, 2200)])
    today = svc.local_today()
    sunday = today + timedelta(days=(6 - today.weekday()))
    assert auto_alerts.send_price_week(db, datetime.combine(sunday, time(19), tzinfo=svc.local_now().tzinfo)) == 0


def test_crop_page_for_search(client, db, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<html><head><meta name="description" content="x" /><title>x</title></head><body></body></html>')
    settings = svc.get_settings()
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    monkeypatch.setattr(settings, "site_url", "https://pattikonda.example")
    _prices(db, "groundnut", [(1, 6500), (3, 6300), (9, 7000), (12, 7000)])
    r = client.get("/market-prices/groundnut")
    assert r.status_code == 200
    yesterday = (svc.local_today() - timedelta(days=1)).strftime("%-d %b %Y")
    assert f"<title>Groundnut price at Pattikonda market · {yesterday}" in r.text
    assert "Groundnut price at Pattikonda market on" in r.text and "₹6,500 per quintal" in r.text
    assert "9% lower than last week" in r.text
    assert 'rel="canonical" href="https://pattikonda.example/market-prices/groundnut"' in r.text
    te = client.get("/market-prices/groundnut?lang=te").text
    assert f"వేరుశనగ ధర {yesterday}" in te
    assert client.get("/market-prices/cotton").status_code == 404  # no prices: no page
    assert client.get("/market-prices/mangoes").status_code == 404
    sm = whole_sitemap(client)
    assert "/market-prices/groundnut" in sm and "/market-prices/cotton" not in sm
    _prices(db, "tomato", [(0, 2200)])
    assert "/market-prices/tomato" not in whole_sitemap(client)  # the main prices page already is tomato
    assert 'rel="canonical" href="https://pattikonda.example/market-prices"' in client.get("/market-prices/tomato").text
