from datetime import timedelta

from app import services, retention, locations
from app.models import Society
from app.security import key_hash
from tests.test_society_space import BLR, _setup

PATH = "/api/society/space/pool"


def test_pool_membership_privacy_and_expiry(client, db, editor, monkeypatch):
    sid, admin = _setup(client, editor)
    assert client.get(PATH, headers=BLR).status_code == 404
    assert client.get(PATH, headers=admin).status_code == 403
    client.post("/api/society/space", json={"enabled": True}, headers=admin)
    keys = []
    for name, phone in [("Asha", "9845011111"), ("Rani", "9845012222")]:
        assert client.post(f"/api/societies/{sid}/join-space", json={"name": name, "phone": phone}, headers=BLR).status_code == 201
        members = client.get("/api/society/members", headers=admin).json()["members"]
        mid = next(m["id"] for m in members if m["status"] == "pending")
        url = client.post(f"/api/society/members/{mid}/approve", headers=admin).json()["url"]
        keys.append({**BLR, "X-Member-Key": url.split("#")[1]})
    a, b = keys
    first = client.get(PATH, headers=a)
    assert "no-store" in first.headers["cache-control"]
    pick = {"week": first.json()["week"], "product": "tomato"}

    def choose(key, kg):
        return client.post(PATH + "/interest", json={**pick, "kg": kg}, headers=key)

    terms = {"minimum_kg": 10, "paise_per_kg": 3450}
    assert choose(admin, 1).status_code == 403
    assert choose(a, 26).status_code == 422
    assert choose(a, -1).status_code == 422
    for kg in [4, 6, 6]:
        assert choose(a, kg).status_code == 200
    assert choose(b, 5).status_code == 200
    assert client.post(PATH + "/quote", headers=a, json={**pick, "terms": terms}).status_code == 403
    assert client.post(PATH + "/quote", headers=admin, json={**pick, "terms": terms}).status_code == 200
    result = client.get(PATH, headers=a)
    assert "984501" not in result.text and "Rani" not in result.text
    assert result.json()["mine"] == {"tomato": 6}
    assert result.json()["totals"]["tomato"] == {"kg": 11, "members": 2}
    assert result.json()["quotes"]["tomato"] == terms
    assert client.get(PATH, headers=admin).json()["mine"] == {}
    with locations.using("bengaluru"):
        db.add(Society(name="Other association", status="approved", contact_name="Other",
                       phone_sealed="unused", members_enabled=True, key_hash=key_hash("other-test-society")))
        db.commit()
    other = client.get(PATH, headers={**BLR, "X-Society-Key": "other-test-society"})
    assert other.status_code == 200
    assert other.json()["totals"] == other.json()["quotes"] == {}
    assert client.get(PATH, headers={**a, "X-Location": "pattikonda"}).status_code == 404
    assert client.delete(f"/api/society/members/{mid}", headers=admin).status_code == 204
    assert client.get(PATH, headers=b).status_code == 404
    assert client.get(PATH, headers=a).json()["totals"]["tomato"]["kg"] == 6
    assert choose(a, 0).status_code == 200
    assert client.get(PATH, headers=a).json()["totals"] == {}
    assert client.post(PATH + "/quote", headers=admin, json={**pick, "terms": None}).status_code == 200
    assert client.get(PATH, headers=a).json()["quotes"] == {}
    assert choose(a, 3).status_code == 200
    future = services.local_today() + timedelta(days=7)
    monkeypatch.setattr(services, "local_today", lambda: future)
    assert choose(a, 3).status_code == 409
    assert client.get(PATH, headers=a).json()["totals"] == {}
    assert retention.run(db, future)["pool-interest"] >= 1
