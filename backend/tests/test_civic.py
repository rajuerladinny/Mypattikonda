"""Local issues: moderation, the sender's own controls, neighbours' answers, and keeping an office's word apart."""
import io
import json
from datetime import timedelta

import pytest
from PIL import Image
from sqlalchemy import select

from app import push, retention, services as svc
from app.models import CivicAlert, CivicAnswer, CivicHelpDay, CivicHelper, CivicIssue, CivicUpdate, Poll
from app.storage import get_storage

FORM = {"kind": "streetlight", "place": "Ward 4, near the bus stand", "details": "Three lights in a row have been off since Monday.",
        "device": "reporter-phone-1", "confirm": "true", "contact": "9876543210", "lang": "en", "latitude": "15.401234", "longitude": "77.501234"}


def jpeg():
    b = io.BytesIO()
    exif = Image.Exif()
    exif[0x010F] = "SecretCam"
    Image.new("RGB", (900, 600), "green").save(b, "JPEG", exif=exif)
    return b.getvalue()


def send(client, photo=False, **over):
    files = {"photo": ("a.jpg", jpeg(), "image/jpeg")} if photo else None
    r = client.post("/api/issues", data={**FORM, **over}, files=files)
    assert r.status_code == 201, r.text
    return r.json()


def publish(client, editor, db, **body):
    db.expire_all()
    i = db.scalar(select(CivicIssue).order_by(CivicIssue.id.desc()))
    r = client.post(f"/api/admin/issues/{i.id}/publish", headers=editor, json={"rev": i.rev, **body})
    assert r.status_code == 204, r.text
    return i.id


def answer(client, iid, n, what, net=None):
    return client.post(f"/api/issues/{iid}/answer", json={"device": f"neighbour-{n:03}", "answer": what},
                       headers={"X-Forwarded-For": net or f"10.0.0.{n}"})


def test_nothing_shows_until_an_editor_publishes_and_private_parts_never_do(client, editor, db):
    mine = send(client, photo=True)
    assert client.get("/api/issues").json()["items"] == []
    row = client.get("/api/admin/issues", headers=editor).json()["items"][0]
    assert row["contact"] == "9876543210" and row["status"] == "review"
    assert client.get("/api/admin/issues").status_code == 401
    assert client.get(f"/api/issues/{row['id']}").status_code == 404
    assert client.get("/api/admin/today", headers=editor).status_code in (200, 404)
    iid = publish(client, editor, db)
    text = client.get("/api/issues").text
    one = client.get(f"/api/issues/{iid}").json()
    for secret in ("9876543210", mine["reference"], mine["key"], "reporter"):
        assert secret not in text and secret not in str(one)
    assert one["spot"] == {"latitude": 15.401, "longitude": 77.501}  # rounded to about 100 m
    stored = db.get(CivicIssue, iid)
    db.refresh(stored)
    assert "9876543210" not in stored.contact_sealed
    assert [(u["by"], u["kind"]) for u in one["updates"]] == [("editor", "published")]
    # another town sees nothing of it
    assert client.get("/api/issues", headers={"X-Location": "bengaluru"}).json()["items"] == []
    assert client.get(f"/api/issues/{iid}", headers={"X-Location": "bengaluru"}).status_code == 404


def test_the_form_refuses_what_should_not_be_published(client):
    def bad(**over):
        return client.post("/api/issues", data={**FORM, **over}).status_code
    assert bad(details="Call me on 98765 43210 about it please") == 422
    assert bad(details="See www.example.com for pictures") == 422
    assert bad(details="short") == 422
    assert bad(kind="murder") == 422


def test_unconfirmed_foreign_and_bot_reports(client, db):
    assert client.post("/api/issues", data={**FORM, "confirm": "false"}).status_code == 422
    assert client.post("/api/issues", data={**FORM, "latitude": "51.5", "longitude": "0.1"}).status_code == 422
    assert client.post("/api/issues", data={**FORM, "website": "spam"}).status_code == 201
    assert db.scalar(select(CivicIssue)) is None


