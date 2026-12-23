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


def test_private_marketplace(client, editor):
    import base64
    from io import BytesIO
    from PIL import Image

    sid, admin = _setup(client, editor)
    root = "/api/society/space"
    client.post(root, json={"enabled": True}, headers=admin)

    def member(name, phone):
        client.post(f"/api/societies/{sid}/join-space", json={"name": name, "phone": phone}, headers=BLR)
        members = client.get("/api/society/members", headers=admin).json()["members"]
        mid = next(m["id"] for m in members if m["name"] == name)
        link = client.post(f"/api/society/members/{mid}/approve", headers=admin).json()["url"]
        return mid, {**BLR, "X-Member-Key": link.split("#")[1]}

    _, owner = member("Asha", "9845011111")
    mid, other = member("Ravi", "9845011112")
    image = BytesIO()
    Image.new("RGB", (900, 400)).save(image, "JPEG", exif=b"Exif\x00\x00private-location")
    offer = {"title": "Study table", "trade": "sell", "price": 1200}
    data = {"kind": "buy-sell", "body": "Good condition", "market": offer,
            "photo": base64.b64encode(image.getvalue()).decode()}
    for bad in [{"photo": "!!!"}, {"kind": "discussion"}, {"market": {**offer, "price": -1}},
                {"market": {**offer, "trade": "rent"}}, {"market": {**offer, "title": "   "}}]:
        assert client.post(root + "/posts", json={**data, **bad}, headers=owner).status_code == 422
    posted = client.post(root + "/posts", json=data, headers=owner)
    assert posted.status_code == 201, posted.text
    url = root + "/posts/" + str(posted.json()["id"])
    photo, status = url + "/photo", url + "/availability"
    assert client.get(photo, headers=BLR).status_code in (403, 404)
    r = client.get(photo, headers=other)
    assert r.status_code == 200 and "no-store" in r.headers["cache-control"]
    assert b"private-location" not in r.content and Image.open(BytesIO(r.content)).width == 800
    client.post(root + "/posts", json={"body": "Meeting tomorrow"}, headers=admin)
    board = client.get(root + "?market=true", headers=other)
    assert len(board.json()["posts"]) == 1 and data["photo"] not in board.text
    assert client.patch(status, headers=other, json={"status": "reserved"}).status_code == 404
    assert client.patch(status, headers=owner, json={"status": "reserved"}).json()["market"]["status"] == "reserved"
    assert client.patch(status, headers=admin, json={"status": "closed"}).json()["market"]["status"] == "closed"
    client.delete(f"/api/society/members/{mid}", headers=admin)
    assert client.get(photo, headers=other).status_code == 404
    _join(client, name="Second Association", address="Other street, Bengaluru")
    _, second = _approve(client, editor)
    client.post(root, json={"enabled": True}, headers=second)
    assert client.get(photo, headers=second).status_code == 404
    assert client.patch(status, headers=second, json={"status": "available"}).status_code == 404
    assert client.delete(url, headers=owner).status_code == 204
    assert client.get(photo, headers=admin).status_code == 404


