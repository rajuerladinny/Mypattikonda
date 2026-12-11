"""Town ticker under the Home hero: only real, current items, each linking to its page."""

from datetime import timedelta

from app.models import Category, Deadline, Doctor, Holiday, MarketPrice, Notice, Place, SiteSetting, TtdRelease
from app.services import local_now, local_today


def test_ticker_is_empty_when_there_is_nothing_real(client, db):
    assert client.get("/api/ticker").json() == {"items": []}


def test_ticker_collects_todays_town_items(client, db):
    now, today = local_now(), local_today()
    db.add(Notice(kind="power", title_en="Power cut in Ward 4", title_te="వార్డు 4 లో కరెంట్ కోత", starts_at=now - timedelta(hours=1),
                  ends_at=now + timedelta(hours=3), status="published"))
    db.add(Notice(kind="general", title_en="Draft notice", starts_at=now, status="draft"))
    db.add(Notice(kind="water", title_en="Old notice", starts_at=now - timedelta(days=3), ends_at=now - timedelta(days=2), status="published"))
    db.add(SiteSetting(key="weather_cache@pattikonda", value={"days": [{"date": today.isoformat(), "min_c": 22, "max_c": 31,
                                                                       "rain_mm": 6.0, "rain_prob": 70}]}))
    for d, modal in ((0, 1800), (1, 1500)):
        db.add(MarketPrice(market="Pattikonda", commodity="tomato", price_date=today - timedelta(days=d),
                           min_paise=1000, max_paise=2500, modal_paise=modal, source="t"))
    db.add(Holiday(day=today + timedelta(days=1), name_en="Test Day", name_te="టెస్ట్ దినం", kind="public", source="t", status="published"))
    db.add(Holiday(day=today + timedelta(days=20), name_en="Far holiday", kind="public", source="t", status="published"))
    db.add(Deadline(title_en="Test exam fee", last_day=today + timedelta(days=3), source_url="https://example.com", status="published"))
    db.add(Deadline(title_en="Far deadline", last_day=today + timedelta(days=30), source_url="https://example.com", status="published"))
    db.add(TtdRelease(kind="special_entry", title_en="₹300 darshan for March", opens_at=now + timedelta(days=4), source="t", status="published"))
    cat = Category(slug="ticker-shops", group_key="shops", name_en="Shops", status="published")
    db.add(cat)
    db.flush()
    db.add(Place(slug="new-test-shop", category_id=cat.id, name_en="New Test Shop", locality="Bus stand", status="published"))
    db.add(Place(slug="draft-shop", category_id=cat.id, name_en="Draft Shop", status="draft"))
    db.add(Doctor(name="Dr Test", status="published", opd_hours=[{"days": [today.weekday()], "opens": "09:00", "closes": "13:00"}]))
    db.add(Doctor(name="Dr Other day", status="published", opd_hours=[{"days": [(today.weekday() + 1) % 7], "opens": "09:00", "closes": "13:00"}]))
    db.commit()

    items = client.get("/api/ticker").json()["items"]
    by_kind = {}
    for i in items:
        by_kind.setdefault(i["kind"], []).append(i)
    # Urgent notices lead; nothing old, far away or unpublished.
    assert items[0]["text_en"] == "Power cut in Ward 4" and items[0]["icon"] == "⚡" and items[0]["url"] == "/notices"
    texts = " | ".join(i["text_en"] for i in items)
    for gone in ("Draft", "Old notice", "Far holiday", "Far deadline"):
        assert gone not in texts
    assert by_kind["weather"][0]["text_en"] == "Today 22–31°C, rain likely (70%)"
    assert by_kind["price"][0]["text_en"] == "Tomato ₹18/kg ▲" and by_kind["price"][0]["icon"] == "🍅"
    assert by_kind["holiday"][0]["text_en"] == "Holiday tomorrow: Test Day" and by_kind["holiday"][0]["text_te"] == "రేపు సెలవు: టెస్ట్ దినం"
    assert by_kind["deadline"][0]["url"] == "/deadlines" and by_kind["deadline"][0]["text_en"].startswith("Last date ")
    assert by_kind["tirumala"][0]["text_en"].startswith("₹300 darshan for March: booking opens ")
    assert [s["url"] for s in by_kind["shop"]] == ["/shops/new-test-shop"]
    assert by_kind["shop"][0]["text_en"] == "New on Mana Ooru: New Test Shop · Bus stand"
    assert by_kind["doctors"][0]["text_en"] == "1 doctor with OPD today"
    assert all(i["text_te"] and i["url"].startswith("/") for i in items)


def test_ticker_skips_stale_weather(client, db):
    db.add(SiteSetting(key="weather_cache@pattikonda", value={"days": [{"date": "2020-01-01", "min_c": 20, "max_c": 30}]}))
    db.commit()
    assert client.get("/api/ticker").json()["items"] == []
