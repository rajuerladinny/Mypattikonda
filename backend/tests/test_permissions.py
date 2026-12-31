"""Who may do what: every address of the API, every role, and one town's editor against another town's data."""

import re

from sqlalchemy import delete, event, select, update

from app import locations, services as svc
from app.auth import hash_password
from app.db import Base, LocationScoped, engine
from app.models import AdminUser, AuditLog, Category, Deadline, Guide, Holiday, MarketPrice, Scheme, Submission, Town, TtdRelease
from app.towns import TOWN_EDITOR_PATHS
from tests.access import LIST, level, listing, routes

ADONI = {"X-Location": "adoni"}


def test_every_address_has_a_reviewed_access_level():
    """If this fails you added or changed an address. Check who may use it, then run `python -m tests.access`."""
    assert listing().splitlines() == LIST.read_text().splitlines()


def test_every_admin_address_needs_an_editor():
    open_ = {r.path for r in routes() if "/admin" in r.path and level(r).startswith(("public", "key"))}
    assert open_ == {"/api/admin/login", "/api/admin/login/two-step"}


def _token(client, email):
    return {"Authorization": f"Bearer {client.post('/api/admin/login', json={'email': email, 'password': 'pw'}).json()['token']}"}


def test_each_role_is_refused_where_it_should_be(client, writer, db):
    """Really calls all the admin addresses: signed out, as another town's editor, as a village's editor, as an editor."""
    area = Town(slug="test-village", name_en="Test village", name_te="గ్రామం", status="published")
    db.add(area)
    db.flush()
    db.add(AdminUser(email="village@example.com", name="V", password_hash=hash_password("pw"), role="town", town_id=area.id,
                     location_id=locations.default().id))
    db.commit()
    village = _token(client, "village@example.com")
    checked = 0
    for r in routes():
        need = level(r)
        if need not in ("admin", "editor"):
            continue
        path = re.sub(r"{[^}]*}", "1", r.path)
        for method in r.methods - {"HEAD"}:
            def status(headers):
                return client.request(method, path, headers=headers).status_code  # noqa: B023
            assert status({}) == 401, (method, path)
            assert status({**writer, **ADONI}) == 403, (method, path)
            if not TOWN_EDITOR_PATHS.match(path):
                assert status(village) == 403, (method, path)
            if need == "admin":
                assert status(writer) == 403, (method, path)
            checked += 1
    assert checked > 300


# Tables that belong to no single town. Changing what other towns see needs an admin (see auth.check_shared).
SHARED = {"locations", "admin_users", "audit_log", "site_settings", "categories", "market_imports", "market_prices", "price_alerts", "news_feeds",
          "health_days", "search_reads", "told_bing", "news_items", "schemes", "holidays", "guides", "deadlines", "ttd_releases", "ttd_fees", "ttd_pages"}


def test_every_table_belongs_to_a_town_or_is_known_to_be_shared():
    models = [m.class_ for m in Base.registry.mappers]
    assert {m.__tablename__ for m in models if not issubclass(m, LocationScoped)} == SHARED


def test_reads_changes_and_deletes_stay_in_the_current_town(db):
    """Every town-owned table, through the database itself: each statement carries the current town."""
    sent = []

    def note(conn, cursor, statement, parameters, context, many):
        sent.append((statement, parameters))
    models = [m.class_ for m in Base.registry.mappers if issubclass(m.class_, LocationScoped)]
    assert len(models) > 90
    event.listen(engine, "before_cursor_execute", note)
    try:
        with locations.using("adoni"):
            here = locations.here().id
            for model in models:
                keys = model.__mapper__.primary_key
                nobody = tuple("-" if k.type.python_type is str else -1 for k in keys)
                sent.clear()
                db.execute(select(model).limit(1))
                db.get(model, nobody if len(nobody) > 1 else nobody[0])
                db.execute(update(model).where(keys[0].is_(None)).values(location_id=here), execution_options={"synchronize_session": False})
                db.execute(delete(model).where(keys[0].is_(None)), execution_options={"synchronize_session": False})
                table = model.__tablename__
                mine = [(q, p) for q, p in sent if q.split()[0] != "SELECT" or f"FROM {table}" in q.replace("\n", " ")]
                assert [q.split()[0] for q, _ in mine] == ["SELECT", "SELECT", "UPDATE", "DELETE"], table
                for q, p in mine:
                    assert f"{table}.location_id = " in q.split("WHERE", 1)[1], q
                    assert here in p.values(), q
    finally:
        event.remove(engine, "before_cursor_execute", note)
        db.rollback()


def test_only_an_admin_changes_what_other_towns_show(client, editor, writer, db):
    today = svc.local_today()
    state = locations.default().state
    shared = {
        "categories": db.scalar(select(Category).where(Category.status == "published")),
        "schemes": Scheme(slug="s1", name_en="S", level="state", topic="farmers", benefit_en="x", who_en="x", how_en="x", official_url="https://x.gov.in",
                          checked_on=today, status="published", state=state),
        "guides": Guide(slug="g1", icon="x", title_en="G", summary_en="x", where_en="x", checked_on=today, status="published", state=state),
        "holidays": Holiday(day=today, name_en="H", kind="public", source="GO 1", status="published", state=state),
        "deadlines": Deadline(kind="exam", title_en="D", last_day=today, source_url="https://x.gov.in/a", status="published", state=state),
        "ttd-releases": TtdRelease(kind="seva", title_en="T", source="TTD", opens_at=svc.local_now(), status="published"),
    }
    db.add_all(list(shared.values()))
    db.commit()
    for name, row in shared.items():
        at = f"/api/admin/{name}/{row.slug if name == 'categories' else row.id}"
        r = client.post(f"{at}/status/archived", headers=writer)
        assert r.status_code == 403 and "Other towns" in r.json()["detail"], name
        if name not in ("categories", "schemes", "guides"):
            assert client.delete(at, headers=writer).status_code == 403, name
        assert client.post(f"{at}/status/draft", headers=editor).status_code == 200, name
        if name not in ("categories", "schemes", "guides"):
            assert client.delete(at, headers=writer).status_code == 204, name  # a draft is still theirs to remove