def test_the_sender_corrects_and_it_is_checked_again(client, editor, db):
    mine = send(client, photo=True)
    iid = publish(client, editor, db)
    answer(client, iid, 1, "same")
    key = db.get(CivicIssue, iid).photo_key
    assert get_storage().exists(key)
    fix = {**mine, "kind": "streetlight", "place": "Ward 5, near the school", "details": "Two lights, not three, are off.",
           "remove_photo": True, "remove_spot": True}
    assert client.post("/api/issues/mine/correct", json={**fix, "key": "wrong-key-wrong"}).status_code == 404
    r = client.post("/api/issues/mine/correct", json=fix).json()
    assert (r["status"], r["photo"], r["spot"], r["neighbours"]["same"]) == ("review", None, None, 0)
    assert not get_storage().exists(key)
    assert client.get(f"/api/issues/{iid}").status_code == 404
    # an editor who still has the old words open can't publish the new ones unread
    assert client.post(f"/api/admin/issues/{iid}/publish", headers=editor, json={"rev": 1}).status_code == 409
    publish(client, editor, db)
    one = client.get(f"/api/issues/{iid}").json()
    assert one["place"] == "Ward 5, near the school"
    assert [(u["by"], u["kind"]) for u in one["updates"]] == [("editor", "published"), ("resident", "corrected")]


def test_withdrawing_deletes_everything(client, editor, db):
    mine = send(client, photo=True)
    iid = publish(client, editor, db)
    answer(client, iid, 1, "same")
    key = db.get(CivicIssue, iid).photo_key
    assert client.post("/api/issues/mine/withdraw", json={**mine, "key": "wrong-key-wrong"}).status_code == 404
    assert client.post("/api/issues/mine/withdraw", json=mine).status_code == 204
    db.expire_all()
    for table in (CivicIssue, CivicUpdate, CivicAnswer):
        assert db.scalar(select(table)) is None
    assert not get_storage().exists(key)
    assert client.post("/api/issues/mine", json=mine).status_code == 404


def test_sent_back_with_a_reason_only_the_sender_sees(client, editor, db):
    mine = send(client)
    iid = db.scalar(select(CivicIssue.id))
    assert client.post(f"/api/admin/issues/{iid}/return", headers=editor, json={"note": "Which street is it?"}).status_code == 204
    assert client.post("/api/issues/mine", json=mine).json()["editor_note"] == "Which street is it?"
    assert client.post("/api/issues/mine/state", json={**mine, "fixed": True}).status_code == 409
    client.post("/api/issues/mine/correct", json={**mine, "kind": "streetlight", "place": "Gandhi street", "details": "Lights off since Monday."})
    publish(client, editor, db)
    assert client.get("/api/issues").json()["items"][0]["place"] == "Gandhi street"


def test_neighbours_count_once_and_never_close_it(client, editor, db):
    send(client)
    iid = publish(client, editor, db)
    assert client.post(f"/api/issues/{iid}/answer", json={"device": FORM["device"], "answer": "same"}).status_code == 409
    answer(client, iid, 1, "same")
    assert answer(client, iid, 1, "same").json()["same"] == 1
    assert answer(client, iid, 1, None).json()["same"] == 0
    # three phones on one connection aren't enough; a second connection is
    db.add_all([CivicAnswer(issue_id=iid, answer="fixed", voter_hash=f"v{n}", ip_hash="home", at=svc.local_now(),
                            location_id=db.get(CivicIssue, iid).location_id) for n in range(3)])
    db.commit()
    assert client.get(f"/api/issues/{iid}").json()["neighbours"]["fixed_at"] is None
    assert answer(client, iid, 9, "fixed").json()["fixed_at"]
    assert client.get(f"/api/issues/{iid}").json()["status"] == "published"
    assert answer(client, iid, 10, "same").json()["fixed_at"] is None


def test_the_sender_says_fixed_and_neighbours_can_disagree(client, editor, db):
    mine = send(client)
    iid = publish(client, editor, db)
    answer(client, iid, 1, "same")
    r = client.post("/api/issues/mine/state", json={**mine, "fixed": True}).json()
    assert r["status"] == "fixed" and not r["has_contact"] and not r["neighbours"]["still_there"]
    answer(client, iid, 2, "same")
    assert answer(client, iid, 3, "same").json()["still_there"]
    r = client.post("/api/issues/mine/state", json={**mine, "fixed": False}).json()
    assert r["status"] == "published" and r["updates"][-1] ["kind"] == "reopened"


def test_an_office_reply_needs_its_source_and_stays_apart(client, editor, db):
    send(client)
    iid = publish(client, editor, db)
    url = f"/api/admin/issues/{iid}/say"
    reply = {"by": "office", "body": "New bulbs are ordered and will be fitted this week."}
    assert client.post(url, headers=editor, json=reply).status_code == 422
    assert client.post(url, headers=editor, json={**reply, "source": "x", "source_url": "javascript:alert(1)"}).status_code == 422
    assert client.post(url, json=reply).status_code == 401
    assert client.post(url, headers=editor, json={**reply, "source": "Municipal office, by phone, 22 Dec", "fixed": True}).status_code == 204
    one = client.get(f"/api/issues/{iid}").json()
    assert one["status"] == "fixed" and one["updates"][-1]["by"] == "office" and one["updates"][-1]["source"].startswith("Municipal")