def test_market_enquiries_are_for_the_two_parties_only(client, editor):
    sid, admin = _setup(client, editor)
    root = "/api/society/space"
    client.post(root, json={"enabled": True}, headers=admin)

    def member(name, phone):
        client.post(f"/api/societies/{sid}/join-space", json={"name": name, "phone": phone}, headers=BLR)
        members = client.get("/api/society/members", headers=admin).json()["members"]
        mid = next(m["id"] for m in members if m["name"] == name)
        link = client.post(f"/api/society/members/{mid}/approve", headers=admin).json()["url"]
        return mid, {**BLR, "X-Member-Key": link.split("#")[1]}

    _, owner = member("Owner", "9845011111")
    mid, buyer = member("Buyer", "9845011112")
    _, other = member("Other", "9845011113")

    def inbox(key):
        result = client.get(root + "?market=true", headers=key)
        assert result.status_code == 200 and "no-store" in result.headers["cache-control"]
        assert "984501111" not in result.text
        return result.json()["enquiries"]

    data = {"kind": "buy-sell", "body": "Good condition", "market": {"title": "Cycle", "trade": "sell"}}
    pid = client.post(root + "/posts", json=data, headers=owner).json()["id"]
    item = f"{root}/posts/{pid}"
    ask = item + "/enquiries"
    question = {"question": "viewing"}
    assert client.post(ask, headers=owner, json=question).status_code == 403
    assert client.post(ask, headers=BLR, json=question).status_code == 404
    assert client.post(ask, headers=buyer, json={**question, "phone": "9845011112"}).status_code == 422
    assert client.post(ask, headers=buyer, json=question).status_code == 204
    assert client.post(ask, headers=buyer, json=question).status_code == 409
    assert inbox(other) == inbox(admin) == []
    assert "enquiries" not in client.get(root, headers=buyer).json()
    row = inbox(owner)[0]
    assert not row["sent"] and row["question"] == "viewing" and inbox(buyer)[0]["sent"]
    endpoint = f"{root}/enquiries/{row['id']}"
    _join(client, name="Second Association", address="Other street, Bengaluru")
    _, outsider = _approve(client, editor)
    client.post(root, json={"enabled": True}, headers=outsider)
    assert inbox(outsider) == []
    for key in (other, admin, buyer, outsider):
        assert client.patch(endpoint, headers=key, json={"reply": "yes"}).status_code == 404
    assert client.delete(endpoint, headers=owner).status_code == 404
    assert client.patch(endpoint, headers=owner, json={"reply": "yes"}).status_code == 204
    assert inbox(buyer)[0]["reply"] == "yes"
    assert client.patch(endpoint, headers=owner, json={"reply": "no"}).status_code == 409
    assert client.post(ask, headers=buyer, json=question).status_code == 204
    second = f"{root}/enquiries/{inbox(buyer)[0]['id']}"
    assert client.delete(second, headers=buyer).status_code == 204
    assert len(inbox(owner)) == 1
    assert client.post(ask, headers=other, json=question).status_code == 204
    third = f"{root}/enquiries/{inbox(other)[0]['id']}"
    client.patch(item + "/availability", headers=owner, json={"status": "closed"})
    assert client.post(ask, headers=buyer, json=question).status_code == 409
    assert client.patch(third, headers=owner, json={"reply": "yes"}).status_code == 409
    aid = client.post(root + "/posts", json=data, headers=admin).json()["id"]
    assert client.post(f"{root}/posts/{aid}/enquiries", headers=buyer, json=question).status_code == 204
    assoc = f"{root}/enquiries/{inbox(admin)[0]['id']}"
    assert client.patch(assoc, headers=admin, json={"reply": "no"}).status_code == 204
    client.delete(f"/api/society/members/{mid}", headers=admin)
    assert client.get(root + "?market=true", headers=buyer).status_code == 404
    assert inbox(admin) == []
    client.delete(item, headers=owner)
    assert inbox(other) == []


