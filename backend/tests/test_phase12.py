import json
import re
from datetime import timedelta

from app import services as svc
from tests.sitemaps import whole_sitemap


# ---------- roles & users ----------

def test_roles(client, editor, writer):
    assert client.get("/api/admin/users", headers=writer).status_code == 403
    r = client.post("/api/admin/users", headers=editor,
                    json={"email": "New@Example.com", "name": "New", "password": "a-long-password", "role": "editor"})
    assert r.status_code == 201 and r.json()["email"] == "new@example.com"
    assert client.post("/api/admin/login", json={"email": "new@example.com", "password": "a-long-password"}).json()["role"] == "editor"
    me = client.get("/api/admin/me", headers=editor).json()
    assert client.patch(f"/api/admin/users/{me['id']}", headers=editor, json={"is_active": False}).status_code == 409


# ---------- activity log & undo ----------

def test_activity_log_and_undo(client, editor, writer):
    body = {"slug": "demo", "category_slug": "clothing", "name_en": "Changed Name", "is_fictional": True}
    assert client.put("/api/admin/places/demo", headers=writer, json=body).status_code == 200
    log = client.get("/api/admin/activity", headers=writer).json()
    change = next(a for a in log if a["entity"] == "places" and a["action"] == "update")
    assert change["user_name"] == "Writer"
    assert change["before"]["name_en"] == "Malli Sarees and Dress Materials" and change["after"]["name_en"] == "Changed Name"
    # Only admins can undo.
    assert client.post(f"/api/admin/activity/{change['id']}/undo", headers=writer).status_code == 403
    assert client.post(f"/api/admin/activity/{change['id']}/undo", headers=editor).status_code == 200
    assert client.get("/api/places/demo").json()["name_en"] == "Malli Sarees and Dress Materials"
    assert client.post(f"/api/admin/activity/{change['id']}/undo", headers=editor).status_code == 409


def test_undo_refuses_when_edited_again(client, editor):
    base = {"slug": "demo", "category_slug": "clothing", "is_fictional": True}
    client.put("/api/admin/places/demo", headers=editor, json={**base, "name_en": "First"})
    first = client.get("/api/admin/activity", headers=editor).json()[0]
    client.put("/api/admin/places/demo", headers=editor, json={**base, "name_en": "Second"})
    r = client.post(f"/api/admin/activity/{first['id']}/undo", headers=editor)
    assert r.status_code == 409 and "edited again" in r.json()["detail"]


def test_undo_create(client, editor):
    r = client.post("/api/admin/categories", headers=editor, json={"slug": "temp-cat", "group": "shops", "name_en": "Temp"})
    assert r.status_code == 201
    created = next(a for a in client.get("/api/admin/activity", headers=editor).json() if a["action"] == "create")
    assert created["entity"] == "categories" and created["label"] == "Temp"
    client.post(f"/api/admin/activity/{created['id']}/undo", headers=editor)
    assert "temp-cat" not in [c["slug"] for c in client.get("/api/admin/categories", headers=editor).json()]


def test_public_actions_not_logged(client, editor):
    client.post("/api/submissions", json={"kind": "other", "message": "Hello editors, a message."})
    assert client.get("/api/admin/activity", headers=editor).json() == []


# ---------- rate limits & headers ----------

def test_rate_limit_on_submissions(client):
    body = {"kind": "other", "message": "A message long enough."}
    codes = [client.post("/api/submissions", json=body).status_code for _ in range(11)]
    assert codes[:10] == [201] * 10 and codes[10] == 429


def test_login_rate_limit(client):
    codes = [client.post("/api/admin/login", json={"email": "x@y.z", "password": "bad"}).status_code for _ in range(11)]
    assert codes[-1] == 429


def test_security_headers(client):
    h = client.get("/api/health").headers
    assert h["x-content-type-options"] == "nosniff" and h["x-frame-options"] == "DENY"


# ---------- statistics ----------

