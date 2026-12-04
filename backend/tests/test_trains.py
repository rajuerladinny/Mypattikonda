"""Trains at the town's station: entered by editors from the timetable, shown with the next trains."""

from datetime import datetime, timedelta

import pytest

from app import services as svc
from app.routers.trains import next_trains, parse_days
from app.models import Train

SRC = "Indian Railways timetable (NTES), checked 4 Dec 2026"


def test_parse_days():
    assert parse_days("daily") == [] and parse_days("") == []
    assert parse_days("Mon-Sat") == [0, 1, 2, 3, 4, 5]
    assert parse_days("Tue, Fri") == [1, 4]
    assert parse_days("except Sun") == [0, 1, 2, 3, 4, 5]
    assert parse_days("Sat-Mon") == [0, 5, 6]
    assert parse_days("mon-sun") == []
    with pytest.raises(ValueError):
        parse_days("someday")


def test_import_publish_and_public_page(client, editor):
    assert client.get("/api/trains").json() == {"station": None, "trains": [], "next": []}
    lines = "\n".join([
        "17603 | Kacheguda - Yelahanka Express | Kacheguda | Yelahanka | 05:10 | 05:15 | daily | 2",
        "12345 | Weekly Superfast | Origin Town | End Town | 23:50 | - | Tue,Fri",
        "99999 | Bad time | A town | B town | 25:00 | 01:00 | daily",
        "17603 | Same again | A town | B town | 01:00 | 01:05 | daily",
        "11111 | No times | A town | B town | - | - | daily",
        "not enough parts",
    ])
    r = client.post("/api/admin/trains/import", headers=editor, json={"lines": lines, "source": SRC}).json()
    assert r["added"] == 2 and [p["line"] for p in r["problems"]] == [3, 4, 5, 6]
    assert client.get("/api/trains").json()["trains"] == []  # drafts until checked
    assert client.post("/api/admin/trains/publish-drafts", headers=editor).json() == {"published": 2}
    st = client.put("/api/admin/station", headers=editor, json={"name": "Guntakal Junction", "code": "gtl"}).json()
    assert st["code"] == "GTL"
    pub = client.get("/api/trains").json()
    assert pub["station"]["name"] == "Guntakal Junction"
    t = next(x for x in pub["trains"] if x["number"] == "17603")
    assert (t["arrives"], t["departs"], t["platform"], t["days"]) == ("05:10", "05:15", "2", [])
    assert t["verified_at"] == svc.local_today().isoformat() and "source" not in t
    weekly = next(x for x in pub["trains"] if x["number"] == "12345")
    assert weekly["departs"] is None and weekly["days"] == [1, 4]
    assert client.get("/api/trains", headers={"X-Location": "adoni"}).json()["trains"] == []


def test_next_trains_today_then_tomorrow():
    tz = svc.local_now().tzinfo
    now = datetime(2026, 12, 7, 22, 0, tzinfo=tz)  # a Monday, 10 pm
    early = Train(number="1", name="Early", origin="A", destination="B", departs=datetime(2026, 1, 1, 5, 15).time(), days=[])
    late = Train(number="2", name="Late", origin="A", destination="B", arrives=datetime(2026, 1, 1, 23, 50).time(), days=[0])
    tue = Train(number="3", name="Tuesday only", origin="A", destination="B", departs=datetime(2026, 1, 1, 6, 0).time(), days=[1])
    wed = Train(number="4", name="Wednesday only", origin="A", destination="B", departs=datetime(2026, 1, 1, 6, 0).time(), days=[2])
    nxt = next_trains([early, late, tue, wed], now)
    assert [(n["number"], n["tomorrow"]) for n in nxt] == [("2", False), ("1", True), ("3", True)]


def test_editing_and_validation(client, editor):
    body = {"number": "17604", "name": "Return Express", "origin": "Yelahanka", "destination": "Kacheguda",
            "departs": "18:30", "days": "Mon-Sat", "source": SRC}
    t = client.post("/api/admin/trains", headers=editor, json=body).json()
    assert t["status"] == "draft" and t["days"] == [0, 1, 2, 3, 4, 5]
    assert client.post("/api/admin/trains", headers=editor, json={**body, "departs": None}).status_code == 422
    assert client.post("/api/admin/trains", headers=editor, json={**body, "days": "Funday"}).status_code == 422
    assert client.post("/api/admin/trains", headers=editor, json={**body, "departs": "7pm"}).status_code == 422
    e = client.put(f"/api/admin/trains/{t['id']}", headers=editor, json={**body, "platform": "1A"}).json()
    assert e["platform"] == "1A"
    assert client.post(f"/api/admin/trains/{t['id']}/checked", headers=editor).json()["verified_at"]
    assert client.delete(f"/api/admin/trains/{t['id']}", headers=editor).status_code == 204
    assert client.post("/api/admin/trains", json=body).status_code in (401, 403)
    assert client.put("/api/admin/station", headers=editor).json() is None
