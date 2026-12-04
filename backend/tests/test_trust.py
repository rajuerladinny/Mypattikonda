"""Reports people send: they can see what happened. Helpline numbers: last checked, and due every 3 months."""

from datetime import timedelta

from app import services as svc


def _report(client, **over):
    body = {"kind": "correction", "message": "The phone number on this listing is wrong, it rings a different shop.",
            "reply_contact": "9876543210", "place_slug": "srisailam", **over}
    r = client.post("/api/submissions", json=body)
    assert r.status_code == 201, r.text
    return r.json()["reference"]


def test_sender_sees_status_and_reply_not_private_details(client, editor):
    ref = _report(client)
    st = client.get(f"/api/submissions/{ref}").json()
    assert (st["status"], st["reply"], st["closed_on"]) == ("new", None, None)
    assert st["place"]["path"].endswith("srisailam")
    assert "message" not in st and "reply_contact" not in st and "editor_note" not in st
    client.patch(f"/api/admin/submissions/{ref}", headers=editor,
                 json={"status": "resolved", "editor_note": "called the shop", "public_reply": "Phone number corrected."})
    st = client.get(f"/api/submissions/{ref.lower()}").json()  # any case
    assert (st["status"], st["reply"]) == ("resolved", "Phone number corrected.") and st["closed_on"]
    assert "called the shop" not in str(st)
    # Changing status without sending a reply keeps the reply.
    client.patch(f"/api/admin/submissions/{ref}", headers=editor, json={"status": "in_review"})
    assert client.get(f"/api/submissions/{ref}").json()["reply"] == "Phone number corrected."


def test_unknown_or_malformed_references(client):
    assert client.get("/api/submissions/PTK-ZZZZZZ").status_code == 404
    assert client.get("/api/submissions/' or 1=1").status_code == 404
    assert client.get("/api/submissions/PTK-ABC").status_code == 404


def test_reports_stay_in_their_town(client):
    ref = _report(client, place_slug=None)
    assert client.get(f"/api/submissions/{ref}", headers={"X-Location": "adoni"}).status_code == 404


def _number(client, editor, label="Electricity complaints", number="1912"):
    r = client.post("/api/admin/essential-numbers", headers=editor, json={"label_en": label, "number": number})
    nid = r.json()["id"]
    client.post(f"/api/admin/essential-numbers/{nid}/status/published", headers=editor)
    return nid


def test_numbers_have_last_checked_and_are_due_every_three_months(client, editor, monkeypatch):
    nid = _number(client, editor)
    due = [i for i in client.get("/api/admin/recheck", headers=editor).json() if i["kind"] == "number"]
    mine = next(i for i in due if i["id"] == nid)
    assert mine["last_checked"] is None and mine["path"] == "/emergency"  # never checked: due now
    out = client.post(f"/api/admin/essential-numbers/{nid}/checked", headers=editor).json()
    assert out["checked_on"] == svc.local_today().isoformat()
    pub = next(n for n in client.get("/api/essential-numbers").json() if n["id"] == nid)
    assert pub["checked_on"] == svc.local_today().isoformat()
    assert nid not in [i["id"] for i in client.get("/api/admin/recheck", headers=editor).json() if i["kind"] == "number"]
    later = svc.local_today() + timedelta(days=91)
    monkeypatch.setattr(svc, "local_today", lambda: later)
    assert nid in [i["id"] for i in client.get("/api/admin/recheck", headers=editor).json() if i["kind"] == "number"]
    assert client.post(f"/api/admin/essential-numbers/{nid}/checked").status_code == 401


def test_emergency_lines_are_never_test_called(client, editor):
    r = client.post("/api/admin/essential-numbers", headers=editor, json={"label_en": "Ambulance", "number": "108", "is_emergency": True})
    nid = r.json()["id"]
    client.post(f"/api/admin/essential-numbers/{nid}/status/published", headers=editor)
    assert nid not in [i["id"] for i in client.get("/api/admin/recheck", headers=editor).json() if i["kind"] == "number"]
    assert client.post(f"/api/admin/essential-numbers/{nid}/checked", headers=editor).status_code == 422
