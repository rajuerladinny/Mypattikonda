"""Residents confirm listings: three phones from two connections renew the last-checked date."""

from datetime import timedelta

from app import services as svc
from app.models import Category, Place

DEV = ["phone-aaaaaaaa", "phone-bbbbbbbb", "phone-cccccccc", "phone-dddddddd"]


def _place(db, checked):
    cat = db.query(Category).filter_by(slug="pharmacies").one()
    p = Place(slug="old-medicals", name_en="Old Medicals", category=cat, status="published", verified_at=checked)
    db.add(p)
    db.commit()
    return p


def test_three_phones_one_connection_not_enough(client, db, monkeypatch):
    from app.routers import confirm

    monkeypatch.setattr(confirm, "client_ip", lambda request: "10.0.0.1")
    p = _place(db, svc.local_today() - timedelta(days=200))
    url = "/api/places/old-medicals/confirm"
    assert client.post(url, json={"device": DEV[0]}).json() == {"renewed": False, "last_checked": str(p.verified_at), "needed": 2}
    assert client.post(url, json={"device": DEV[0]}).json()["needed"] == 2  # the same phone counts once
    assert client.post(url, json={"device": DEV[1]}).json()["needed"] == 1
    r = client.post(url, json={"device": DEV[2]}).json()
    assert r["renewed"] is False and r["needed"] == 0  # three phones, but one connection
    assert client.get("/api/places/old-medicals").json()["confirmed_by_residents"] is False


def test_ip_rule_and_editor_reset(client, db, monkeypatch):
    from app.routers import confirm

    today = svc.local_today()
    p = _place(db, None)
    ips = iter(["1.1.1.1", "1.1.1.1", "2.2.2.2"])
    monkeypatch.setattr(confirm, "client_ip", lambda request: next(ips))
    for d in DEV[:2]:
        assert client.post("/api/places/old-medicals/confirm", json={"device": d}).json()["renewed"] is False
    assert client.post("/api/places/old-medicals/confirm", json={"device": DEV[2]}).json()["renewed"] is True
    db.refresh(p)
    assert p.verified_at == today and client.get("/api/places/old-medicals").json()["confirmed_by_residents"] is True
    # Freshly checked: further confirmations change nothing
    assert client.post("/api/places/old-medicals/confirm", json={"device": DEV[3]}).json() == {"renewed": False, "last_checked": str(today), "needed": 0}
    # An editor checks it later: no longer shown as confirmed by residents
    p.verified_at = today + timedelta(days=1)
    db.commit()
    assert client.get("/api/places/old-medicals").json()["confirmed_by_residents"] is False
    assert client.post("/api/places/nope/confirm", json={"device": DEV[0]}).status_code == 404
