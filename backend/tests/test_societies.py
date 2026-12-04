"""Residents' associations: ask to join, editor approves, then post notices for their own area."""

from datetime import timedelta

from app import services as svc

BLR = {"X-Location": "bengaluru"}


def _join(client, **over):
    body = {"name": "Green Meadows Apartment Owners' Association", "area_slug": "whitefield", "homes": 240,
            "contact_name": "Secretary", "phone": "9876543210", "address": "Green Meadows, ITPL Road", **over}
    r = client.post("/api/societies/join", headers=BLR, json=body)
    assert r.status_code == 201, r.text
    return r.json()["reference"]


def _approve(client, editor):
    soc = client.get("/api/admin/societies", headers={**editor, **BLR}).json()[0]
    assert soc["status"] == "pending" and soc["phone"] == "9876543210" and soc["area"]["slug"] == "whitefield"
    link = client.post(f"/api/admin/societies/{soc['id']}/approve", headers={**editor, **BLR}).json()["link"]
    assert "/bengaluru/society#" in link
    return soc["id"], {**BLR, "X-Society-Key": link.split("#", 1)[1]}


def _post(client, key, **over):
    now = svc.local_now()
    body = {"kind": "water", "title": "No water supply on Saturday 10am-4pm (tank cleaning)",
            "starts_at": (now + timedelta(hours=1)).isoformat(), "ends_at": (now + timedelta(hours=8)).isoformat(), **over}
    return client.post("/api/society/notices", headers=key, json=body)


def test_join_approve_post_and_show_on_notices(client, editor):
    ref = _join(client)
    assert ref.startswith("PTK-")
    assert any("Residents' association" in s["message"] for s in client.get("/api/admin/submissions", headers={**editor, **BLR}).json())
    assert client.get("/api/society", headers={**BLR, "X-Society-Key": "wrong"}).status_code == 404
    sid, key = _approve(client, editor)
    me = client.get("/api/society", headers=key).json()
    assert me["name"].startswith("Green Meadows") and me["notices"] == [] and me["area"]["slug"] == "whitefield"
    r = _post(client, key)
    assert r.status_code == 201 and r.json()["live"] is True
    pub = client.get("/api/notices", headers=BLR).json()
    n = pub["upcoming"][0]
    assert n["society"].startswith("Green Meadows") and n["town"]["slug"] == "whitefield"
    assert "approved residents' association" in n["source"]
    # Only in Bengaluru; the phone never appears publicly.
    assert client.get("/api/notices").json()["upcoming"] == [] or all(x.get("society") is None for x in client.get("/api/notices").json()["upcoming"])
    assert "9876543210" not in str(pub)
    # The association removes its own notice.
    assert client.delete(f"/api/society/notices/{r.json()['id']}", headers=key).status_code == 204
    assert client.get("/api/notices", headers=BLR).json()["upcoming"] == []


def test_limits_and_checks(client, editor):
    _join(client)
    _, key = _approve(client, editor)
    now = svc.local_now()
    assert _post(client, key, ends_at=(now - timedelta(hours=1)).isoformat(), starts_at=(now - timedelta(hours=3)).isoformat()).status_code == 422
    assert _post(client, key, ends_at=(now + timedelta(days=20)).isoformat()).status_code == 422
    assert _post(client, key, starts_at=(now + timedelta(days=40)).isoformat(), ends_at=(now + timedelta(days=41)).isoformat()).status_code == 422
    assert _post(client, key, kind="exam").status_code == 422
    for i in range(5):
        assert _post(client, key, title=f"Lift maintenance, block {i + 1}").status_code == 201
    assert _post(client, key, title="One too many notices").status_code == 429


def test_suspend_takes_notices_down_and_blocks_the_link(client, editor):
    _join(client)
    sid, key = _approve(client, editor)
    _post(client, key)
    client.post(f"/api/admin/societies/{sid}/suspend", headers={**editor, **BLR}, json={"note": "Complaint from residents"})
    assert client.get("/api/notices", headers=BLR).json()["upcoming"] == []
    assert client.get("/api/society", headers=key).status_code == 403
    assert _post(client, key).status_code == 403
    # Approving again gives a new link; the old one stops working.
    new = client.post(f"/api/admin/societies/{sid}/approve", headers={**editor, **BLR}).json()["link"].split("#", 1)[1]
    assert client.get("/api/society", headers=key).status_code == 404
    assert client.get("/api/society", headers={**BLR, "X-Society-Key": new}).status_code == 200
    assert client.delete(f"/api/admin/societies/{sid}", headers={**editor, **BLR}).status_code == 204


def test_join_checks_and_honeypot(client, editor):
    assert client.post("/api/societies/join", headers=BLR, json={"name": "X Assoc", "contact_name": "A", "phone": "123"}).status_code == 422
    assert client.post("/api/societies/join", headers=BLR, json={"name": "Some Assoc", "contact_name": "Asha", "phone": "9876543210",
                                                                 "area_slug": "nowhere"}).status_code == 422
    r = client.post("/api/societies/join", headers=BLR, json={"name": "Bot Assoc", "contact_name": "Bot", "phone": "9876543210", "website": "x"})
    assert r.status_code == 201 and client.get("/api/admin/societies", headers={**editor, **BLR}).json() == []
    assert client.get("/api/admin/societies", headers=BLR).status_code in (401, 403)
