"""Milestone 2: passenger bus reports, local news from residents, tournaments with scores, 7 am alert."""

import io
from datetime import datetime, time, timedelta

import pytest
from PIL import Image

from app import services as svc
from app.models import BusDeparture, BusRoute, PushSubscription, SiteSetting


def _jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (900, 600), (60, 120, 200)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture
def at(monkeypatch):
    """Pretend the India time is `when` (today's date)."""
    def set_(h, m=0):
        fixed = svc.local_now().replace(hour=h, minute=m, second=0, microsecond=0)
        monkeypatch.setattr(svc, "local_now", lambda: fixed)
        monkeypatch.setattr(svc, "local_today", lambda: fixed.date())
        return fixed
    return set_


def _bus(db, hm=time(9, 0), days=None):
    r = BusRoute(slug="ptk-gooty-test", origin="Pattikonda", destination="Gooty", destination_te="గుత్తి",
                 boarding_point="Bus station", operator="APSRTC", status="published", travel_minutes=50)
    r.departures.append(BusDeparture(departs=hm, bus_type="pv", days=days or []))
    db.add(r)
    db.commit()
    return r.departures[0].id


# ---------- where is my bus ----------

def test_bus_reports_counted_once_per_person_and_shown(client, db, at):
    dep = _bus(db)
    at(9, 20)
    r = client.post("/api/buses/status", json={"departure_id": dep, "status": "late", "late_minutes": 20})
    assert r.status_code == 201 and r.json()[str(dep)]["late"] == 1
    # The same person changing their mind replaces their report rather than adding one.
    r = client.post("/api/buses/status", json={"departure_id": dep, "status": "cancelled"}).json()[str(dep)]
    assert (r["late"], r["cancelled"], r["reports"]) == (0, 1, 1)
    assert client.get("/api/buses/status").json()[str(dep)]["cancelled"] == 1
    # A cancellation shows in the live feed.
    items = client.get("/api/live").json()["items"]
    assert any(i["kind"] == "bus" and "Gooty" in i["title_en"] and i["tag"] == "cancelled" for i in items)
    board = client.get("/api/buses/board").json()
    route = next(x for x in board["routes"] if x["slug"] == "ptk-gooty-test")
    assert route["travel_minutes"] == 50 and route["departures"][0]["id"] == dep


def test_bus_report_window_and_validation(client, db, at):
    dep = _bus(db, days=[(svc.local_today().weekday() + 1) % 7])
    at(9, 0)
    assert client.post("/api/buses/status", json={"departure_id": dep, "status": "left"}).status_code == 422  # not today
    assert client.post("/api/buses/status", json={"departure_id": 999999, "status": "left"}).status_code == 404
    assert client.post("/api/buses/status", json={"departure_id": dep, "status": "teleported"}).status_code == 422


def test_bus_report_too_early(client, db, at):
    dep = _bus(db, hm=time(18, 0))
    at(9, 0)
    r = client.post("/api/buses/status", json={"departure_id": dep, "status": "left"})
    assert r.status_code == 422 and "45 minutes" in r.json()["detail"]


# ---------- local news ----------

NEWS = {"category": "school", "title": "ZP High School wins district science fair",
        "body": "Students of ZP High School Pattikonda won first prize at the district science fair in Kurnool today.",
        "place": "ZPHS Pattikonda", "reporter_name": "Ramesh", "contact_phone": "98480 12345", "confirm": "true", "lang": "en"}


def test_local_news_moderated_private_phone_and_removable(client, editor):
    assert client.post("/api/local-news", data={**NEWS, "confirm": "false"}).status_code == 422
    assert client.post("/api/local-news", data={**NEWS, "body": NEWS["body"] + " https://spam.example"}).status_code == 422
    assert client.post("/api/local-news", data={**NEWS, "category": "gossip"}).status_code == 422
    r = client.post("/api/local-news", data=NEWS, files={"photo": ("p.jpg", _jpeg(), "image/jpeg")})
    assert r.status_code == 201
    ref, key = r.json()["reference"], r.json()["manage_key"]
    assert client.get("/api/local-news").json() == []
    assert any(t["key"] == "news" and t["count"] == 1 for t in client.get("/api/admin/today", headers=editor).json()["tasks"])
    row = next(n for n in client.get("/api/admin/local-news", headers=editor).json() if n["reference"] == ref)
    assert row["contact_phone"] == "9848012345" and row["photo"]["variants"]
    client.patch(f"/api/admin/local-news/{row['id']}", headers=editor, json={"title": "ZPHS Pattikonda wins district science fair"})
    client.post(f"/api/admin/local-news/{row['id']}/status/published", headers=editor)
    pub = client.get("/api/local-news?category=school").json()
    assert pub[0]["title"].startswith("ZPHS") and "contact_phone" not in pub[0] and pub[0]["reporter_name"] == "Ramesh"
    assert client.get(f"/api/local-news/{row['id']}").json()["place"] == "ZPHS Pattikonda"
    assert any(i["kind"] == "localnews" for i in client.get("/api/live").json()["items"])
    assert client.get("/api/sections").json()["local_news"] == 1
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as db:
        page = seo.build(f"/local-news/{row['id']}", db, "en")
    assert page.found and "science fair" in page.title and page.image
    # Readers can report it; the poster can take it down.
    assert client.post("/api/report", json={"kind": "news", "id": row["id"], "reason": "wrong"}).status_code == 201
    assert client.post("/api/local-news/remove", json={"reference": ref, "key": "nope"}).status_code == 404
    assert client.post("/api/local-news/remove", json={"reference": ref, "key": key}).status_code == 200
    assert client.get("/api/local-news").json() == []