def test_pickup_consent_expiry_and_privacy(client, editor, db):
    from datetime import datetime, timedelta
    from sqlalchemy import text
    from app.routers.society_space import IST

    sid, admin = _setup(client, editor)
    root = "/api/society/space"
    client.post(root, headers=admin, json={"enabled": True})

    def join(name, phone):
        client.post(f"/api/societies/{sid}/join-space", json={"name": name, "phone": phone}, headers=BLR)
        members = client.get("/api/society/members", headers=admin).json()["members"]
        mid = next(m["id"] for m in members if m["name"] == name)
        url = client.post(f"/api/society/members/{mid}/approve", headers=admin).json()["url"]
        return mid, {**BLR, "X-Member-Key": url.split("#")[1]}

    _, author = join("Seller", "9845011111")
    mid, buyer = join("Buyer", "9845011112")
    _, other = join("Other", "9845011113")
    data = {"kind": "buy-sell", "body": "Good condition", "market": {"title": "Cycle", "trade": "sell"}}
    pid = client.post(root + "/posts", json=data, headers=author).json()["id"]
    item = f"{root}/posts/{pid}"

    def inbox(key):
        return client.get(root + "?market=true", headers=key).json()["enquiries"]

    def ask(key):
        assert client.post(item + "/enquiries", headers=key, json={"question": "viewing"}).status_code == 204
        return f"{root}/enquiries/{inbox(key)[0]['id']}"

    first, second = ask(buyer), ask(other)
    url = first + "/pickup"
    today = datetime.now(IST).date()
    offer = {"action": "propose", "day": str(today + timedelta(days=1)), "hour": 18, "area": "gate"}

    def send(key, body, endpoint=url):
        return client.post(endpoint, headers=key, json=body).status_code

    assert send(author, offer) == 409
    for endpoint in (first, second):
        assert client.patch(endpoint, headers=author, json={"reply": "yes"}).status_code == 204
    for key in (buyer, other, admin):
        assert send(key, offer) == 404
    for bad in [{"day": str(today)}, {"day": str(today + timedelta(days=8))}, {"hour": 22}, {"area": "flat 2"}]:
        assert send(author, {**offer, **bad}) == 422
    assert send(author, offer) == 204
    assert send(author, offer, second + "/pickup") == 409
    assert inbox(admin) == [] and inbox(other)[0]["pickup"] is None
    plan = inbox(buyer)[0]["pickup"]
    assert plan["area"] == "gate" and not plan["confirmed"]
    confirm = {"action": "confirm", "version": plan["version"]}
    assert send(author, confirm) == 409
    assert send(other, confirm) == 404
    assert send(buyer, {**confirm, "action": "decline"}) == 204
    assert send(author, offer) == 204
    assert send(buyer, confirm) == 409
    confirm["version"] = inbox(buyer)[0]["pickup"]["version"]
    assert send(buyer, confirm) == 204
    plan = inbox(author)[0]["pickup"]
    assert plan["confirmed"]
    assert send(author, {"action": "cancel", "version": plan["version"]}) == 204
    assert send(author, offer) == 204
    db.execute(text("UPDATE market_pickups SET start = now() - interval '2 hours'"))
    db.commit()
    assert inbox(buyer)[0]["pickup"] is None
    assert send(author, offer) == 204
    client.patch(item + "/availability", headers=author, json={"status": "closed"})
    assert inbox(buyer)[0]["pickup"] is None and send(author, offer) == 409
    client.patch(item + "/availability", headers=author, json={"status": "available"})
    assert send(author, offer) == 204
    client.delete(f"/api/society/members/{mid}", headers=admin)
    assert send(buyer, confirm) == 404
    assert send(author, offer, second + "/pickup") == 204
    other_url = second + "/pickup"
    confirm["version"] = inbox(other)[0]["pickup"]["version"]
    assert send(other, confirm, other_url) == 204
    done = {"action": "handover", "version": inbox(other)[0]["pickup"]["version"]}
    assert send(other, done, other_url) == 409
    db.execute(text("UPDATE market_pickups SET start = now() - interval '10 minutes'"))
    db.commit()
    assert send(admin, done, other_url) == 404
    assert send(buyer, done, other_url) == 404
    assert send(other, done, other_url) == 204
    assert send(other, done, other_url) == 204
    assert not inbox(author)[0]["completed_at"] and inbox(author)[0]["pickup"]["asker_done"]
    assert send(author, done, other_url) == 204
    for participant in (author, other):
        finished = inbox(participant)[0]
        assert finished["completed_at"] and finished["pickup"] is None
    assert inbox(admin) == []
    assert send(author, offer, other_url) == 409


def test_a_member_reports_a_post_and_outsiders_cannot(client, editor):
    sid, soc_key = _setup(client, editor)
    client.post("/api/society/space", json={"enabled": True}, headers=soc_key)
    keys = []
    for name, phone in (("Asha", "9845011111"), ("Ravi", "9845022222")):
        client.post(f"/api/societies/{sid}/join-space", json={"name": name, "phone": phone}, headers=BLR)
        mid = next(m["id"] for m in client.get("/api/society/members", headers=soc_key).json()["members"] if m["name"] == name)
        keys.append({**BLR, "X-Member-Key": client.post(f"/api/society/members/{mid}/approve", headers=soc_key).json()["url"].split("#", 1)[1]})
    asha, ravi = keys
    pid = client.post("/api/society/space/posts", json={"kind": "discussion", "body": "Something unkind"}, headers=asha).json()["id"]
    client.post("/api/society/space/posts", json={"kind": "discussion", "body": "Another"}, headers=asha)
    tags = [p["author"] for p in client.get("/api/society/space", headers=ravi).json()["posts"]]
    assert len(set(tags)) == 1 and tags[0].startswith("p")  # both by the same person
    url = f"/api/society/space/posts/{pid}/report"
    assert client.post(url, json={"reason": "offensive"}, headers=BLR).status_code == 404  # not a member
    assert client.post("/api/report", json={"kind": "member", "id": pid, "reason": "offensive"}, headers=BLR).status_code == 422
    for _ in range(4):  # one member counts once, however often
        assert client.post(url, json={"reason": "offensive"}, headers=ravi).json()["hidden"] is False
    row = next(r for r in client.get("/api/admin/reports", headers={**editor, **BLR}).json() if r["kind"] == "member")
    assert row["reports"] == 1 and row["title"] == "Something unkind" and row["status"] == "published"
    assert client.post(f"/api/admin/reports/member/{pid}/remove", headers={**editor, **BLR}).status_code == 200
    assert [p["body"] for p in client.get("/api/society/space", headers=ravi).json()["posts"]] == ["Another"]
