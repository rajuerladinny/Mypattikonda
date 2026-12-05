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


# ---------- bus timings and local numbers ----------

def _route(db, checked):
    from app.models import BusRoute

    r = BusRoute(slug="ptk-gooty-confirm", origin="Pattikonda", destination="Gooty", boarding_point="Bus station",
                 operator="APSRTC", status="published", last_checked=checked)
    db.add(r)
    db.commit()
    return r


def _routes(client):
    return {r["slug"]: r for r in client.get("/api/buses/board").json()["routes"]}


def test_bus_timings_confirmed_by_residents(client, db, monkeypatch):
    from app.routers import confirm

    today = svc.local_today()
    r = _route(db, today - timedelta(days=10))
    url = "/api/buses/ptk-gooty-confirm/confirm"
    # Checked 10 days ago: not asked yet, and taps change nothing
    assert _routes(client)["ptk-gooty-confirm"]["ask_confirm"] is False
    assert client.post(url, json={"device": DEV[0]}).json()["needed"] == 0
    r.last_checked = today - timedelta(days=confirm.BUS_AFTER_DAYS)
    db.commit()
    board = _routes(client)["ptk-gooty-confirm"]
    assert board["ask_confirm"] is True and board["confirmed_by_residents"] is False
    ips = iter(["1.1.1.1", "1.1.1.1", "2.2.2.2", "3.3.3.3"])
    monkeypatch.setattr(confirm, "client_ip", lambda request: next(ips))
    assert client.post(url, json={"device": DEV[0]}).json()["needed"] == 2
    assert client.post(url, json={"device": DEV[1]}).json()["needed"] == 1
    assert client.post(url, json={"device": DEV[2]}).json() == {"renewed": True, "last_checked": str(today), "needed": 0}
    board = _routes(client)["ptk-gooty-confirm"]
    assert board["confirmed_by_residents"] is True and board["ask_confirm"] is False and board["last_checked"] == str(today)
    page = client.get("/api/bus-routes/ptk-gooty-confirm").json()
    assert page["confirmed_by_residents"] is True and page["ask_confirm"] is False
    # An editor saves the timetable later: shown as an editor check again
    db.refresh(r)
    r.last_checked = today + timedelta(days=1)
    db.commit()
    assert _routes(client)["ptk-gooty-confirm"]["confirmed_by_residents"] is False
    assert client.post("/api/buses/nope/confirm", json={"device": DEV[0]}).status_code == 404


def test_local_numbers_only(client, db, monkeypatch):
    from app.models import EssentialNumber
    from app.routers import confirm

    local = EssentialNumber(label_en="Town police station", number="08520 252033", scope="local", status="published")
    national = EssentialNumber(label_en="Ambulance test", number="108", scope="national", is_emergency=True, status="published")
    db.add_all([local, national])
    db.commit()
    rows = {n["id"]: n for n in client.get("/api/essential-numbers").json()}
    assert rows[local.id]["ask_confirm"] is True and rows[national.id]["ask_confirm"] is False
    assert client.post(f"/api/essential-numbers/{national.id}/confirm", json={"device": DEV[0]}).status_code == 404
    assert client.post("/api/essential-numbers/abc/confirm", json={"device": DEV[0]}).status_code == 404
    ips = iter(["1.1.1.1", "2.2.2.2", "2.2.2.2"])
    monkeypatch.setattr(confirm, "client_ip", lambda request: next(ips))
    for d in DEV[:2]:
        assert client.post(f"/api/essential-numbers/{local.id}/confirm", json={"device": d}).json()["renewed"] is False
    assert client.post(f"/api/essential-numbers/{local.id}/confirm", json={"device": DEV[2]}).json()["renewed"] is True
    n = {n["id"]: n for n in client.get("/api/essential-numbers").json()}[local.id]
    assert n["confirmed_by_residents"] is True and n["checked_on"] == str(svc.local_today())
