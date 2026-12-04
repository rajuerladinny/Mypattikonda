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


# ---------- fees tied to official pages ----------

PAGE = "https://tirumala.org/ArjithaSevas.aspx"
HTML_A = '<html><input name="__VIEWSTATE" value="abc"><script>var p="Rs 9";</script><td>Thomala Seva</td><td>Rs. 220</td><td>Special Entry ₹300</td></html>'
HTML_B = HTML_A.replace("Rs. 220", "Rs. 500")


def _fee(client, editor, **kw):
    body = {"category": "seva", "name_en": "Thomala Seva", "amount": 220, "unit_en": "per person", "source_url": PAGE} | kw
    return client.post("/api/admin/ttd-fees", headers=editor, json=body)


def test_read_page_ignores_scripts_and_view_state():
    amounts, h = tirumala.read_page(HTML_A)
    assert amounts == [220, 300]
    assert tirumala.read_page(HTML_A.replace("abc", "xyz"))[1] == h  # view state changes every load
    assert tirumala.read_page("Rs 1,500 and INR 25")[0] == [25, 1500]


def test_fee_must_come_from_an_official_page(client, editor):
    assert _fee(client, editor, source_url="https://example.com/ttd-fees").status_code == 422
    assert _fee(client, editor, source_url="http://tirumala.org/x").status_code == 422
    assert _fee(client, editor, source_url="https://news.tirumala.org/some-note/").status_code == 201


def test_fee_flagged_when_the_official_page_changes(client, editor, db):
    f = _fee(client, editor).json()
    assert f["status"] == "draft" and client.get("/api/tirumala").json()["fees"] == []
    pub = client.post(f"/api/admin/ttd-fees/{f['id']}/status/published", headers=editor).json()
    assert pub["verified_at"] == svc.local_today().isoformat()
    pages = {PAGE: HTML_A}
    assert tirumala.check_pages(db, get=lambda u: pages[u]) == {"pages": 1, "changed": 0}
    fee = client.get("/api/tirumala").json()["fees"][0]
    assert (fee["amount"], fee["check"], fee["source_url"]) == (220, None, PAGE)
    assert tirumala.check_pages(db, get=lambda u: pages[u])["changed"] == 0  # same prices, nothing flagged
    pages[PAGE] = HTML_B  # TTD changed a price
    assert tirumala.check_pages(db, get=lambda u: pages[u])["changed"] == 1
    db.expire_all()
    assert client.get("/api/tirumala").json()["fees"][0]["check"] == "page_changed"
    # the editor fixes the amount and confirms it
    client.put(f"/api/admin/ttd-fees/{f['id']}", headers=editor, json={"category": "seva", "name_en": "Thomala Seva", "amount": 500, "source_url": PAGE})
    client.post(f"/api/admin/ttd-fees/{f['id']}/checked", headers=editor)
    fee = client.get("/api/tirumala").json()["fees"][0]
    assert (fee["amount"], fee["check"]) == (500, None)


def test_amount_missing_from_page_and_fetch_errors(client, editor, db):
    f = _fee(client, editor, amount=999).json()
    client.post(f"/api/admin/ttd-fees/{f['id']}/status/published", headers=editor)
    tirumala.check_pages(db, get=lambda u: HTML_A)
    assert client.get("/api/tirumala").json()["fees"][0]["check"] == "not_on_page"

    def down(u):
        raise RuntimeError("connection refused")
    tirumala.check_pages(db, get=down)
    row = client.get("/api/admin/ttd-fees", headers=editor).json()[0]
    assert row["page"]["error"] == "connection refused" and row["page"]["amounts"] == [220, 300]  # keeps what it had