def test_an_official_complaint_shows_the_office_not_the_number(client, editor, db):
    mine = send(client)
    iid = publish(client, editor, db)
    assert client.post("/api/issues/mine/complaint", json={**mine, "office": "gba"}).status_code == 422  # another state's
    for _ in range(2):
        r = client.post("/api/issues/mine/complaint", json={**mine, "office": "ap-pgrs", "number": "KNL2026-77"}).json()
    assert r["complaint_number"] == "KNL2026-77"
    text = client.get(f"/api/issues/{iid}").text
    assert "KNL2026-77" not in text and text.count('"complaint"') == 1
    assert [o["key"] for o in client.get("/api/issues", headers={"X-Location": "bengaluru"}).json()["offices"]] == ["gba", "bswml", "cpgrams"]


def test_old_ones_leave_the_list_and_are_deleted_with_their_photo(client, editor, db):
    send(client, photo=True)
    iid = publish(client, editor, db)
    i = db.get(CivicIssue, iid)
    db.refresh(i)
    key = i.photo_key
    i.active_at = svc.local_now() - timedelta(days=70)
    db.commit()
    assert client.get("/api/issues").json()["items"][0]["quiet"] is True
    i.active_at = svc.local_now() - timedelta(days=200)
    db.commit()
    assert client.get("/api/issues").json()["items"] == []
    assert retention.run(db)["local-issues"] == 0 and get_storage().exists(key)
    i.active_at = svc.local_now() - timedelta(days=400)
    db.commit()
    assert retention.run(db)["local-issues"] == 1
    assert not get_storage().exists(key)


def test_page_titles_and_private_pages(db):
    from app import seo
    listing, mine = seo.build("/issues", db, "en"), seo.build("/issues/mine", db, "en")
    assert "Local issues" in listing.title and mine.noindex and "issues" in seo.PAGES


# ---------- part 2: alerts, help days and polls ----------

FCM = "https://fcm.googleapis.com/fcm/send/"
PHONE = {"endpoint": FCM + "sender", "keys": {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}, "lang": "te"}


@pytest.fixture
def sent(monkeypatch):
    calls = []
    monkeypatch.setattr(push, "webpush", lambda sub, data=None, **kw: calls.append((sub["endpoint"][len(FCM):], json.loads(data))))
    return calls


def test_the_sender_hears_of_what_others_do_and_not_of_their_own_steps(client, editor, db, sent):
    mine = send(client)
    on = "/api/issues/mine/alerts"
    assert client.post(on, json={**mine, **PHONE, "key": "wrong-key-wrong"}).status_code == 404
    assert client.post(on, json={**mine, **PHONE, "endpoint": "https://example.com/hook"}).status_code == 422
    for name in ("old-phone", "sender"):  # the second phone takes the first one's place
        assert client.post(on, json={**mine, **PHONE, "endpoint": FCM + name}).json()["alert"] is True
    iid = publish(client, editor, db)
    assert [p for p, _ in sent] == ["sender"]
    note = sent[0][1]
    assert note["title"] == "మీ నివేదిక సైట్‌లో కనిపిస్తోంది" and note["url"].endswith("/issues/mine")
    assert "Ward" not in str(note) and "streetlight" not in str(note) and mine["reference"] not in str(note)
    say = {"by": "office", "body": "New bulbs are ordered.", "source": "Office, by phone"}
    client.post(f"/api/admin/issues/{iid}/say", headers=editor, json=say)
    client.post(f"/api/admin/issues/{iid}/say", headers=editor, json={**say, "fixed": True})
    assert len(sent) == 3 and "కార్యాలయ" in sent[1][1]["title"] and "సరైందని" in sent[2][1]["title"]
    client.post("/api/issues/mine/state", json={**mine, "fixed": False})
    answer(client, iid, 1, "same")
    assert len(sent) == 3
    assert client.post(on + "/off", json=mine).json()["alert"] is False
    client.post(f"/api/admin/issues/{iid}/return", headers=editor, json={"note": "Which street?"})
    assert len(sent) == 3