def test_news_admin_needs_editor(client):
    assert client.get("/api/admin/local-news").status_code == 401


# ---------- tournaments ----------

T = {"slug": "pattikonda-premier-league-2026", "name": "Pattikonda Premier League", "name_te": "పత్తికొండ ప్రీమియర్ లీగ్",
     "sport": "cricket", "place": "ZPHS ground", "organiser": "Youth club"}


def test_tournament_editor_and_organiser_link(client, editor):
    today = svc.local_today()
    assert client.post("/api/admin/tournaments", json=T).status_code == 401
    assert client.post("/api/admin/tournaments", headers=editor,
                       json={**T, "starts_on": str(today - timedelta(days=1)), "ends_on": str(today + timedelta(days=5))}).status_code == 201
    assert client.post("/api/admin/tournaments", headers=editor, json=T).status_code == 409
    assert client.get("/api/sports").json() == []  # draft
    client.post(f"/api/admin/tournaments/{T['slug']}/status/published", headers=editor)
    url = client.post(f"/api/admin/tournaments/{T['slug']}/organiser-link", headers=editor).json()["url"]
    key = url.split("#", 1)[1]
    org = {"X-Organiser-Key": key}
    assert client.get("/api/sports-organiser/me", headers={"X-Organiser-Key": "wrong"}).status_code == 401
    assert client.get("/api/sports-organiser/me", headers=org).json()["name"] == T["name"]
    m = client.post("/api/sports-organiser/matches", headers=org, json={"team_a": "Pattikonda XI", "team_b": "Tuggali Tigers",
                                                                       "stage": "Final", "status": "live", "score_a": "142/6"}).json()
    assert m["status"] == "live"
    live = client.get("/api/live").json()["items"]
    assert any(i["kind"] == "sport" and i["tag"] == "live" for i in live)
    client.put(f"/api/sports-organiser/matches/{m['id']}", headers=org,
               json={"team_a": "Pattikonda XI", "team_b": "Tuggali Tigers", "stage": "Final", "status": "finished",
                     "score_a": "142/6", "score_b": "138/9", "result": "Pattikonda XI won by 4 runs"})
    pub = client.get(f"/api/sports/{T['slug']}").json()
    assert pub["matches"][0]["result"] == "Pattikonda XI won by 4 runs"
    assert client.get("/api/sports").json()[0]["slug"] == T["slug"]
    assert client.get("/api/sections").json()["sports"] == 1
    # A new link cancels the old one.
    client.post(f"/api/admin/tournaments/{T['slug']}/organiser-link", headers=editor)
    assert client.get("/api/sports-organiser/me", headers=org).status_code == 401
    # Organisers can't touch another tournament's match.
    client.post("/api/admin/tournaments", headers=editor, json={**T, "slug": "other-cup"})
    other = client.post("/api/admin/tournaments/other-cup/organiser-link", headers=editor).json()["url"].split("#")[1]
    assert client.put(f"/api/sports-organiser/matches/{m['id']}", headers={"X-Organiser-Key": other},
                      json={"team_a": "x", "team_b": "y"}).status_code == 404


# ---------- 7 am alert ----------

def test_morning_alert_sends_once_a_day(client, db, at, monkeypatch):
    from app import morning, push

    calls = []
    monkeypatch.setattr(push, "webpush", lambda sub, data=None, **kw: calls.append(data))
    db.add(PushSubscription(endpoint="https://fcm.googleapis.com/fcm/send/m1", p256dh="B" + "x" * 86, auth="authsecret123",
                            topics=["morning"], lang="te"))
    db.add(PushSubscription(endpoint="https://fcm.googleapis.com/fcm/send/m2", p256dh="B" + "x" * 86, auth="authsecret123",
                            topics=["prices"], lang="en"))
    db.commit()
    at(6, 30)
    assert morning.send_if_due(db) is None and calls == []
    at(7, 5)
    assert morning.send_if_due(db)["sent"] == 1
    assert "శుభోదయం" in calls[0]
    assert morning.send_if_due(db) is None and len(calls) == 1  # not twice
    assert db.get(SiteSetting, "morning_push@pattikonda").value["sent_on"] == svc.local_today().isoformat()


def test_morning_admin_preview_and_send(client, editor, monkeypatch):
    from app import push
    monkeypatch.setattr(push, "webpush", lambda *a, **k: None)
    assert client.post("/api/admin/morning-push/send").status_code == 401
    p = client.get("/api/admin/morning-push/preview", headers=editor).json()
    assert p["title"]["en"].endswith("Pattikonda") and p["subscribers"] == 0
    assert client.post("/api/admin/morning-push/send", headers=editor).json()["sent"] == 0
