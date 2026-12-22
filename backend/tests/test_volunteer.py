"""Become your town's editor: offers are private, seen by admins from every town, and cleaned up."""

from datetime import timedelta

from sqlalchemy import select

from app import locations, ratelimit, retention
from app import services as svc
from app.models import VolunteerApplication

OFFER = {"name": "Sample Volunteer", "phone": "+91 98480 22222", "email": "", "languages": ["te", "en", "xx"], "hours": "3-5",
         "about": "I run a mobile shop near the bus stand and know most shops here.", "consent": True}


def test_offer_is_saved_once_per_number(client, db):
    assert client.get("/api/volunteer").json()["has_editor"] is True  # Pattikonda has "Writer"
    assert client.get("/api/volunteer", headers={"X-Location": "gooty"}).json() == {"town": "Gooty", "town_te": "గుత్తి", "has_editor": False}
    assert client.post("/api/volunteer", json=OFFER, headers={"X-Location": "gooty"}).status_code == 201
    assert client.post("/api/volunteer", json=OFFER | {"hours": "6+"}, headers={"X-Location": "gooty"}).status_code == 201
    with locations.using("gooty"):
        rows = db.scalars(select(VolunteerApplication)).all()
    assert len(rows) == 1 and rows[0].phone == "9848022222" and rows[0].hours == "6+" and rows[0].languages == "te,en" and rows[0].email is None


def test_refused(client):
    for bad in ({"consent": False}, {"phone": "12345"}, {"email": "not-an-email"}, {"languages": ["xx"]}, {"hours": "10"}, {"about": "short"}):
        ratelimit.reset()  # three offers a day from one connection
        assert client.post("/api/volunteer", json=OFFER | bad).status_code == 422, bad
    assert client.post("/api/volunteer", json=OFFER | {"website": "x"}).json() == {"ok": True}


def test_admins_see_offers_from_every_town(client, db, editor, writer):
    client.post("/api/volunteer", json=OFFER, headers={"X-Location": "gooty"})
    client.post("/api/volunteer", json=OFFER | {"phone": "9000011111", "name": "Another"})
    assert client.get("/api/admin/volunteers", headers=writer).status_code == 403  # only admins
    got = client.get("/api/admin/volunteers", headers=editor).json()
    assert {(g["town"], g["name"]) for g in got} == {("gooty", "Sample Volunteer"), ("pattikonda", "Another")}
    g = next(x for x in got if x["town"] == "gooty")
    assert client.post(f"/api/admin/volunteers/gooty/{g['id']}", json={"status": "accepted"}, headers=editor).json() == {"ok": True}
    assert client.post(f"/api/admin/volunteers/pattikonda/{g['id']}", json={"status": "declined"}, headers=editor).status_code in (200, 404)
    got = {x["town"]: x["status"] for x in client.get("/api/admin/volunteers", headers=editor).json()}
    assert got["gooty"] == "accepted"
    # Not public anywhere.
    assert "9848022222" not in client.get("/api/volunteer").text


def test_closed_offers_are_deleted_after_180_days(client, db, editor):
    client.post("/api/volunteer", json=OFFER)
    a = db.scalar(select(VolunteerApplication))
    a.status, a.closed_on = "declined", svc.local_today() - timedelta(days=180)
    db.commit()
    retention.run(db)
    assert len(client.get("/api/admin/volunteers", headers=editor).json()) == 1
    a.closed_on = svc.local_today() - timedelta(days=181)
    db.commit()
    retention.run(db)
    assert client.get("/api/admin/volunteers", headers=editor).json() == []