def test_page_views_and_searches(client, editor):
    for path in ["/shops", "/shops/", "/shops?x=1", "/admin", "/not-a-page"]:
        assert client.post("/api/stats/view", json={"path": path}).status_code == 204
    client.post("/api/stats/view", json={"path": "/"}, headers={"User-Agent": "Googlebot/2.1"})
    client.get("/api/places", params={"q": "Pharmacy near bus stand"})
    client.get("/api/places", params={"q": "pharmacy near bus stand"})
    client.get("/api/places", params={"q": "main bus stand"})
    stats = client.get("/api/admin/stats", headers=editor).json()
    assert stats["total_views"] == 3 and stats["top_pages"] == [{"key": "/shops", "count": 3}]
    assert {"query": "pharmacy near bus stand", "searches": 2, "results": 0} in stats["no_result_searches"]
    assert all(r["query"] != "main bus stand" for r in stats["no_result_searches"])


# ---------- SEO ----------

def test_robots_and_sitemap(client):
    assert "Disallow: /admin" in client.get("/robots.txt").text
    xml = whole_sitemap(client)
    assert "<loc>http://localhost:8000/learn/what-is-ai</loc>" in xml
    assert "/shops/demo" not in xml and "lakshmi-theatre" not in xml  # fictional demo and drafts excluded


def test_jsonld_for_real_place_only(client, editor, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html><head><title>x</title></head><body></body></html>")
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    client.put("/api/admin/places/lakshmi-theatre", headers=editor, json={
        "slug": "lakshmi-theatre", "category_slug": "cinemas", "name_en": "Lakshmi Theatre", "name_te": "లక్ష్మి థియేటర్",
        "latitude": 15.4, "longitude": 77.52, "phone": "08520000000", "opening_hours_spec": "Daily 10:00-23:00"})
    client.post("/api/admin/places/lakshmi-theatre/status/published", headers=editor)
    page = client.get("/cinemas/lakshmi-theatre").text
    data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page).group(1))
    assert data["@type"] == "MovieTheater" and data["geo"]["latitude"] == 15.4
    assert data["openingHoursSpecification"][0]["opens"] == "10:00"
    demo = client.get("/shops/demo").text
    assert '"@type": "Store"' not in demo and '"@type": "LocalBusiness"' not in demo  # fictional demo gets no business data
    assert 'name="robots" content="noindex' in demo
    assert '"@type": "WebSite"' in client.get("/").text


# ---------- near me ----------

def test_near_me_sorts_by_distance(client, editor):
    for slug, lat in [("pattikonda-tomato-market", 15.41), ("lakshmi-theatre", 15.40)]:
        p = client.get(f"/api/admin/places/{slug}", headers=editor).json()["public"]
        client.put(f"/api/admin/places/{slug}", headers=editor, json={
            "slug": slug, "category_slug": p["category"]["slug"], "name_en": p["name_en"], "latitude": lat, "longitude": 77.52})
        client.post(f"/api/admin/places/{slug}/status/published", headers=editor)
    r = client.get("/api/places", params={"near_lat": 15.401, "near_lng": 77.52}).json()
    assert [p["slug"] for p in r["items"]][:2] == ["lakshmi-theatre", "pattikonda-tomato-market"]
    dists = [p["distance_km"] for p in r["items"]]
    assert dists == sorted(dists)
    assert client.get("/api/places", params={"mapped": True, "group": "landmarks"}).json()["total"] == 1


# ---------- essential numbers ----------

def test_essential_numbers(client, editor):
    nums = client.get("/api/essential-numbers").json()
    assert nums[0]["number"] == "112" and all(n["is_emergency"] for n in nums[:4])
    r = client.post("/api/admin/essential-numbers", headers=editor,
                    json={"label_en": "Area hospital", "number": "08520 000000", "scope": "local"})
    assert r.status_code == 201
    assert "08520 000000" not in [n["number"] for n in client.get("/api/essential-numbers").json()]
    client.post(f"/api/admin/essential-numbers/{r.json()['id']}/status/published", headers=editor)
    assert "08520 000000" in [n["number"] for n in client.get("/api/essential-numbers").json()]
    assert client.post("/api/admin/essential-numbers", headers=editor,
                       json={"label_en": "Bad", "number": "call me"}).status_code == 422


