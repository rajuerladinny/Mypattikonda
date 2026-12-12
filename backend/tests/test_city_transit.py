from datetime import datetime

import httpx
import pytest

from app.routers import city_transit as feed

BLR = {"X-Location": "bengaluru"}
NOW = int(datetime(2026, 12, 12, 23, 55, tzinfo=feed._IST).timestamp())


def buses():
    row = {"route": "TEST", "at": "00:04", "towards": "Airport", "bus": "private"}
    return {"system": "bengaluru", "stop": {"name": "Test stop"},
            "live": {"feed_age_s": 15, "buses": [row, dict(row, in_min=-1), dict(row, at="23:54")]},
            "timetable": {"departures": [row, dict(row, at="02:30"), dict(row, at="27:10")]}}


def test_arrivals_expire_and_roll_over_midnight():
    data = buses()
    board = feed._buses(data, NOW, NOW)
    assert board["predictions"] == board["scheduled"] == [
        {"route": "TEST", "at": "00:04", "towards": "Airport", "wait": 9}]
    data["live"]["feed_age_s"] = 120
    assert feed._buses(data, NOW + 1, NOW)["predictions"] == []


def test_traffic_filters_and_checks_freshness():
    row = {"place": "Test", "city": "bengaluru", "type": "works", "status": "active", "text": "Road works",
           "source_url": "javascript:invalid"}
    data = {"city": "bengaluru", "freshness": {"ok": True, "fetched": NOW},
            "features": [{"properties": p} for p in (row, dict(row, source_url="https://x.com/blrcitytraffic/status/123"),
                                                    dict(row, end=NOW), dict(row, city="other"))]}
    result = feed._traffic(data, NOW, NOW)
    assert len(result["alerts"]) == 1 and result["alerts"][0]["url"].endswith("/123")
    with pytest.raises(ValueError):
        feed._traffic(data, NOW + 901, NOW)
    data["freshness"]["ok"] = False
    with pytest.raises(ValueError):
        feed._traffic(data, NOW, NOW)


def test_public_feed_is_city_scoped_and_cached(client, monkeypatch):
    monkeypatch.setattr(feed, "_CACHE", {})
    calls = []
    monkeypatch.setattr(feed, "_fetch", lambda key: calls.append(key) or buses())
    url = "/api/city-transit/whitefield"
    assert client.get(url).status_code == 404
    assert client.get("/api/city-transit/unknown", headers=BLR).status_code == 404
    for _ in range(2):
        r = client.get(url, headers=BLR)
        assert r.json()["available"] and r.headers["cache-control"] == "no-store"
        assert "private" not in r.text
    assert calls == ["whitefield"]


def test_feed_outage_returns_no_invented_results(client, monkeypatch):
    monkeypatch.setattr(feed, "_CACHE", {})
    def offline(key):
        raise httpx.ReadTimeout("offline")
    monkeypatch.setattr(feed, "_fetch", offline)
    result = client.get("/api/city-transit/traffic", headers=BLR).json()
    assert result["available"] is False and "alerts" not in result
