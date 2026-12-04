"""Last dates: drafts until checked on an official page, state scoping, the calendar file and reminders."""

from datetime import datetime, time, timedelta

from app import locations, push
from app import services as svc
from app.routers import deadlines

URL = "https://bse.ap.gov.in/notice.pdf"


def _add(client, editor, days: int, publish: bool = True, **kw) -> dict:
    body = {"kind": "exam", "title_en": "SSC exam fee without late fee", "title_te": "పది పరీక్ష ఫీజు",
            "last_day": (svc.local_today() + timedelta(days=days)).isoformat(), "source_url": URL} | kw
    r = client.post("/api/admin/deadlines", headers=editor, json=body)
    assert r.status_code == 201, r.text
    if publish:
        p = client.post(f"/api/admin/deadlines/{r.json()['id']}/status/published", headers=editor)
        assert p.status_code == 200, p.text
        return p.json()
    return r.json()


def test_official_hosts():
    assert deadlines.official("https://bse.ap.gov.in/x") and deadlines.official("https://neet.nta.nic.in")
    assert deadlines.official("https://cets.apsche.ap.gov.in") and deadlines.official("https://www.ibps.in/")
    assert deadlines.official("https://jntua.ac.in/")
    assert not deadlines.official("http://bse.ap.gov.in/x")  # not https
    assert not deadlines.official("https://ap-gov.in.example.com/")
    assert not deadlines.official("https://examresults-gov.in/")
    assert not deadlines.official("https://bit.ly/abc")


def test_draft_until_checked_and_state_scoped(client, editor):
    d = _add(client, editor, 5, publish=False)
    assert d["status"] == "draft" and d["official"] and d["checked_on"] is None
    assert client.get("/api/deadlines").json() == []
    p = client.post(f"/api/admin/deadlines/{d['id']}/status/published", headers=editor).json()
    assert p["checked_on"] == svc.local_today().isoformat()
    pub = client.get("/api/deadlines").json()
    assert [(x["title_en"], x["days_left"]) for x in pub] == [("SSC exam fee without late fee", 5)] and "status" not in pub[0]
    # an Andhra Pradesh last date never shows in Bengaluru; a central one shows everywhere
    assert client.get("/api/deadlines", headers={"X-Location": "bengaluru"}).json() == []
    _add(client, editor, 9, title_en="NEET UG application", source_url="https://neet.nta.nic.in/", everywhere=True)
    assert [x["title_en"] for x in client.get("/api/deadlines", headers={"X-Location": "bengaluru"}).json()] == ["NEET UG application"]


def test_unofficial_link_cannot_be_published(client, editor):
    d = _add(client, editor, 5, publish=False, source_url="https://some-jobs-blog.com/ssc")
    assert not d["official"]
    r = client.post(f"/api/admin/deadlines/{d['id']}/status/published", headers=editor)
    assert r.status_code == 422 and "official page" in r.json()["detail"]
    assert client.post("/api/admin/deadlines", headers=editor, json={
        "title_en": "x" * 6, "last_day": "2027-01-01", "source_url": "http://bse.ap.gov.in/"}).status_code == 422
    assert client.post("/api/admin/deadlines", headers=editor, json={
        "title_en": "x" * 6, "last_day": "2027-01-01", "opens_on": "2027-02-01", "source_url": URL}).status_code == 422


def test_changed_link_goes_back_to_draft(client, editor):
    d = _add(client, editor, 5)
    body = {"title_en": d["title_en"], "last_day": d["last_day"], "source_url": "https://bse.ap.gov.in/other.pdf"}
    r = client.put(f"/api/admin/deadlines/{d['id']}", headers=editor, json=body).json()
    assert r["status"] == "draft" and r["checked_on"] is None
    # changing only the wording keeps it published
    d2 = _add(client, editor, 6)
    r2 = client.put(f"/api/admin/deadlines/{d2['id']}", headers=editor, json={**body, "source_url": URL, "body_en": "Fee ₹125"}).json()
    assert r2["status"] == "published" and r2["body_en"] == "Fee ₹125"


def test_order_and_closed_ones(client, editor):
    _add(client, editor, 10, title_en="Later one")
    _add(client, editor, 0, title_en="Closes today")
    _add(client, editor, -2, title_en="Closed two days ago")
    _add(client, editor, -30, title_en="Long closed")
    _add(client, editor, 4, title_en="Ration card e-KYC", kind="documents")
    names = [x["title_en"] for x in client.get("/api/deadlines").json()]
    assert names == ["Closes today", "Ration card e-KYC", "Later one", "Closed two days ago"]
    assert [x["title_en"] for x in client.get("/api/deadlines?kind=documents").json()] == ["Ration card e-KYC"]
    assert [x["title_en"] for x in client.get("/api/deadlines/soon").json()] == ["Closes today", "Ration card e-KYC", "Later one"]


def test_calendar_file(client, editor):
    d = _add(client, editor, 5, title_en="SSC fee, with a comma")
    r = client.get(f"/api/deadlines/{d['id']}.ics")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/calendar")
    day = (svc.local_today() + timedelta(days=5)).strftime("%Y%m%d")
    assert f"DTSTART;VALUE=DATE:{day}" in r.text and "SUMMARY:Last date: SSC fee\\, with a comma" in r.text
    assert "BEGIN:VALARM" in r.text and "\r\n" in r.text
    draft = _add(client, editor, 5, publish=False)
    assert client.get(f"/api/deadlines/{draft['id']}.ics").status_code == 404


def test_reminders_3_days_and_1_day_before_once_per_town(client, editor, db, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, url="/", tag=None, area_id=None:
                        sent.append((locations.here().slug, topic, title["en"], url)))
    three = _add(client, editor, 3, title_en="Intermediate fee", everywhere=True)
    _add(client, editor, 1, title_en="Ration card e-KYC")
    _add(client, editor, 2, title_en="Not a reminder day")
    _add(client, editor, 1, publish=False, title_en="Draft")
    morning = datetime.combine(svc.local_today(), time(7, 0), tzinfo=svc.local_now().tzinfo)
    assert deadlines.remind_due(db, morning) == 0  # not before 9 am
    ten = morning.replace(hour=10)
    assert deadlines.remind_due(db, ten) == 2
    assert deadlines.remind_due(db, ten) == 0  # never twice
    with locations.using("bengaluru"):
        assert deadlines.remind_due(db, ten) == 1  # only the central one
    assert sorted(s[2] for s in sent[:2]) == ["⏳ Last date in 3 days: Intermediate fee", "⏳ Last date tomorrow: Ration card e-KYC"]
    assert sent[2][:2] == ("bengaluru", "deadlines") and all(s[3] == "/deadlines" for s in sent)
    title, _ = deadlines.message(db.get(deadlines.Deadline, three["id"]), 3)
    assert title["kn"].startswith("⏳ ಕೊನೆಯ ದಿನಾಂಕ")
