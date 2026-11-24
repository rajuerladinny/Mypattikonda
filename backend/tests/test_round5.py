from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app import services as svc

IST = ZoneInfo("Asia/Kolkata")


def _doctor(client, editor, **over):
    body = {"name": "Dr. Sample Rao", "name_te": "డా. శాంపిల్ రావు", "qualification": "MBBS",
            "specialty": "paediatrics", "clinic_text": "Near the bus stand", "phone": "08520 000000",
            "opd_hours_spec": "Mon-Sat 10:00-13:00, 17:00-20:00", **over}
    r = client.post("/api/admin/doctors", headers=editor, json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_doctors_draft_then_sitting_now_first(client, editor, monkeypatch):
    a = _doctor(client, editor)
    b = _doctor(client, editor, name="Dr. Another", specialty="general", opd_hours_spec="Mon-Sat 08:00-09:00")
    assert client.get("/api/doctors").json() == []  # drafts are private
    for d in (a, b):
        client.post(f"/api/admin/doctors/{d['id']}/status/published", headers=editor)
    monday_11 = datetime(2026, 11, 23, 11, 0, tzinfo=IST)
    monkeypatch.setattr(svc, "local_now", lambda: monday_11)
    docs = client.get("/api/doctors").json()
    assert [d["name"] for d in docs] == ["Dr. Sample Rao", "Dr. Another"]  # in OPD now comes first
    assert docs[0]["open_status"]["is_open"] and docs[0]["opd_rows"][0]["label"] == "Mon-Sat"
    assert [d["name"] for d in client.get("/api/doctors", params={"specialty": "general"}).json()] == ["Dr. Another"]


def test_doctor_validation(client, editor):
    assert client.post("/api/admin/doctors", headers=editor, json={"name": "Dr. X", "opd_hours_spec": "sometimes"}).status_code == 422
    assert client.post("/api/admin/doctors", headers=editor, json={"name": "Dr. X", "specialty": "magic"}).status_code == 422
    assert client.post("/api/admin/doctors", json={"name": "Dr. X"}).status_code == 401


def test_recheck_lists_unchecked_and_old(client, editor, monkeypatch):
    items = client.get("/api/admin/recheck", headers=editor).json()
    names = [i["name"] for i in items]
    assert "Srisailam" in names and "Malli Sarees and Dress Materials" not in names  # fictional demo excluded
    client.post("/api/admin/places/srisailam/verify", headers=editor)
    assert "Srisailam" not in [i["name"] for i in client.get("/api/admin/recheck", headers=editor).json() if i["kind"] == "listing"]
    later = svc.local_today() + timedelta(days=200)
    monkeypatch.setattr(svc, "local_today", lambda: later)
    items = client.get("/api/admin/recheck", headers=editor).json()
    sris = [i for i in items if i["name"] == "Srisailam"]
    assert {i["kind"] for i in sris} == {"listing", "timings"} and all(i["days_since"] >= 180 for i in sris)


def test_public_event_submission(client, editor):
    when = (svc.local_now() + timedelta(days=4)).replace(hour=18, minute=0, second=0, microsecond=0)
    r = client.post("/api/events/submit", json={"kind": "festival", "title": "Sri Anjaneya temple jatara",
                                                "starts_at": when.isoformat(), "venue": "Anjaneya temple, Pattikonda",
                                                "contact": "9000000002"})
    assert r.status_code == 201 and r.json()["reference"].startswith("PTK-")
    assert "Sri Anjaneya temple jatara" not in [e["title_en"] for e in client.get("/api/events").json()]
    inbox = client.get("/api/admin/submissions", headers=editor).json()
    assert "Event submitted for approval" in inbox[0]["message"] and inbox[0]["reply_contact"] == "9000000002"
    ev = next(e for e in client.get("/api/admin/events", headers=editor).json() if e["title_en"] == "Sri Anjaneya temple jatara")
    client.post(f"/api/admin/events/{ev['id']}/status/published", headers=editor)
    assert "Sri Anjaneya temple jatara" in [e["title_en"] for e in client.get("/api/events").json()]
    past = (svc.local_now() - timedelta(days=2)).isoformat()
    assert client.post("/api/events/submit", json={"title": "Old event here", "starts_at": past, "venue": "Somewhere",
                                                   "contact": "9000000002"}).status_code == 422


def test_farm_categories_and_bus_origin_telugu(client, editor):
    cats = {c["slug"] for c in client.get("/api/categories").json()}
    assert {"seeds-fertilisers", "agri-services", "veterinary"} <= cats
    client.post("/api/admin/bus-routes/pattikonda-to-kurnool/status/published", headers=editor)
    assert client.get("/api/bus-routes/pattikonda-to-kurnool").json()["origin_te"] == "పత్తికొండ"