# ---------- notices ----------

def test_notices_current_upcoming_and_expiry(client, editor):
    now = svc.local_now()
    def make(start, end, title):
        r = client.post("/api/admin/notices", headers=editor, json={
            "kind": "power", "title_en": title, "starts_at": start.isoformat(), "ends_at": end.isoformat() if end else None})
        assert r.status_code == 201, r.text
        client.post(f"/api/admin/notices/{r.json()['id']}/status/published", headers=editor)
    make(now - timedelta(hours=1), now + timedelta(hours=2), "Now")
    make(now + timedelta(days=1), now + timedelta(days=1, hours=4), "Tomorrow")
    make(now - timedelta(days=2), now - timedelta(days=1), "Ended")
    make(now + timedelta(days=30), None, "Far future")
    n = client.get("/api/notices").json()
    assert [x["title_en"] for x in n["current"]] == ["Now"]
    assert [x["title_en"] for x in n["upcoming"]] == ["Tomorrow"]
    assert client.post("/api/admin/notices", headers=editor, json={
        "title_en": "Backwards", "starts_at": now.isoformat(), "ends_at": (now - timedelta(hours=1)).isoformat()}).status_code == 422


# ---------- events ----------

def test_weekly_and_one_off_events(client, editor):
    now = svc.local_now()
    weekly = client.post("/api/admin/events", headers=editor, json={
        "kind": "market", "title_en": "Weekly market", "weekly_weekday": (now.weekday() + 1) % 7,
        "starts_at": (now - timedelta(days=30)).replace(hour=8, minute=0).isoformat()}).json()
    once = client.post("/api/admin/events", headers=editor, json={
        "kind": "sports", "title_en": "Final", "place_slug": "demo",
        "starts_at": (now + timedelta(days=3)).isoformat()}).json()
    past = client.post("/api/admin/events", headers=editor, json={
        "title_en": "Old fair", "starts_at": (now - timedelta(days=10)).isoformat()}).json()
    for e in (weekly, once, past):
        client.post(f"/api/admin/events/{e['id']}/status/published", headers=editor)
    occ = client.get("/api/events", params={"days": 28}).json()
    markets = [o for o in occ if o["title_en"] == "Weekly market"]
    assert len(markets) == 4 and all(o["weekly"] for o in markets)
    assert [o["title_en"] for o in occ].count("Final") == 1 and "Old fair" not in [o["title_en"] for o in occ]
    assert next(o for o in occ if o["title_en"] == "Final")["place_path"] == "/shops/demo"
    assert occ == sorted(occ, key=lambda o: o["starts_at"])


# ---------- jobs ----------

def test_jobs_need_approval_and_expire(client, editor, monkeypatch):
    job = {"title": "Shop helper", "employer": "Test Stores", "description": "Help at the counter, 9am to 6pm daily.",
           "contact_phone": "9000000000", "days_open": 10}
    ref = client.post("/api/jobs", json=job).json()["reference"]
    assert ref.startswith("JOB-") and client.get("/api/jobs").json() == []
    admin_job = next(j for j in client.get("/api/admin/jobs", headers=editor).json() if j["reference"] == ref)
    client.post(f"/api/admin/jobs/{admin_job['id']}/status/published", headers=editor)
    assert [j["title"] for j in client.get("/api/jobs").json()] == ["Shop helper"]
    later = svc.local_today() + timedelta(days=11)
    monkeypatch.setattr(svc, "local_today", lambda: later)
    assert client.get("/api/jobs").json() == []
    assert client.post("/api/jobs", json={**job, "contact_phone": "not a phone"}).status_code == 422
