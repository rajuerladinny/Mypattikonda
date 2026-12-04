"""Weekly digest: built from published content only, edited and published by editors, per town."""

from datetime import date, timedelta

from app import services as svc
from app.routers.digest import week_of


def _monday() -> date:
    return week_of(svc.local_today())


def test_week_of():
    assert week_of(date(2026, 12, 2)) == date(2026, 11, 30)  # Wednesday: this week
    assert week_of(date(2026, 12, 5)) == date(2026, 12, 7)  # Saturday: next week
    assert week_of(date(2026, 12, 7)) == date(2026, 12, 7)


def test_draft_uses_published_items_of_the_week(client, editor):
    wk = _monday()
    day = wk + timedelta(days=2)
    holiday = f"{day.isoformat()} | Test Jayanti | టెస్ట్ జయంతి | public"
    client.post("/api/admin/holidays/import", headers=editor, json={"lines": holiday, "source": "G.O. test"})
    ev = client.post("/api/admin/events", headers=editor, json={
        "title_en": "Digest test fair", "title_te": "టెస్ట్ జాతర", "venue": "Market yard",
        "starts_at": f"{(wk + timedelta(days=3)).isoformat()}T10:00:00+05:30"}).json()
    hidden = client.post("/api/admin/events", headers=editor, json={
        "title_en": "Draft only event", "starts_at": f"{(wk + timedelta(days=3)).isoformat()}T11:00:00+05:30"}).json()
    client.post(f"/api/admin/events/{ev['id']}/status/published", headers=editor)
    r = client.get("/api/admin/digest", headers=editor).json()
    assert r["week_start"] == wk.isoformat() and r["saved"] is None
    en, te = r["draft"]["text_en"], r["draft"]["text_te"]
    assert "This week in Pattikonda" in en and "Digest test fair" in en and "Market yard" in en
    assert "టెస్ట్ జాతర" in te and "ఈ వారం" in te
    assert "Draft only event" not in en and hidden["id"]
    assert "Test Jayanti" not in en  # holiday still a draft
    client.post(f"/api/admin/holidays/publish-year/{day.year}", headers=editor)
    en = client.get("/api/admin/digest", headers=editor).json()["draft"]["text_en"]
    assert "Test Jayanti" in en and en.rstrip().endswith("/this-week")


def test_save_publish_and_public_page(client, editor):
    assert client.get("/api/this-week").json() == {"digest": None, "weeks": []}
    wk = "2030-01-07"  # a Monday
    assert client.put("/api/admin/digest/2030-01-08", headers=editor, json={"text_en": "Not a Monday at all"}).status_code == 422
    assert client.post(f"/api/admin/digest/{wk}/status/published", headers=editor).status_code == 404
    d = client.put(f"/api/admin/digest/{wk}", headers=editor, json={"text_en": "📰 This week: fair on Thursday", "text_te": "ఈ వారం"}).json()
    assert d["status"] == "draft"
    assert client.get("/api/this-week").json()["digest"] is None
    client.post(f"/api/admin/digest/{wk}/status/published", headers=editor)
    pub = client.get("/api/this-week").json()
    assert pub["digest"]["text_en"] == "📰 This week: fair on Thursday" and pub["weeks"] == [wk]
    assert pub["digest"]["published_at"]
    # Editing keeps it published; the saved text comes back to the editor.
    client.put(f"/api/admin/digest/{wk}", headers=editor, json={"text_en": "📰 This week: fair moved to Friday"})
    assert client.get("/api/this-week", params={"week": wk}).json()["digest"]["text_en"].endswith("Friday")
    assert client.get("/api/admin/digest", headers=editor, params={"week": wk}).json()["saved"]["text_te"] is None
    assert client.get("/api/this-week", params={"week": "2030-01-14"}).status_code == 404
    # Other towns don't see it; the public can't edit.
    assert client.get("/api/this-week", headers={"X-Location": "adoni"}).json()["digest"] is None
    assert client.put(f"/api/admin/digest/{wk}", json={"text_en": "hacked digest text"}).status_code in (401, 403)


def test_kannada_town_gets_kannada_draft(client, editor):
    r = client.get("/api/admin/digest", headers={**editor, "X-Location": "bengaluru"}).json()
    assert "ಈ ವಾರ" in r["draft"]["text_te"] and "This week in Bengaluru" in r["draft"]["text_en"]
