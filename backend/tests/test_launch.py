"""Launch pack: section counts, grievance contact, report a post, browser errors, editors' Today list."""

from datetime import timedelta

from app.models import Classified, Job
from app.services import local_now, local_today
from tests.sitemaps import whole_sitemap


def _post(db, **kw):
    c = Classified(kind="sell", title="Bike for sale", description="Good bike, papers ready.", contact_name="R",
                   contact_phone="9000000000", expires_on=local_today() + timedelta(days=9), reference=kw.pop("ref", "BRD-1"),
                   manage_hash="x", status="published", published_at=local_now(), **kw)
    db.add(c)
    db.commit()
    return c


def test_sections_count_only_public_content(client):
    s = client.get("/api/sections").json()
    assert s["schemes"] if "schemes" in s else True
    assert s["buses"] >= 4 and s["bus_times"] == 0 and s["jobs"] == 0 and s["visit"] > 0


def test_grievance_contact_admin_only(client, editor, writer):
    assert client.get("/api/site/contact").json() is None
    body = {"name": "Ravi", "email": "help@pattikonda.in", "phone": "9000000000"}
    assert client.put("/api/admin/site/contact", headers=writer, json=body).status_code == 403
    assert client.put("/api/admin/site/contact", headers=editor, json={**body, "email": "nope"}).status_code == 422
    assert client.put("/api/admin/site/contact", headers=editor, json=body).status_code == 200
    assert client.get("/api/site/contact").json()["email"] == "help@pattikonda.in"


def test_three_reports_hide_a_post_and_repeat_reports_count_once(client, editor, db, monkeypatch):
    c = _post(db)
    from app.routers import site
    ips = iter(["1.1.1.1", "1.1.1.1", "2.2.2.2", "3.3.3.3"])
    monkeypatch.setattr(site, "client_ip", lambda request: next(ips))
    body = {"kind": "board", "id": c.id, "reason": "scam", "detail": "Asked for advance payment"}
    assert client.post("/api/report", json=body).json()["hidden"] is False
    assert client.post("/api/report", json=body).json()["hidden"] is False  # same person again
    assert client.post("/api/report", json=body).json()["hidden"] is False
    assert client.post("/api/report", json=body).json()["hidden"] is True
    db.refresh(c)
    assert c.status == "draft" and "3 reports" in c.editor_note
    rows = client.get("/api/admin/reports", headers=editor).json()
    assert rows[0]["reports"] == 3 and rows[0]["reasons"] == ["scam"]
    assert client.post("/api/report", json=body).status_code == 404  # hidden now
    client.post(f"/api/admin/reports/board/{c.id}/resolve", headers=editor)
    assert client.get("/api/admin/reports", headers=editor).json() == []


def test_report_validation(client, db):
    j = Job(title="Helper", employer="Shop", description="Helper needed for the shop, daily wage.", contact_phone="9000000000",
            expires_on=local_today() + timedelta(days=5), reference="JOB-1", status="published", published_at=local_now())
    db.add(j)
    db.commit()
    assert client.post("/api/report", json={"kind": "job", "id": j.id, "reason": "spam"}).status_code == 422
    assert client.post("/api/report", json={"kind": "job", "id": j.id, "reason": "wrong"}).status_code == 201
    assert client.post("/api/report", json={"kind": "board", "id": 999, "reason": "scam"}).status_code == 404


def test_client_errors_and_health(client):
    assert client.post("/api/client-errors", json={"message": "TypeError: x is undefined", "path": "/buses"}).status_code == 204
    assert client.get("/api/health").json() == {"ok": True}


def test_today_checklist(client, editor, db):
    _post(db, ref="BRD-2")
    db.add(Classified(kind="lost", title="Lost goat", description="Brown goat near the tank.", contact_name="R",
                      contact_phone="9000000000", expires_on=local_today(), reference="BRD-3", manage_hash="x", status="draft"))
    db.commit()
    d = client.get("/api/admin/today", headers=editor).json()
    tasks = {t["key"]: t for t in d["tasks"]}
    assert tasks["price"]["done"] is False and tasks["board"]["count"] == 1
    assert d["health"]["database"] is True and set(d["week"]) >= {"views", "alert_phones"}
    assert client.get("/api/admin/today").status_code == 401


def test_visitors_new_and_returning_counted_without_ids(client, editor, db):
    for visit in ("new", "returning", "returning", None):
        body = {"path": "/buses"} | ({"visit": visit} if visit else {})
        assert client.post("/api/stats/view", json=body, headers={"User-Agent": "Mozilla/5.0"}).status_code == 204
    client.post("/api/stats/view", json={"path": "/", "visit": "new"}, headers={"User-Agent": "Googlebot"})  # bots ignored
    client.post("/api/stats/view", json={"path": "/owner", "visit": "new"}, headers={"User-Agent": "Mozilla/5.0"})  # counted as a visit only
    assert client.post("/api/stats/view", json={"path": "/", "visit": "maybe"}).status_code == 422
    w = client.get("/api/admin/weekly?weeks=2", headers=editor).json()["weeks"]
    assert len(w) == 2 and (w[0]["visitors"], w[0]["returning"], w[0]["new"]) == (4, 2, 2) and w[0]["views"] == 4
    assert w[1]["visitors"] == 0
    today = client.get("/api/admin/today", headers=editor).json()["week"]
    assert today["visitors"] == 4 and today["returning"] == 2
    assert client.get("/api/admin/weekly").status_code == 401


def test_demo_pages_for_each_kind_are_fictional_and_not_indexed(client):
    from app import seo
    from app.db import SessionLocal
    for path in ("/shops/demo-mobile-shop", "/shops/demo-kirana", "/shops/demo-restaurant", "/shops/demo-lodge", "/shops/demo-function-hall",
                 "/education/demo-school", "/education/demo-college"):
        slug = path.rsplit("/", 1)[1]
        d = client.get(f"/api/places/{slug}").json()
        assert d["is_fictional"] is True and d["offerings"], slug
        with SessionLocal() as db:
            page = seo.build(path, db, "en")
        assert page.found and page.noindex and page.description.startswith("Demo (fictional)")
    cats = {c["slug"] for c in client.get("/api/categories?group=shops").json()}
    assert {"restaurants", "hotels-lodges", "function-halls", "kirana", "mobile-shops"} <= cats
    assert "demo-restaurant" not in whole_sitemap(client)
