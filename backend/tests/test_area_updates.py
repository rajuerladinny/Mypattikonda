"""The area updates feed (source, expiry, area, repeats) and one phone alert per notice, stopped by unsubscribing."""

import json
from datetime import timedelta

import pytest

from app import push
from app import services as svc
from app.models import Classified, Doctor, Notice, PushSubscription, Town

BLR = {"X-Location": "bengaluru"}
FCM = "https://fcm.googleapis.com/fcm/send/abc"
MOZ = "https://updates.push.services.mozilla.com/wpush/v2/xyz"
KEYS = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}


@pytest.fixture
def sent(monkeypatch):
    calls = []
    monkeypatch.setattr(push, "webpush", lambda sub, data=None, **kw: calls.append((sub["endpoint"], json.loads(data), kw)))
    return calls


def _notice(client, editor, publish=True, head=BLR, **over):
    now = svc.local_now()
    body = {"kind": "power", "title_en": "Power cut", "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(hours=3)).isoformat(), **over}
    n = client.post("/api/admin/notices", headers={**editor, **head}, json=body)
    assert n.status_code == 201, n.text
    if publish:
        _set(client, editor, n.json()["id"], "published", head)
    return n.json()["id"]


def _set(client, editor, nid, value, head=BLR):
    r = client.post(f"/api/admin/notices/{nid}/status/{value}", headers={**editor, **head})
    assert r.status_code == 200, r.text
    return r.json()


def _feed(client, area=None, head=BLR):
    r = client.get("/api/area-updates", headers=head, params={"area": area} if area else None)
    assert r.status_code == 200, r.text
    return r.json()


def _join(client, endpoint, area=None):
    client.post("/api/push/subscribe", headers=BLR, json={"endpoint": endpoint, "keys": KEYS, "topics": ["notices"], "area": area})


def _ids(feed):
    return [i["id"] for i in feed["items"]]


def test_every_source_in_one_feed_with_source_and_expiry(client, editor, db):
    now = svc.local_now()
    n = _notice(client, editor, head={}, title_en="Transformer repair", source="APSPDCL SMS")
    r = _notice(client, editor, head={}, kind="road", title_en="Bridge road closed", ends_at=None)
    d = client.post("/api/admin/doctors", headers=editor, json={"name": "Dr. Sample", "clinic_text": "Sample clinic"}).json()["id"]
    client.post(f"/api/admin/doctors/{d}/status/published", headers=editor)
    db.query(Doctor).filter_by(id=d).update({"token_day": now.date(), "token_now": 7, "token_state": "running", "token_at": now})
    e = client.post("/api/admin/events", headers=editor, json={
        "title_en": "Sample fair", "venue": "Market yard", "starts_at": (now + timedelta(days=2)).isoformat()}).json()["id"]
    client.post(f"/api/admin/events/{e}/status/published", headers=editor)
    post = dict(description="Brown bag", contact_name="Private Name", contact_phone="9876500000", manage_hash="x", status="published",
                published_at=now, expires_on=now.date())
    db.add_all([Classified(kind="found", title="Bag found", reference="A1", **post),
                Classified(kind="sell", title="Old cycle", reference="A2", **post)])
    db.commit()
    f = _feed(client, head={})
    by = {i["id"]: i for i in f["items"]}
    assert f["counts"] == {"outage": 1, "road": 1, "notice": 0, "clinic": 1, "event": 1, "post": 1}
    assert by[f"n{n}"]["source"] == "APSPDCL SMS" and by[f"n{n}"]["expiry_given"] is True
    # No end time given: a stated default, not a claim by the poster.
    assert by[f"n{r}"]["expiry_given"] is False and by[f"n{r}"]["source"] is None
    assert by[f"c{d}"]["token"]["now"] == 7 and by[f"c{d}"]["source_kind"] == "clinic"
    assert by[f"e{e}"]["upcoming"] is True and _ids(f)[-1] == f"e{e}"
    assert set(_ids(f)[:2]) == {f"n{n}", f"n{r}"}  # what is off or closed right now comes first
    assert all(i["expires_at"] and i["source_kind"] for i in f["items"])
    assert "9876500000" not in str(f) and "Private Name" not in str(f) and "Old cycle" not in str(f)


def test_expired_drafts_and_closed_clinics_disappear(client, editor, db):
    now = svc.local_now()
    gone = _notice(client, editor, starts_at=(now - timedelta(hours=5)).isoformat(), ends_at=(now - timedelta(minutes=1)).isoformat())
    old = _notice(client, editor, title_en="No end given", starts_at=(now - timedelta(days=3)).isoformat(), ends_at=None)
    draft = _notice(client, editor, publish=False, title_en="Not checked yet")
    far = _notice(client, editor, title_en="Next month", starts_at=(now + timedelta(days=20)).isoformat(), ends_at=None)
    live = _notice(client, editor, title_en="Live")
    assert _ids(_feed(client)) == [f"n{live}"], (gone, old, draft, far)
    d = client.post("/api/admin/doctors", headers={**editor, **BLR}, json={"name": "Dr. Sample"}).json()["id"]
    client.post(f"/api/admin/doctors/{d}/status/published", headers={**editor, **BLR})
    for day, state, shown in ((now.date(), "paused", True), (now.date(), "closed", False), (now.date() - timedelta(days=1), "running", False)):
        db.query(Doctor).execution_options(all_locations=True).filter_by(id=d).update({"token_day": day, "token_now": 3, "token_state": state})
        db.commit()
        assert (f"c{d}" in _ids(_feed(client))) is shown


def test_area_keeps_its_own_and_city_wide_only(client, editor):
    wf = _notice(client, editor, title_en="Whitefield cut", town_slug="whitefield")
    jn = _notice(client, editor, title_en="Jayanagar cut", area="JAYANAGAR")  # only the free text was filled in
    both = _notice(client, editor, title_en="Two areas", area="Whitefield and Jayanagar")
    city = _notice(client, editor, title_en="Whole city")
    assert set(_ids(_feed(client, "whitefield"))) == {f"n{wf}", f"n{both}", f"n{city}"}
    assert set(_ids(_feed(client, "jayanagar"))) == {f"n{jn}", f"n{both}", f"n{city}"}
    assert len(_ids(_feed(client))) == 4
    assert _ids(_feed(client, head={})) == []  # another town sees none of it
    assert client.get("/api/area-updates?area=no-such-area", headers=BLR).status_code == 404


def test_repeats_shown_once_and_different_roads_kept(client, editor):
    for _ in range(2):
        client.post("/api/notices/report", headers=BLR, json={"kind": "power", "area": "Sample Street", "details": "No power since morning"})
    for n in client.get("/api/admin/notices", headers={**editor, **BLR}).json():
        _set(client, editor, n["id"], "published")
    one = _feed(client)["items"]
    assert len(one) == 1 and one[0]["source_kind"] == "resident" and one[0]["source"] is None
    official = _notice(client, editor, title_en="power cut - sample street", area="Sample Street", source="BESCOM")
    assert _ids(_feed(client)) == [f"n{official}"]
    a = _notice(client, editor, kind="road", title_en="1st Main closed")
    b = _notice(client, editor, kind="road", title_en="2nd Main closed")
    assert {f"n{a}", f"n{b}"} <= set(_ids(_feed(client)))


def test_one_alert_per_notice(client, editor, sent, db):
    _join(client, FCM)
    nid = _notice(client, editor, title_en="Cut in block A", area="Block A")
    assert len(sent) == 1 and 60 <= sent[0][2]["ttl"] <= 3 * 3600  # not delivered after the cut is over
    _set(client, editor, nid, "draft")
    assert _set(client, editor, nid, "published")["alerted_at"]
    assert len(sent) == 1  # unpublished and published again
    again = _notice(client, editor, title_en="Cut in Block A!", area="block a")
    assert len(sent) == 1  # the same cut posted twice
    assert db.get(Notice, again, execution_options={"all_locations": True}).alerted_at is None
    _notice(client, editor, title_en="Cut in block B", area="Block B")
    assert len(sent) == 2
    now = svc.local_now()
    _notice(client, editor, title_en="Already over", starts_at=(now - timedelta(hours=4)).isoformat(),
            ends_at=(now - timedelta(hours=1)).isoformat())
    assert len(sent) == 2


def test_alerts_follow_the_area_and_stop_after_unsubscribing(client, editor, sent, db):
    _join(client, FCM, "whitefield")
    _join(client, MOZ, "jayanagar")
    _notice(client, editor, title_en="First", area="Whitefield")  # area typed, not chosen from the list
    assert [e for e, _, _ in sent] == [FCM]
    _join(client, FCM, "jayanagar")  # moved
    _notice(client, editor, title_en="Second", town_slug="whitefield")
    assert len(sent) == 1
    client.post("/api/push/unsubscribe", headers=BLR, json={"endpoint": FCM})
    _notice(client, editor, title_en="Third", town_slug="jayanagar")
    _notice(client, editor, title_en="Fourth, city-wide")
    assert [e for e, _, _ in sent] == [FCM, MOZ, MOZ]
    assert db.query(PushSubscription).execution_options(all_locations=True).filter_by(endpoint=FCM).count() == 0


def test_residents_can_report_a_notice(client, editor, monkeypatch):
    from app.routers import site
    nid = _notice(client, editor, title_en="Wrong notice")
    seen = iter(["203.0.113.1", "203.0.113.2", "203.0.113.3"])
    monkeypatch.setattr(site, "client_ip", lambda request: next(seen))
    for hidden in (False, False, True):
        assert client.post("/api/report", headers=BLR, json={"kind": "notice", "id": nid, "reason": "wrong"}).json()["hidden"] is hidden
    assert _ids(_feed(client)) == []
    assert client.get("/api/admin/reports", headers={**editor, **BLR}).json()[0]["title"] == "Wrong notice"


def test_area_text_never_guesses(db):
    from app.area_updates import area_of, norm
    areas = [Town(id=1, slug="hoodi", name_en="Hoodi", name_te="ಹೂಡಿ", kind="area")]
    assert norm("Power cut: Hoodi!") == "power cut hoodi"
    for text, hit in (("hoodi ", True), ("ಹೂಡಿ", True), ("Hoodi, Whitefield", False), ("Hoodi Circle", False), (None, False)):
        assert bool(area_of(Notice(area=text), areas)) is hit, text


# ---------- "Is it just me?" ----------

@pytest.fixture
def net(monkeypatch):
    """The connection the next answer comes from."""
    from app.routers import area_updates as r
    now = {"ip": "a"}
    monkeypatch.setattr(r, "_net", lambda request: now["ip"])
    return now


def _say(client, nid, phone, answer, head=None, code=200):
    r = client.post(f"/api/area-updates/outage/{nid}", headers=head or {}, json={"device": f"phone-{phone:04d}", "answer": answer})
    assert r.status_code == code, r.text
    return r.json()


def test_outage_counts_each_phone_once_and_closes_when_neighbours_agree(client, editor, db, net):
    nid = _notice(client, editor, head={})
    assert _feed(client, head={})["items"][0]["outage"] == {"out": 0, "back": 0, "back_at": None}
    _say(client, nid, 1, "out")
    assert _say(client, nid, 1, "out")["out"] == 1  # the same phone again
    assert _say(client, nid, 2, "out")["out"] == 2
    assert _say(client, nid, 2, None)["out"] == 1  # taken back
    for p in (3, 4, 5):
        got = _say(client, nid, p, "back")
    assert got["back"] == 3 and got["back_at"] is None  # one connection isn't enough
    net["ip"] = "b"
    got = _say(client, nid, 6, "back")
    assert got["back_at"]
    item = _feed(client, head={})["items"][0]
    assert item["outage"]["back_at"] and item["expires_at"] < (svc.local_now() + timedelta(hours=2, minutes=1)).isoformat()
    assert _say(client, nid, 6, "back")["back_at"] == got["back_at"]  # saying it again doesn't move the time
    assert client.get("/api/admin/notices", headers=editor).json()[0]["outage"]["back"] == 4
    assert _say(client, nid, 1, "out")["back_at"] is None  # still out for someone: open again


def test_a_cut_that_is_over_leaves_and_the_next_one_is_new(client, editor, db, net, sent):
    from sqlalchemy import update
    from app.models import OutageAnswer
    # Whole tables: an ORM update would only touch the default town.
    nid = _notice(client, editor, ends_at=None, town_slug="whitefield", area="4th Cross")
    twin = _notice(client, editor, ends_at=None, town_slug="whitefield", area="4th Cross", source="Resident report")
    for p in (1, 2, 3):
        net["ip"] = f"n{p}"
        _say(client, nid, p, "back", BLR)
    assert _ids(_feed(client)) == [f"n{nid}"]  # the second report of the same cut doesn't come back
    _join(client, FCM, "whitefield")
    past = svc.local_now() - timedelta(minutes=30)
    db.execute(update(OutageAnswer.__table__).values({"at": past}))
    db.commit()
    new = _notice(client, editor, ends_at=None, town_slug="whitefield", area="4th Cross",
                  starts_at=(svc.local_now() - timedelta(minutes=5)).isoformat())
    assert _ids(_feed(client)) == [f"n{new}", f"n{nid}"]
    assert len(sent) == 1  # and phones are told about it
    db.execute(update(OutageAnswer.__table__).values({"at": svc.local_now() - timedelta(minutes=50)}))
    db.execute(update(Notice.__table__).where(Notice.__table__.c.id.in_([nid, twin])).values({"starts_at": svc.local_now() - timedelta(hours=9)}))
    db.commit()
    assert _ids(_feed(client)) == [f"n{new}", f"n{nid}"]
    db.execute(update(OutageAnswer.__table__).values({"at": svc.local_now() - timedelta(hours=3)}))
    db.commit()
    assert _ids(_feed(client)) == [f"n{new}"]


def test_a_few_neighbours_cannot_close_a_city_wide_or_long_cut(client, editor, db, net):
    now = svc.local_now()
    wide = _notice(client, editor, title_en="City-wide cut")
    days = _notice(client, editor, title_en="Three-day work", town_slug="whitefield", ends_at=(now + timedelta(days=3)).isoformat())
    for nid in (wide, days):
        for p in range(4):
            net["ip"] = f"n{p}"
            got = _say(client, nid, p, "back", BLR)
        assert (got["back"], got["back_at"]) == (4, None)


def test_only_a_current_power_or_water_notice_takes_answers(client, editor, db):
    from app import retention
    from app.models import OutageAnswer
    now = svc.local_now()
    road = _notice(client, editor, head={}, kind="road")
    later = _notice(client, editor, head={}, title_en="Later", starts_at=(now + timedelta(hours=1)).isoformat())
    draft = _notice(client, editor, head={}, title_en="Draft", publish=False)
    for nid in (road, later, draft):
        _say(client, nid, 1, "out", code=404)
    assert all(i["outage"] is None for i in _feed(client, head={})["items"])
    water = _notice(client, editor, head={}, kind="water")
    _say(client, water, 1, "out", head=BLR, code=404)  # another town's notice
    _say(client, water, 1, "gone", code=422)
    _say(client, water, 1, "out")
    assert retention.run(db)["outage-answers"] == 0
    db.query(OutageAnswer).update({"at": now - timedelta(days=9)}, synchronize_session=False)
    db.commit()
    assert retention.run(db)["outage-answers"] == 1