def test_withdrawing_also_ends_the_alert_and_the_help_day(client, editor, db):
    mine = send(client, kind="garbage")
    iid = publish(client, editor, db)
    client.post("/api/issues/mine/alerts", json={**mine, **PHONE})
    day(client, editor, iid)
    client.post(f"/api/issues/{iid}/help", json={"device": "helper-phone-1", "coming": True})
    assert client.post("/api/issues/mine/withdraw", json=mine).status_code == 204
    db.expire_all()
    for table in (CivicAlert, CivicHelpDay, CivicHelper):
        assert db.scalar(select(table)) is None


def day(client, editor, iid, days=3, **over):
    return client.post(f"/api/admin/issues/{iid}/help", headers=editor,
                       json={"on_date": str(svc.local_today() + timedelta(days=days)), "start": "07:00", "meet": "Bus stand gate", "note": "Bring gloves and water.", **over}).status_code


def test_help_days_are_only_for_safe_jobs_and_count_phones_once(client, editor, db):
    send(client)
    assert day(client, editor, publish(client, editor, db)) == 422  # a streetlight needs an electrician
    mine = send(client, kind="garbage")
    unread = db.scalar(select(CivicIssue.id).order_by(CivicIssue.id.desc()))
    assert day(client, editor, unread) == 409
    iid = publish(client, editor, db)
    assert client.post(f"/api/admin/issues/{iid}/help", json={}).status_code == 401
    assert day(client, editor, iid, days=0) == day(client, editor, iid, days=61) == day(client, editor, iid, note="Call 9876543210") == 422
    assert day(client, editor, iid) == 204

    def come(n, coming=True):
        return client.post(f"/api/issues/{iid}/help", json={"device": f"helper-phone-{n}", "coming": coming})
    assert come(1).json()["coming"] == 1 and come(1).json()["coming"] == 1 and come(2).json()["coming"] == 2
    assert come(2, False).json()["coming"] == 1
    one = client.get("/api/issues").json()["items"][0]["help"]
    assert (one["start"], one["meet"], one["coming"], one["off"]) == ("07:00", "Bus stand gate", 1, False)
    assert "helper" not in client.get(f"/api/issues/{iid}").text.replace('"help"', "")
    # called off: still said on the page, nobody new can join
    assert client.post(f"/api/admin/issues/{iid}/help/cancel", headers=editor).status_code == 204
    assert client.get(f"/api/issues/{iid}").json()["help"]["off"] is True and come(3).status_code == 404
    # a new day starts its own count; correcting the place calls it off
    assert day(client, editor, iid, days=5) == 204 and client.get(f"/api/issues/{iid}").json()["help"]["coming"] == 0
    client.post("/api/issues/mine/correct", json={**mine, "kind": "garbage", "place": "Another street", "details": "Garbage here since Monday."})
    publish(client, editor, db)
    assert client.get(f"/api/issues/{iid}").json()["help"]["off"] is True
    db.scalar(select(CivicHelpDay)).on_date = svc.local_today() - timedelta(days=1)
    db.commit()
    assert client.get(f"/api/issues/{iid}").json()["help"] is None


def test_a_poll_on_issues_forgets_a_withdrawn_report(client, editor, db):
    first, a = send(client), publish(client, editor, db)
    send(client, place="Market road", kind="drain")
    b = publish(client, editor, db)
    send(client, place="Secret lane")
    unread = db.scalar(select(CivicIssue.id).order_by(CivicIssue.id.desc()))
    body = {"issues": [a, b], "closes_on": str(svc.local_today() + timedelta(days=7))}
    url = "/api/admin/issues/poll"
    assert client.post(url, json=body).status_code == 401
    assert client.post(url, headers=editor, json={**body, "issues": [a, a]}).status_code == 422
    assert client.post(url, headers=editor, json={**body, "issues": [a, unread]}).status_code == 422
    pid = client.post(url, headers=editor, json=body).json()["id"]
    p = client.get("/api/polls").json()[0]
    assert p["counts"] is None and [o["en"] for o in p["options"]] == ["Ward 4, near the bus stand", "Market road"]
    assert p["options"][1]["issue"] == {"id": b, "kind": "drain", "fixed": False}
    client.post("/api/issues/mine/withdraw", json=first)
    db.expire_all()
    assert "Ward 4" not in client.get("/api/polls").text and "Ward 4" not in str(db.get(Poll, pid).options)
    assert client.post(f"/api/polls/{pid}/vote", json={"option": 0}).status_code == 409
    assert client.post(f"/api/polls/{pid}/vote", json={"option": 1}).json()["counts"] == [0, 1]
    assert client.get("/api/admin/polls", headers=editor).json()[0]["options"][0]["en"] == "No longer listed"
