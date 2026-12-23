"""Home services: workers wait for an editor, residents book a free slot, one open booking per slot,
the worker accepts and marks done, the resident rates it. Phones stay with the right people."""

from datetime import timedelta

from app.routers.home_services import today_ist

WORKER = {"name": "Ravi Kumar", "phone": "9876543210", "skills": "plumber,electrician", "area": "Old town",
          "about": "Taps, pipes, motor fitting.", "charges": "Visit ₹150", "years": "8", "agree": "true", "lang": "en"}


def _worker(client, editor, **extra):
    r = client.post("/api/home-services/workers", data={**WORKER, **extra})
    assert r.status_code == 201, r.text
    key = r.json()["manage_key"]
    wid = client.post("/api/home-services/me", json={"key": key}).json()["id"]
    assert client.post(f"/api/admin/home-services/{wid}/status/published", headers=editor).json() == {"status": "published"}
    return wid, key


def _booking(wid, day=None, slot="14-17", phone="9123456780"):
    return {"worker_id": wid, "skill": "plumber", "day": (day or today_ist() + timedelta(days=1)).isoformat(), "slot": slot,
            "name": "Lakshmi Devi", "phone": phone, "area": "Market road", "address": "House 12, near the temple",
            "problem": "Kitchen tap is leaking."}


def test_worker_waits_for_editor(client, editor):
    assert client.post("/api/home-services/workers", data={**WORKER, "agree": "false"}).status_code == 422
    assert client.post("/api/home-services/workers", data={**WORKER, "skills": "astronaut"}).status_code == 422
    assert client.post("/api/home-services/workers", data={**WORKER, "phone": "123"}).status_code == 422
    r = client.post("/api/home-services/workers", data=WORKER)
    assert r.status_code == 201 and r.json()["reference"].startswith("HW-")
    assert client.post("/api/home-services/workers", data=WORKER).status_code == 409  # one profile per number
    assert client.get("/api/home-services").json()["workers"] == []  # not before an editor approves
    me = client.post("/api/home-services/me", json={"key": r.json()["manage_key"]}).json()
    assert me["status"] == "draft" and me["skills"] == ["plumber", "electrician"]

    assert client.get("/api/admin/home-services").status_code == 401
    client.post(f"/api/admin/home-services/{me['id']}/status/published", headers=editor)
    client.post(f"/api/admin/home-services/{me['id']}/verified/true", headers=editor)
    data = client.get("/api/home-services").json()
    assert [w["name"] for w in data["workers"]] == ["Ravi Kumar"] and data["workers"][0]["verified"]
    assert data["counts"] == {"plumber": 1, "electrician": 1}
    assert client.get("/api/home-services", params={"skill": "painter"}).json()["workers"] == []


def test_booking_flow_and_privacy(client, editor):
    wid, key = _worker(client, editor)
    prof = client.get(f"/api/home-services/workers/{wid}").json()
    assert len(prof["days"]) == 7 and prof["days"][1]["slots"]["14-17"] == "free"

    r = client.post("/api/home-services/bookings", json=_booking(wid))
    assert r.status_code == 201, r.text
    ref, rkey = r.json()["reference"], r.json()["key"]
    # the slot is now taken for everyone else
    assert client.get(f"/api/home-services/workers/{wid}").json()["days"][1]["slots"]["14-17"] == "taken"
    assert client.post("/api/home-services/bookings", json=_booking(wid, phone="9000000001")).status_code == 409
    # bad requests
    assert client.post("/api/home-services/bookings", json={**_booking(wid), "skill": "painter"}).status_code == 422
    assert client.post("/api/home-services/bookings", json=_booking(wid, day=today_ist() + timedelta(days=9))).status_code == 422
    assert client.post("/api/home-services/bookings", json=_booking(wid, phone="9876543210", slot="08-11")).status_code == 422

    # resident sees no worker phone until accepted; wrong key finds nothing
    assert client.post(f"/api/home-services/bookings/{ref}", json={"key": "x" * 20}).status_code == 404
    view = client.post(f"/api/home-services/bookings/{ref}", json={"key": rkey}).json()
    assert view["status"] == "requested" and view["worker"]["phone"] is None

    # worker sees the request with the resident's phone but not the address yet
    mine = client.post("/api/home-services/me", json={"key": key}).json()["bookings"]
    assert mine[0]["phone"] == "9123456780" and mine[0]["address"] is None
    bid = mine[0]["id"]
    assert client.post(f"/api/home-services/me/bookings/{bid}/done", json={"key": key}).status_code == 409  # not accepted yet
    acc = client.post(f"/api/home-services/me/bookings/{bid}/accept", json={"key": key, "note": "Will bring a new washer"}).json()
    assert acc["status"] == "accepted" and acc["address"] == "House 12, near the temple"
    view = client.post(f"/api/home-services/bookings/{ref}", json={"key": rkey}).json()
    assert view["worker"]["phone"] == "9876543210" and view["worker_note"] == "Will bring a new washer"

    # can't mark done before the day; can't review before done
    assert client.post(f"/api/home-services/me/bookings/{bid}/done", json={"key": key}).status_code == 409
    assert client.post(f"/api/home-services/bookings/{ref}/review", json={"key": rkey, "stars": 5}).status_code == 409


