from datetime import datetime, timedelta, timezone

from app import weather


def _raw(start: datetime, hours: int = 72, rain_on_day: int = 1):
    series = []
    for h in range(hours):
        t = start + timedelta(hours=h)
        local_day = (t + timedelta(hours=5, minutes=30)).date()
        rainy = local_day == (start + timedelta(hours=5, minutes=30)).date() + timedelta(days=rain_on_day)
        series.append({"time": t.strftime("%Y-%m-%dT%H:%M:%SZ"), "data": {
            "instant": {"details": {"air_temperature": 24 + (h % 24) / 3, "relative_humidity": 60, "wind_speed": 3.0}},
            "next_1_hours": {"summary": {"symbol_code": "rain" if rainy else "clearsky_day"},
                             "details": {"precipitation_amount": 1.0 if rainy else 0.0}},
            "next_6_hours": {"summary": {"symbol_code": "rain" if rainy else "fair_day"},
                             "details": {"precipitation_amount": 6.0 if rainy else 0.0, "probability_of_precipitation": 90 if rainy else 5}},
        }})
    return {"properties": {"timeseries": series}}


START = datetime(2026, 11, 24, 0, 0, tzinfo=timezone.utc)


def test_summarise_daily_rows_and_rain_alert():
    s = weather.summarise(_raw(START))
    assert s["current"]["wind_kmh"] == 11 and s["current"]["symbol"] == "clearsky_day"
    days = {d["date"]: d for d in s["days"]}
    rainy = days["2026-11-25"]
    assert rainy["rain_mm"] == 24.0  # 24 hourly steps x 1 mm, 6-hour blocks not double-counted
    assert rainy["rain_prob"] == 90 and rainy["symbol"] == "rain"
    assert days["2026-11-24"]["rain_mm"] == 0 and days["2026-11-24"]["max_c"] >= days["2026-11-24"]["min_c"]
    assert s["rain_alert"] == "2026-11-25"


def test_cache_refresh_and_stale_fallback(db):
    calls = []
    def ok():
        calls.append(1)
        return _raw(START)
    def fail():
        raise RuntimeError("network down")
    first = weather.get_forecast(db, now=START, fetch=ok)
    assert first["stale"] is False and "MET Norway" in first["attribution"]
    weather.get_forecast(db, now=START + timedelta(minutes=10), fetch=ok)
    assert len(calls) == 1  # cached for 30 minutes
    later = weather.get_forecast(db, now=START + timedelta(hours=2), fetch=fail)
    assert later["stale"] is True and later["days"]  # last good copy
    db.query(weather.SiteSetting).delete()
    db.commit()
    assert weather.get_forecast(db, now=START, fetch=fail) is None


def test_weather_endpoint(client, monkeypatch):
    monkeypatch.setattr(weather, "fetch_raw", lambda: _raw(START))
    monkeypatch.setattr(weather.get_forecast, "__defaults__", (None, lambda: _raw(START)))
    r = client.get("/api/weather")
    assert r.status_code == 200 and len(r.json()["days"]) >= 3


def test_user_agent_identifies_site_without_personal_data():
    ua = weather._user_agent()
    assert ua.startswith("ManaOoru/1.0 (+http") and "@" not in ua


def test_the_days_ahead_in_one_sentence():
    def days(*rain):
        return {"days": [{"date": f"2026-12-{28 + n}", "min_c": 20, "max_c": 25 if n == 0 else 30 + n % 2, "rain_mm": mm} for n, mm in enumerate(rain)]}

    dry = weather.week_line(days(9, 0, 0, 0), "2026-12-28")  # today is left out: late in the day it holds only the hours left
    assert dry["en"] == "No rain expected in Pattikonda for the next 3 days. Days 30–31°C, nights 20°C."
    assert weather.week_line(days(0, 0, 2.4, 0.4), "2026-12-28")["en"].startswith("Some rain likely in Pattikonda on Wed 30.")
    assert weather.week_line(days(0, 0, 0.3, 0), "2026-12-28")["en"].startswith("Little or no rain")
    assert "బుధ 30" in weather.week_line(days(0, 0, 2.4, 0), "2026-12-28")["te"]
    assert weather.week_line(days(0, 0), "2026-12-28") is None and weather.week_line(None, "2026-12-28") is None
