"""Home live feed."""

from datetime import timedelta

from app.models import Classified, MarketPrice, NewsFeed, NewsItem, Notice, SiteSetting
from app.services import local_now, local_today


def test_live_feed_orders_pinned_first_and_mixes_town_and_news(client, db):
    now = local_now()
    db.add(Notice(kind="power", title_en="Power cut in Ward 4", title_te="వార్డు 4 లో కరెంట్ కోత", starts_at=now - timedelta(hours=1),
                  ends_at=now + timedelta(hours=3), status="published"))
    db.add(Notice(kind="exam", title_en="SSC results today", starts_at=now - timedelta(hours=2), status="published"))
    db.add(Notice(kind="general", title_en="Draft notice", starts_at=now, status="draft"))
    for d, modal in ((0, 1800), (1, 1500)):
        db.add(MarketPrice(market="Pattikonda", commodity="tomato", price_date=local_today() - timedelta(days=d),
                           min_paise=1000, max_paise=2500, modal_paise=modal, source="t"))
    db.add(Classified(kind="lost", title="Lost goat", description="Brown goat near the tank.", contact_name="R",
                      contact_phone="9000000000", expires_on=local_today() + timedelta(days=5), reference="BRD-X",
                      manage_hash="x", status="published", published_at=now - timedelta(minutes=30)))
    feed = NewsFeed(section="cricket", name="Test", url="https://example.com/rss")
    db.add(feed)
    db.flush()
    db.add(NewsItem(feed_id=feed.id, section="cricket", title="India win the series", url="https://example.com/a",
                    source_name="Example", published_at=now - timedelta(minutes=10)))
    db.add(SiteSetting(key="weather_cache@pattikonda", value={"rain_alert": local_today().isoformat(),
                                                   "days": [{"date": local_today().isoformat(), "rain_mm": 12.5, "rain_prob": 80}]}))
    db.commit()
    items = client.get("/api/live").json()["items"]
    kinds = [i["kind"] for i in items]
    assert {i["title_en"] for i in items if i["pinned"]} == {"Power cut in Ward 4", "Rain expected today"}
    assert kinds[:2] in (["notice", "weather"], ["weather", "notice"])
    assert {"exam", "price", "board", "cricket"} <= set(kinds)
    price = next(i for i in items if i["kind"] == "price")
    assert "Tomato ₹18/kg ▲" in price["body_en"]
    news = next(i for i in items if i["kind"] == "cricket")
    assert news["external"] and news["url"].startswith("https://")
    assert all(i["title_en"] != "Draft notice" for i in items)
    # Everything after the pinned items is newest first.
    rest = [i["at"] for i in items if not i["pinned"]]
    assert rest == sorted(rest, reverse=True)
