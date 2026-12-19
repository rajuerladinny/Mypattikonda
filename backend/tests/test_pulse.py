from datetime import date, timedelta

from app import locations, retention, services
from app.models import AreaPlace, NeighbourNeed, ShopPosition

PATH = "/api/neighbour-needs/pulse"
BLR = {"X-Location": "bengaluru"}


def test_pulse_sunday_monday_privacy_and_expiry(client, db, monkeypatch):
    monday = date(2026, 12, 21)
    sunday = monday - timedelta(days=1)
    prior = monday - timedelta(days=7)
    monkeypatch.setattr(services, "local_today", lambda: sunday)

    def read(radius=1):
        return client.get(PATH, params={"radius": radius}, headers=BLR).json()

    assert client.get(PATH + "?radius=1").status_code == 404
    assert client.get(PATH + "?radius=2", headers=BLR).status_code == 422
    with locations.using("bengaluru"):
        for category, radius, n in [("schools", 1, 4), ("colleges", 1, 2), ("schools", 3, 3)]:
            for i in range(n):
                db.add(NeighbourNeed(week=prior, token_hash=f"private-{category}-{radius}-{i}",
                                     category=category, radius=radius))
        db.commit()
    retention.run(db, sunday)
    assert read()["history"] == []
    assert read()["needs"] == [{"category": "schools", "count": 4}]
    monkeypatch.setattr(services, "local_today", lambda: monday)
    assert retention.run(db, monday)["neighbour-needs"] == 9
    assert retention.run(db, monday)["neighbour-needs"] == 0
    result = read()
    assert result["needs"] == []
    assert result["history"] == [{"category": "schools", "count": 4, "week": prior.isoformat()}]
    assert "private-" not in str(result)
    assert read(3)["history"][0]["count"] == 3
    assert read(5)["history"] == []
    retention.run(db, monday + timedelta(weeks=8))
    assert read()["history"] == []


def test_pulse_only_visible_reviewed_changes(client, db, monkeypatch):
    day = date(2026, 12, 21)
    monkeypatch.setattr(services, "local_today", lambda: day)
    with locations.using("bengaluru"):
        for key in ("approved", "gone", "pending", "far", "estimated", "pin", "old"):
            db.add(AreaPlace(ref_id="pulse-"+key, area="kodigehalli", name=key, category="pharmacies",
                             list="retail", type="pharmacy", locality="Demo", band=100, active=True,
                             lat=13.022 if key == "far" else 13.005, lon=77.73,
                             pos_source="estimate" if key in ("estimated", "pin") else "osm",
                             check=key != "pin", decided=None if key in ("pending", "pin") else "confirmed",
                             decided_on=day if key != "old" else day - timedelta(days=1),
                             gone_on=day if key == "gone" else None))
        db.add(ShopPosition(ref_id="pulse-pin", lat=13.005, lon=77.73, source="editor", saved_on=day))
        db.commit()

    def updates(radius):
        data = client.get(PATH, params={"radius": radius}, headers=BLR).json()
        return {u["name"]: u["kind"] for u in data["updates"] if u["id"].startswith("pulse-")}

    assert updates(1) == {"approved": "confirmed", "pin": "pin"}
    assert updates(3) == {**updates(1), "far": "confirmed"}
