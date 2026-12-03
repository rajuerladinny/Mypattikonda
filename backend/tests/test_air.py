"""Air quality from CPCB stations: off until an admin turns it on; only stations near the town."""

from datetime import datetime, timedelta, timezone

import pytest

from app import air, locations
from app.config import get_settings


def rec(station, lat, lon, pollutant, avg, city="Bengaluru"):
    return {"country": "India", "state": "Karnataka", "city": city, "station": station, "last_update": "03-12-2026 10:00:00",
            "latitude": str(lat), "longitude": str(lon), "pollutant_id": pollutant, "pollutant_min": "1", "pollutant_max": "999",
            "pollutant_avg": str(avg)}


RECORDS = [
    # Near Bengaluru's centre: a valid station (3 pollutants incl. PM).
    rec("Hebbal, Bengaluru - KSPCB", 13.03, 77.59, "PM2.5", 72), rec("Hebbal, Bengaluru - KSPCB", 13.03, 77.59, "PM10", 64),
    rec("Hebbal, Bengaluru - KSPCB", 13.03, 77.59, "NO2", 20),
    # Too few pollutants to make an index.
    rec("Silk Board, Bengaluru - KSPCB", 12.92, 77.62, "PM2.5", 140), rec("Silk Board, Bengaluru - KSPCB", 12.92, 77.62, "CO", "NA"),
    # Far away (Chennai): never shown for Bengaluru.
    rec("Alandur, Chennai - TNPCB", 13.0, 80.2, "PM2.5", 55), rec("Alandur, Chennai - TNPCB", 13.0, 80.2, "PM10", 40),
    rec("Alandur, Chennai - TNPCB", 13.0, 80.2, "OZONE", 30, city="Chennai"),
]


@pytest.fixture
def key(monkeypatch):
    monkeypatch.setattr(get_settings(), "data_gov_api_key", "test-key")


def test_off_by_default_and_admin_only(client, editor, writer, key):
    assert client.get("/api/air").json() == {"available": False}
    assert client.put("/api/admin/settings/air-quality", headers=writer, json={"enabled": True}).status_code == 403
    assert client.put("/api/admin/settings/air-quality", headers=editor, json={"enabled": True}).json() == {"enabled": True, "key_set": True}


def test_no_key_no_switch(client, editor, monkeypatch):
    monkeypatch.setattr(get_settings(), "data_gov_api_key", None)
    assert client.put("/api/admin/settings/air-quality", headers=editor, json={"enabled": True}).status_code == 422


def test_nearest_valid_station_and_bands(db, client, editor, key):
    client.put("/api/admin/settings/air-quality", headers=editor, json={"enabled": True})
    calls = []
    now = datetime.now(timezone.utc)
    fetch = lambda: calls.append(1) or RECORDS  # noqa: E731
    with locations.using("bengaluru"):
        d = air.for_town(db, now, fetch)
        assert [s["station"] for s in d["stations"]] == ["Hebbal, Bengaluru - KSPCB"]
        st = d["stations"][0]
        assert (st["aqi"], st["main"], st["band"]["en"]) == (72, "PM2.5", "Satisfactory") and st["km"] < 10
        air.for_town(db, now + timedelta(minutes=30), fetch)  # served from the hour's copy
        assert len(calls) == 1
    # Pattikonda has no station within 25 km.
    assert air.for_town(db, now, fetch) is None
    # A failed refresh keeps the last copy, marked stale.
    with locations.using("bengaluru"):
        def broken():
            raise RuntimeError("offline")
        assert air.for_town(db, now + timedelta(hours=2), broken)["stale"] is True


def test_bands():
    assert [air.band(v)["en"] for v in (0, 50, 51, 101, 250, 350, 450, 600)] == [
        "Good", "Good", "Satisfactory", "Moderate", "Poor", "Very poor", "Severe", "Severe"]
