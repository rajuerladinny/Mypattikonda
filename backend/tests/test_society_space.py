"""Members-only space (pilot M8): the association opens it, approves residents, and posts stay private."""
from tests.test_societies import BLR, _approve, _join

SECRET = "Lift 2 is under repair until Friday, use lift 1"


def _setup(client, editor):
    _join(client)
    sid, soc_key = _approve(client, editor)
    return sid, soc_key


def test_space_is_closed_until_the_association_opens_it(client, editor):
    sid, soc_key = _setup(client, editor)
    assert client.get("/api/societies/spaces", headers=BLR).json() == []
    body = {"name": "Asha", "phone": "9845011111"}
    assert client.post(f"/api/societies/{sid}/join-space", json=body, headers=BLR).status_code == 404
    assert client.post("/api/society/space", json={"enabled": True}, headers=soc_key).json() == {"members_enabled": True}
    spaces = client.get("/api/societies/spaces", headers=BLR).json()
    assert [s["id"] for s in spaces] == [sid] and set(spaces[0]) == {"id", "name", "area"}  # no phone or address


def test_join_approve_post_and_privacy(client, editor):
    sid, soc_key = _setup(client, editor)
    client.post("/api/society/space", json={"enabled": True}, headers=soc_key)
    body = {"name": "Asha", "phone": "98450 11111", "note": "Tower B"}
    assert client.post(f"/api/societies/{sid}/join-space", json=body, headers=BLR).status_code == 201
    assert client.post(f"/api/societies/{sid}/join-space", json=body, headers=BLR).status_code == 201  # twice: same answer
    members = client.get("/api/society/members", headers=soc_key).json()["members"]
    assert len(members) == 1 and members[0]["phone"] == "9845011111" and members[0]["status"] == "pending"

    # Not approved yet: no way in.
    assert client.get("/api/society/space", headers={**BLR, "X-Member-Key": "guess"}).status_code == 404
    url = client.post(f"/api/society/members/{members[0]['id']}/approve", headers=soc_key).json()["url"]
    assert "/bengaluru/society/space#" in url
    me = {**BLR, "X-Member-Key": url.split("#", 1)[1]}

    assert client.post("/api/society/space/posts", json={"kind": "announcement", "body": "AGM on Sunday"}, headers=me).status_code == 403
    mine = client.post("/api/society/space/posts", json={"kind": "buy-sell", "body": "Selling a cycle, ₹2000"}, headers=me).json()
    assert mine["mine"] and mine["by"] == "Asha"
    assoc = client.post("/api/society/space/posts", json={"kind": "maintenance", "body": SECRET}, headers=soc_key).json()
    assert assoc["by"] is None
    space = client.get("/api/society/space", headers=me).json()
    assert [p["body"] for p in space["posts"]] == [SECRET, "Selling a cycle, ₹2000"]
    assert [p["can_remove"] for p in space["posts"]] == [False, True]
    assert client.delete(f"/api/society/space/posts/{assoc['id']}", headers=me).status_code == 404  # not theirs

    # Never public: not in notices, search, the feed or directory answers.
    for path in ("/api/notices", "/api/search-index", "/api/live", "/api/ask-directory?q=lift repair"):
        r = client.get(path, headers=BLR)
        assert r.status_code == 200, path
        assert SECRET not in r.text and "9845011111" not in r.text, path
    assert client.get("/api/society/space", headers=BLR).status_code == 404

    # Removed members and a closed space lock the link.
    client.post("/api/society/space", json={"enabled": False}, headers=soc_key)
    assert client.get("/api/society/space", headers=me).status_code == 403
    client.post("/api/society/space", json={"enabled": True}, headers=soc_key)
    assert client.delete(f"/api/society/members/{members[0]['id']}", headers=soc_key).status_code == 204
    assert client.get("/api/society/space", headers=me).status_code == 404


def test_suspended_association_closes_the_space(client, editor):
    sid, soc_key = _setup(client, editor)
    client.post("/api/society/space", json={"enabled": True}, headers=soc_key)
    client.post(f"/api/societies/{sid}/join-space", json={"name": "Ravi", "phone": "9845022222"}, headers=BLR)
    mid = client.get("/api/society/members", headers=soc_key).json()["members"][0]["id"]
    me = {**BLR, "X-Member-Key": client.post(f"/api/society/members/{mid}/approve", headers=soc_key).json()["url"].split("#", 1)[1]}
    assert client.get("/api/society/space", headers=me).status_code == 200
    assert client.post(f"/api/admin/societies/{sid}/suspend", headers={**editor, **BLR}).is_success
    assert client.get("/api/society/space", headers=me).status_code == 403
    assert client.get("/api/societies/spaces", headers=BLR).json() == []
