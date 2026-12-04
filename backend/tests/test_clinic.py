"""Clinic token display: the clinic updates today's token from a private link; patients see it."""

from datetime import timedelta

from app import services as svc
from app.db import SessionLocal
from app.models import Doctor


def _doctor(client, editor, name="Dr. Token Test"):
    d = client.post("/api/admin/doctors", headers=editor, json={"name": name, "clinic_text": "Test clinic"}).json()
    client.post(f"/api/admin/doctors/{d['id']}/status/published", headers=editor)
    return d["id"]


def _link(client, editor, did):
    link = client.post(f"/api/admin/doctors/{did}/token-link", headers=editor).json()["link"]
    assert "/clinic-token#" in link
    return {"X-Clinic-Key": link.split("#", 1)[1]}


def _public(client, did):
    return next(d for d in client.get("/api/doctors").json() if d["id"] == did)["token"]


def test_clinic_updates_token_and_patients_see_it(client, editor):
    did = _doctor(client, editor)
    key = _link(client, editor, did)
    assert _public(client, did) is None
    me = client.get("/api/clinic-token", headers=key).json()
    assert me["doctor"] == "Dr. Token Test" and me["token"] is None and me["clinic"] == "Test clinic"
    for _ in range(3):
        client.post("/api/clinic-token", headers=key, json={"action": "next"})
    assert client.post("/api/clinic-token", headers=key, json={"action": "back"}).json()["token"]["now"] == 2
    assert client.post("/api/clinic-token", headers=key, json={"action": "set", "value": 14}).json()["token"]["now"] == 14
    t = _public(client, did)
    assert (t["now"], t["state"]) == (14, "running") and t["at"]
    client.post("/api/clinic-token", headers=key, json={"action": "pause"})
    assert _public(client, did)["state"] == "paused"
    client.post("/api/clinic-token", headers=key, json={"action": "close"})
    assert _public(client, did)["state"] == "closed"
    assert client.post("/api/clinic-token", headers=key, json={"action": "set"}).status_code == 422
    assert client.post("/api/clinic-token", headers=key, json={"action": "set", "value": 5000}).status_code == 422
    admin = next(d for d in client.get("/api/admin/doctors", headers=editor).json() if d["id"] == did)
    assert admin["has_token_link"] is True


def test_yesterdays_token_is_not_shown_and_a_new_day_starts_at_zero(client, editor):
    did = _doctor(client, editor, "Dr. Yesterday")
    key = _link(client, editor, did)
    client.post("/api/clinic-token", headers=key, json={"action": "set", "value": 30})
    with SessionLocal() as db:
        d = db.get(Doctor, did)
        d.token_day = svc.local_today() - timedelta(days=1)
        db.commit()
    assert _public(client, did) is None
    assert client.post("/api/clinic-token", headers=key, json={"action": "next"}).json()["token"]["now"] == 1


def test_bad_old_or_removed_links_do_nothing(client, editor):
    did = _doctor(client, editor, "Dr. Old Link")
    old = _link(client, editor, did)
    new = _link(client, editor, did)  # a new link replaces the old one
    assert client.get("/api/clinic-token", headers=old).status_code == 404
    assert client.post("/api/clinic-token", headers=old, json={"action": "next"}).status_code == 404
    assert client.get("/api/clinic-token").status_code == 404
    assert client.post("/api/clinic-token", headers=new, json={"action": "next"}).status_code == 200
    assert client.delete(f"/api/admin/doctors/{did}/token-link", headers=editor).status_code == 204
    assert client.get("/api/clinic-token", headers=new).status_code == 404
    assert _public(client, did) is None
    assert client.post(f"/api/admin/doctors/{did}/token-link").status_code in (401, 403)


def test_link_works_from_any_town_but_editors_only_reach_their_own(client, editor):
    did = _doctor(client, editor, "Dr. Town")
    key = _link(client, editor, did)
    assert client.get("/api/clinic-token", headers={**key, "X-Location": "adoni"}).json()["town_slug"] == "pattikonda"
    assert client.post(f"/api/admin/doctors/{did}/token-link", headers={**editor, "X-Location": "adoni"}).status_code in (403, 404)