def test_done_review_and_rating(client, editor, db):
    from app.models import ServiceBooking

    wid, key = _worker(client, editor)
    r = client.post("/api/home-services/bookings", json=_booking(wid))
    ref, rkey = r.json()["reference"], r.json()["key"]
    bid = client.post("/api/home-services/me", json={"key": key}).json()["bookings"][0]["id"]
    client.post(f"/api/home-services/me/bookings/{bid}/accept", json={"key": key})
    b = db.get(ServiceBooking, bid)
    b.day = today_ist()  # pretend the day came
    db.commit()
    assert client.post(f"/api/home-services/me/bookings/{bid}/done", json={"key": key}).json()["status"] == "done"
    out = client.post(f"/api/home-services/bookings/{ref}/review", json={"key": rkey, "stars": 4, "review": "On time, fixed it."}).json()
    assert out["stars"] == 4
    assert client.post(f"/api/home-services/bookings/{ref}/review", json={"key": rkey, "stars": 1}).status_code == 409  # once
    prof = client.get(f"/api/home-services/workers/{wid}").json()
    assert prof["rating"] == 4.0 and prof["rating_count"] == 1 and prof["jobs_done"] == 1
    assert prof["reviews"][0] == {**prof["reviews"][0], "stars": 4, "review": "On time, fixed it.", "name": "Lakshmi"}
    assert "phone" not in prof["reviews"][0]
    # A review can be reported; an editor takes it off, and the worker's stars stay.
    review = prof["reviews"][0]
    assert review["author"].startswith("p") and client.post("/api/report", json={"kind": "review", "id": review["id"], "reason": "wrong"}).status_code == 201
    assert next(r for r in client.get("/api/admin/reports", headers=editor).json() if r["kind"] == "review")["title"] == "On time, fixed it."
    assert client.post(f"/api/admin/reports/review/{review['id']}/remove", headers=editor).status_code == 200
    after = client.get(f"/api/home-services/workers/{wid}").json()
    assert after["reviews"] == [] and after["rating"] == 4.0


def test_cancel_frees_slot_and_off_days(client, editor):
    wid, key = _worker(client, editor)
    r = client.post("/api/home-services/bookings", json=_booking(wid))
    ref, rkey = r.json()["reference"], r.json()["key"]
    assert client.post(f"/api/home-services/bookings/{ref}/cancel", json={"key": rkey}).json()["status"] == "cancelled"
    assert client.post("/api/home-services/bookings", json=_booking(wid, phone="9000000002")).status_code == 201  # free again

    day = (today_ist() + timedelta(days=2)).isoformat()
    out = client.post("/api/home-services/me/off-days", json={"key": key, "off_days": [day]}).json()
    assert out["off_days"] == [day] and out["days"][2]["slots"]["08-11"] == "off"
    r = client.post("/api/home-services/bookings", json=_booking(wid, day=today_ist() + timedelta(days=2), phone="9000000003"))
    assert r.status_code == 409 and "off" in r.json()["detail"]

    # a lost link: the editor makes a new one and the old one stops working
    new = client.post(f"/api/admin/home-services/{wid}/new-link", headers=editor).json()["manage_key"]
    assert client.post("/api/home-services/me", json={"key": key}).status_code == 404
    assert client.post("/api/home-services/me", json={"key": new}).status_code == 200


