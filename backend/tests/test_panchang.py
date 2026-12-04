"""The calendar day (panchangam): the astronomy against Meeus' worked examples and known new and full
moons, and the calendar against known festival days. Pattikonda's coordinates."""

from datetime import date, datetime, timedelta, timezone

from app import panchang as p

UTC = timezone.utc
PK = (15.4, 77.52)


def test_sun_and_moon_match_meeus_examples():
    assert abs(p.moon_longitude_T((2448724.5 - 2451545) / 36525) - 133.162655) < 0.00005  # example 47.a
    assert abs(p.sun_true_longitude_T((2448908.5 - 2451545) / 36525) - 199.90988) < 0.00005  # example 25.a


def _moment(start: datetime, angle: int) -> datetime:
    t = start
    while True:
        t = p.next_boundary(p._elong, t, 12, 12.19)
        if round(p._elong(t)) % 360 == angle:
            return t
        t += timedelta(minutes=5)


def test_new_and_full_moon_within_two_minutes_of_eclipse_times():
    nm = _moment(datetime(2024, 4, 7, tzinfo=UTC), 0)  # total solar eclipse; new moon 18:21 UTC (NASA)
    assert abs((nm - datetime(2024, 4, 8, 18, 21, tzinfo=UTC)).total_seconds()) < 120
    fm = _moment(datetime(2025, 3, 12, tzinfo=UTC), 180)  # total lunar eclipse; full moon 06:55 UTC
    assert abs((fm - datetime(2025, 3, 14, 6, 55, tzinfo=UTC)).total_seconds()) < 120


def test_ugadi_and_year_names():
    d = p.for_day(date(2025, 3, 30), *PK)  # Ugadi 2025: Chaitra shukla pratipada, Vishvavasu
    assert (d["tithi"]["index"], d["masa"]["name"]["en"], d["samvatsara"]["name"]["en"]) == (0, "Chaitra", "Vishvavasu")
    d = p.for_day(date(2026, 3, 19), *PK)  # amavasya ends just after sunrise; the new year starts that day
    assert d["tithi"]["name"]["en"] == "Amavasya" and d["tithi"]["ends"]["time"] in ("06:52", "06:53", "06:54", "06:55")
    assert p.for_day(date(2026, 3, 20), *PK)["samvatsara"]["name"]["en"] == "Parabhava"
    assert p.for_day(date(2026, 3, 20), *PK)["samvatsara"]["name"]["te"] == "పరాభవ"


def test_deepavali_amavasya_and_adhika_month():
    d = p.for_day(date(2025, 10, 21), *PK)  # Deepavali 2025: amavasya ends about 17:54
    assert d["tithi"]["name"]["en"] == "Amavasya" and d["masa"]["name"]["en"] == "Ashvayuja"
    assert abs(int(d["tithi"]["ends"]["time"][:2]) * 60 + int(d["tithi"]["ends"]["time"][3:]) - (17 * 60 + 54)) <= 3
    d = p.for_day(date(2026, 6, 1), *PK)  # 2026 has an adhika Jyeshtha (17 May - 15 June)
    assert d["masa"]["adhika"] and d["masa"]["name"]["en"] == "Adhika Jyeshtha"
    assert not p.for_day(date(2026, 6, 20), *PK)["masa"]["adhika"]


def test_week_is_consistent():
    days = p.week(date(2026, 12, 1), *PK, days=7)
    assert len(days) == 7
    for d in days:
        assert d["paksha"]["en"] == ("Shukla" if d["tithi"]["index"] < 15 else "Krishna")
        assert d["karana"]["index"] // 2 == d["tithi"]["index"]
        assert d["tithi"]["ends"]["at"] > d["date"]


def test_hidden_until_an_admin_compares_and_switches_it_on(client, editor, writer):
    assert client.get("/api/panchang").json() == {"enabled": False, "days": []}
    week = client.get("/api/admin/panchang", headers=writer).json()  # editors can always look, to compare
    assert week["on"] is False and len(week["days"]) == 7
    assert client.put("/api/admin/panchang", headers=writer, json={"on": True, "compared_with": "x"}).status_code == 403
    assert client.put("/api/admin/panchang", headers=editor, json={"on": True}).status_code == 422
    r = client.put("/api/admin/panchang", headers=editor, json={"on": True, "compared_with": "Printed panchangam 2026-27, 1-7 Dec"}).json()
    assert r["on"] and r["compared_with"].startswith("Printed")
    pub = client.get("/api/panchang?days=3").json()
    assert pub["enabled"] and len(pub["days"]) == 3 and "tithi" in pub["days"][0]
    client.put("/api/admin/panchang", headers=editor, json={"on": False})
    assert client.get("/api/panchang").json()["enabled"] is False