def test_an_editor_cannot_rename_a_live_category_but_can_correct_a_draft(client, editor, writer):
    new = {"slug": "tailors", "group": "shops", "name_en": "Tailors", "name_te": "దర్జీలు"}
    assert client.post("/api/admin/categories", headers=writer, json=new).status_code == 201
    assert client.put("/api/admin/categories/tailors", headers=writer, json={**new, "name_en": "Tailoring"}).status_code == 200
    assert client.post("/api/admin/categories/tailors/status/published", headers=writer).status_code == 403
    assert client.post("/api/admin/categories/tailors/status/published", headers=editor).status_code == 200
    assert client.put("/api/admin/categories/tailors", headers=writer, json=new).status_code == 403
    assert client.put("/api/admin/categories/tailors", headers=editor, json=new).status_code == 200


def test_an_editor_keeps_only_their_own_markets_prices(client, editor, writer, db):
    at = f"/api/admin/market-prices/{svc.local_today()}"
    price = {"commodity": "tomato", "min_rupees": 10, "max_rupees": 20, "source": "Market yard"}
    assert client.put(at, headers=writer, json={**price, "market": "Pattikonda"}).status_code == 200
    assert client.put(at, headers=writer, json={**price, "market": "Bangalore"}).status_code == 403
    assert client.put(at, headers=editor, json={**price, "market": "Bangalore"}).status_code == 200
    assert client.delete(at + "?market=Bangalore", headers=writer).status_code == 403
    db.execute(delete(MarketPrice))
    db.commit()
    csv = ("State,District,Market,Commodity,Variety,Grade,Arrival_Date,Min_x0020_Price,Max_x0020_Price,Modal_x0020_Price\n"
           "Andhra Pradesh,Kurnool,Pattikonda,Tomato,Local,FAQ,16/09/2026,1000,2000,1500\n"
           "Karnataka,Bangalore,Bangalore,Tomato,Local,FAQ,16/09/2026,1000,2000,1500\n")
    send = lambda who: client.post("/api/admin/market-prices/import", headers=who, files={"file": ("p.csv", csv, "text/csv")})  # noqa: E731
    assert send(writer).json()["markets"] == ["Pattikonda"]
    assert set(db.scalars(select(MarketPrice.market))) == {"Pattikonda"}
    assert send(editor).json()["markets"] == ["Bangalore", "Pattikonda"]


def test_the_activity_log_shows_an_editor_their_own_town_only(client, editor, writer, db):
    with locations.using("adoni"):
        db.add(Submission(reference="ADONI-1", kind="correction", message="a resident's words", reply_contact="9876500000", status="new"))
        db.commit()
    assert client.patch("/api/admin/submissions/ADONI-1", headers={**editor, **ADONI}, json={"status": "resolved"}).status_code == 200
    client.put("/api/admin/places/demo", headers=writer, json={"slug": "demo", "category_slug": "clothing", "name_en": "Demo 2"})
    entries = lambda who: {a["entity"] for a in client.get("/api/admin/activity", headers=who).json()}  # noqa: E731
    assert "submissions" in entries(editor)
    assert "submissions" not in entries(writer) and "places" in entries(writer)
    db.execute(update(AuditLog).values(location_id=None))  # rows from before the town was recorded
    db.commit()
    assert not entries(writer) and "submissions" in entries(editor)


def test_an_admin_can_list_what_one_account_did(client, editor, writer, db):
    client.put("/api/admin/places/demo", headers=writer, json={"slug": "demo", "category_slug": "clothing", "name_en": "Demo 2"})
    me = lambda who: client.get("/api/admin/me", headers=who).json()["id"]  # noqa: E731
    theirs = client.get(f"/api/admin/activity?user_id={me(writer)}", headers=editor).json()
    assert [a["entity"] for a in theirs] == ["places"]
    assert client.get(f"/api/admin/activity?user_id={me(editor)}", headers=editor).json() == []


def test_one_associations_link_cannot_touch_another(client, editor):
    from tests.test_societies import BLR, _approve, _join, _post
    _join(client)
    sid, mine = _approve(client, editor)
    client.post("/api/society/space", json={"enabled": True}, headers=mine)
    client.post(f"/api/societies/{sid}/join-space", json={"name": "Asha", "phone": "9845011111"}, headers=BLR)
    member = client.get("/api/society/members", headers=mine).json()["members"][0]["id"]
    notice = _post(client, mine).json()["id"]
    _join(client, name="Second Residents' Association", phone="9876500000")
    other = next(s for s in client.get("/api/admin/societies", headers={**editor, **BLR}).json() if s["id"] != sid)
    link = client.post(f"/api/admin/societies/{other['id']}/approve", headers={**editor, **BLR}).json()["link"]
    theirs = {**BLR, "X-Society-Key": link.split("#", 1)[1]}
    client.post("/api/society/space", json={"enabled": True}, headers=theirs)
    assert client.get("/api/society/members", headers=theirs).json()["members"] == []
    assert client.post(f"/api/society/members/{member}/approve", headers=theirs).status_code == 404
    assert client.delete(f"/api/society/members/{member}", headers=theirs).status_code == 404
    assert client.delete(f"/api/society/notices/{notice}", headers=theirs).status_code == 404
    assert client.delete(f"/api/society/notices/{notice}", headers=mine).status_code == 204