def test_one_resident_number_holds_at_most_three_open_bookings(client, editor):
    wid, _ = _worker(client, editor)
    for slot in ("08-11", "11-14", "14-17"):
        assert client.post("/api/home-services/bookings", json=_booking(wid, slot=slot)).status_code == 201
    assert client.post("/api/home-services/bookings", json=_booking(wid, slot="17-20")).status_code == 429


def test_list_shows_next_free_slot(client, editor):
    wid, key = _worker(client, editor)
    tomorrow = today_ist() + timedelta(days=1)
    # all of today off, and every slot tomorrow but the last booked: next free is tomorrow 5-8 pm
    client.post("/api/home-services/me/off-days", json={"key": key, "off_days": [today_ist().isoformat()]})
    for i, slot in enumerate(["08-11", "11-14", "14-17"]):
        assert client.post("/api/home-services/bookings", json=_booking(wid, day=tomorrow, slot=slot, phone=f"912345678{i}")).status_code == 201
    w = client.get("/api/home-services").json()["workers"][0]
    assert w["next_free"] == {"day": tomorrow.isoformat(), "slot": "17-20"}


def test_service_area_counts_and_verification(client, editor, db):
    from app.models import Town

    db.add_all([Town(slug="test-east", name_en="Test East", name_te="ಪೂರ್ವ", kind="area", status="published"),
                Town(slug="test-west", name_en="Test West", kind="area", status="draft")])
    db.commit()
    wid, _ = _worker(client, editor, area="Test West, TEST EAST", skills="plumber")
    _worker(client, editor, area="ಪೂರ್ವ", phone="9876543211", skills="electrician")
    _worker(client, editor, area="Test East Extension", phone="9876543212")
    assert client.post("/api/home-services/workers", data={**WORKER, "phone": "9876543213", "area": "Test East"}).status_code == 201
    assert client.post(f"/api/admin/home-services/{wid}/verified/true", headers=editor).is_success
    data = client.get("/api/home-services?area=test-east&skill=plumber").json()
    assert data["counts"] == {"plumber": 1, "electrician": 1}
    assert [w["id"] for w in data["workers"]] == [wid]
    assert client.get("/api/home-services?area=test-east&verified=true").json()["counts"] == {"plumber": 1}
    for area in ("test-west", "unknown"):
        result = client.get("/api/home-services", params={"area": area}).json()
        assert result["counts"] == {} and result["workers"] == []
    assert len(client.get("/api/home-services").json()["workers"]) == 3


def test_area_filter_accepts_everyday_spellings(client, editor, db):
    from app.models import Town
    from app.routers.home_services import _area_labels, _area_parts

    town = Town(slug="kodigehalli-kr-puram", name_en="Kodigehalli (KR Puram)", name_te="ಕೊಡಿಗೇಹಳ್ಳಿ (ಕೆಆರ್ ಪುರಂ)",
                kind="area", status="published")
    labels = _area_labels(town)
    for area in ("Kodigehalli", "Kodigehalli, KR Puram", "kodigehalli kr puram", "Near Kodigehalli lake",
                 "K.R. Puram - Kodigehalli", "Kodigehalli (KR Puram) 560036", "ಕೊಡಿಗೇಹಳ್ಳಿ",
                 "Hoodi and Kodigehalli"):
        assert labels & _area_parts(area), area
    for area in ("Kodigehalli Extension", "KR Puram", "Whitefield", "", None):
        assert not labels & _area_parts(area), area

    db.add(town)
    db.commit()
    shown, _ = _worker(client, editor, area="Near Kodigehalli lake")
    _worker(client, editor, area="Kodigehalli Extension", phone="9876543211")
    found = [w["id"] for w in client.get("/api/home-services?area=kodigehalli-kr-puram").json()["workers"]]
    assert found == [shown]


def test_book_mechanic(client, editor):
    wid, _ = _worker(client, editor, skills="mechanic")
    assert client.get("/api/home-services?skill=mechanic").json()["workers"][0]["id"] == wid
    payload = {**_booking(wid), "skill": "mechanic", "problem": "Bike repair"}
    assert client.post("/api/home-services/bookings", json=payload).status_code == 201
    assert client.post("/api/home-services/bookings", json=payload).status_code == 409
