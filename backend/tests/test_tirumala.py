"""Tirumala: TTD booking openings entered by editors, the evening-before alert, and the TTD news section."""

from datetime import timedelta

from app import locations, push
from app import services as svc
from app.models import NewsFeed
from app.routers import tirumala

SRC = "TTD press note on news.tirumala.org"


def _add(client, editor, hours_from_now: float, **kw) -> dict:
    at = (svc.local_now() + timedelta(hours=hours_from_now)).replace(microsecond=0)
    body = {"kind": "special_entry", "title_en": "₹300 Special Entry Darshan for March 2027", "for_month": "2027-03-15",
            "opens_at": at.isoformat(), "source": SRC} | kw
    r = client.post("/api/admin/ttd-releases", headers=editor, json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_drafts_until_published_and_same_in_every_town(client, editor):
    r = _add(client, editor, 48)
    assert r["status"] == "draft" and r["for_month"] == "2027-03-01"
    assert client.get("/api/tirumala").json()["releases"] == []
    client.post(f"/api/admin/ttd-releases/{r['id']}/status/published", headers=editor)
    pub = client.get("/api/tirumala").json()
    assert [x["title_en"] for x in pub["releases"]] == [r["title_en"]] and "status" not in pub["releases"][0]
    assert pub["official"] == "https://ttdevasthanams.ap.gov.in"
    assert len(client.get("/api/tirumala", headers={"X-Location": "bengaluru"}).json()["releases"]) == 1
    # long past openings drop off the page
    old = _add(client, editor, -24)
    client.post(f"/api/admin/ttd-releases/{old['id']}/status/published", headers=editor)
    assert len(client.get("/api/tirumala").json()["releases"]) == 1
    assert client.post("/api/admin/ttd-releases", headers=editor, json={"kind": "darshan", "title_en": "x" * 6,
                       "opens_at": svc.local_now().isoformat(), "source": SRC}).status_code == 422


def test_guide_checked(client, editor):
    assert client.get("/api/tirumala").json()["guide_checked"] is None
    client.post("/api/admin/tirumala/checked", headers=editor)
    assert client.get("/api/tirumala").json()["guide_checked"] == svc.local_today().isoformat()


def test_evening_before_alert_once_per_town(client, editor, db, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, url="/", tag=None, area_id=None:
                        sent.append((locations.here().slug, topic, title["en"], url)))
    soon, later, draft = _add(client, editor, 10), _add(client, editor, 40), _add(client, editor, 5)
    for r in (soon, later):
        client.post(f"/api/admin/ttd-releases/{r['id']}/status/published", headers=editor)
    assert tirumala.remind_due(db) == 1
    assert tirumala.remind_due(db) == 0  # never twice
    with locations.using("bengaluru"):
        assert tirumala.remind_due(db) == 1  # each town has its own subscribers
    assert [(s[0], s[1], s[3]) for s in sent] == [("pattikonda", "tirumala", "/tirumala"), ("bengaluru", "tirumala", "/tirumala")]
    assert sent[0][2].startswith("🛕 TTD booking opens")
    assert draft["id"] not in [r.id for r in tirumala.due(db, svc.local_now())]


def test_news_section_and_alert_topic(client, db):
    feeds = db.query(NewsFeed).execution_options(all_locations=True).filter(NewsFeed.section == "tirumala").all()
    assert {f.url for f in feeds} >= {"https://news.tirumala.org/feed/"}
    assert client.get("/api/news?section=tirumala").status_code == 200
    assert "tirumala" in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]
