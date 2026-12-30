"""Six small repairs: the name in Kannada, today's high in the evening, singular words and tidy names from the maps."""
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app import weather
from app.area_places import CATEGORY_LABELS, counted, short_label, tidy_name

ROOT = Path(__file__).resolve().parents[2]


def test_the_name_in_kannada_is_namma_ooru_everywhere():
    files = [p for d, kinds in ((ROOT / "frontend/src", (".ts", ".tsx")), (ROOT / "backend/app", (".py",))) for p in d.rglob("*") if p.suffix in kinds]
    assert len(files) > 200
    assert [str(p.relative_to(ROOT)) for p in files if any(w in p.read_text(encoding="utf-8") for w in ("ಮನ ಊರು", "ಮನಾ ಊರು"))] == []


def _raw(start: datetime, temps: list[float]) -> dict:
    return {"properties": {"timeseries": [
        {"time": (start + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M:%SZ"),
         "data": {"instant": {"details": {"air_temperature": t}}, "next_1_hours": {"summary": {"symbol_code": "fair_day"}, "details": {"precipitation_amount": 0}}}}
        for i, t in enumerate(temps)]}}


NOON = datetime(2026, 12, 30, 6, 30, tzinfo=timezone.utc)  # noon in India
EVENING = NOON + timedelta(hours=7)


def test_the_evening_keeps_the_high_of_the_day(db):
    weather.get_forecast(db, now=NOON, fetch=lambda: _raw(NOON, [31, 32, 32, 30, 28, 27, 26, 25]))
    late = weather.get_forecast(db, now=EVENING, fetch=lambda: _raw(EVENING, [24, 23, 22, 21]))
    assert (late["days"][0]["max_c"], late["days"][0]["min_c"]) == (32, 21)
    assert "rest" not in late["days"][0]


def test_without_an_earlier_forecast_the_evening_says_so(db, client, monkeypatch):
    late = weather.get_forecast(db, now=EVENING, fetch=lambda: _raw(EVENING, [24, 23, 22, 21]))
    assert late["days"][0]["rest"] is True
    monkeypatch.setattr("app.services.local_today", lambda: EVENING.date())
    card = client.get("/api/today").json()["weather"]
    assert card["temp_c"] == 24 and card["max_c"] is None  # the card shows 24°C, not "21–24°C" as the day
    from app import whatsapp
    monkeypatch.setattr(weather, "get_forecast", lambda db: late)
    text = whatsapp._weather(db, False)
    assert "Now: 24°C" in text and "21°–24°C" not in text


def test_one_of_a_kind_is_singular():
    assert counted(7, "Banks and ATMs") == "7 banks and ATMs"
    assert counted(1, "Gyms and yoga centres") == "1 gym or yoga centre"
    assert counted(1, "Bus stands") == "1 bus stand"
    assert counted(1, "Churches") == "1 church"
    assert counted(1200, "Schools") == "1,200 schools"
    assert short_label("Hospitals and clinics") == "Hospitals" and short_label("Bike and car mechanics") == "Bike and car mechanics"
    for en, _kn in CATEGORY_LABELS.values():
        assert not counted(1, short_label(en)).endswith("s"), en


def test_names_from_the_maps_are_tidy():
    assert tidy_name("APSRTC Bus Station  , Manglagiri") == "APSRTC Bus Station, Manglagiri"
    assert tidy_name("Iris Florets - BEML Layout ,Kundhanahalli") == "Iris Florets - BEML Layout, Kundhanahalli"
    assert tidy_name("Sri Sai Stores") == "Sri Sai Stores"
