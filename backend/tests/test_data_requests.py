"""Delete my data: nothing happens before the call, then everything under the number goes, in the right towns."""

import re

from sqlalchemy import select

from app import my_data, retention
from app.models import DataRequest
from app.security import lookup_hash, seal
from app.db import Base
from tests.test_retention_people import T, add, ago, day, ids, row

PHONE, OTHER = "9876543210", "9876543299"
ADONI = {"X-Location": "adoni"}


def ask(client, phone=PHONE, headers=None, **more):
    return client.post("/api/data-requests", json={"phone": phone, **more}, headers=headers or {})


def rid(db):
    return db.scalar(select(DataRequest.__table__.c.id).order_by(DataRequest.__table__.c.id.desc()).limit(1))


def fill(db, src: my_data.Source, phone: str, town: str) -> int:
    """A row that this source should find."""
    v: dict = {}
    if src.phone:
        v[src.phone] = f"+91 {phone[:5]} {phone[5:]}"  # as people type it
    if src.contact:
        v[src.contact] = f"Ravi, call {phone[:5]}-{phone[5:]}"
    if src.hashed:
        v[src.hashed] = lookup_hash(phone)
    if src.sealed:
        v[src.sealed] = seal(f"Ravi · {phone}")
    name = src.model.__tablename__
    if name == "service_bookings":
        v |= {"worker_id": add(db, "service_workers", town), "stars": 5 if src.clear else None, "day": day(next(slots))}
    if name == "place_claims":
        v |= {"status": "approved" if src.clear else "rejected"}
    if name in ("place_claims", "enquiries", "shop_reservations"):
        v["place_id"] = place(db, town)
    if name == "society_members":
        v["society_id"] = add(db, "societies", town, status="approved")
    if name == "blood_donors":
        v["blood_group"] = "O+"
    if name == "civic_issues":
        v |= {"kind": "garbage", "status": "published", "active_at": ago(1)}
    if name == "shop_reservations":
        v |= {"status": "requested"}
    if name == "timing_reports":
        v |= {"kind": "worship", "role": "priest"}
    if name == "enquiries":
        v |= {"status": "new"}
    if name == "places":
        return place(db, town, **v)
    return add(db, name, town, **v)


slots = iter(range(1, 500))


def place(db, town, **v):
    cat = db.scalar(select(T["categories"].c.id).limit(1))
    return add(db, "places", town, category_id=cat, status="published", **v)


def test_a_request_says_the_same_thing_whatever_we_hold(client, db):
    add(db, "classifieds", contact_phone=PHONE)
    a, b = ask(client), ask(client, OTHER)
    assert a.status_code == b.status_code == 201 and a.json() == b.json() == {"ok": True}
    assert len(ids(db, "classifieds")) == 1  # nothing is deleted before the call
    assert ask(client, "12345").status_code == 422
    assert ask(client, website="x").json() == {"ok": True} and len(ids(db, "data_requests")) == 2


def test_the_number_is_encrypted_and_a_second_request_adds_its_note(client, db):
    ask(client, "+91 98765 43210", note="Also my photo")
    assert ask(client, note="And question 12").json() == {"ok": True}
    r = row(db, "data_requests", rid(db))
    assert len(ids(db, "data_requests")) == 1 and r["note"] == "Also my photo\nAnd question 12"
    assert PHONE not in str(dict(r))


def test_everything_under_the_number_goes_and_nothing_else(client, db, editor):
    mine = [(s, fill(db, s, PHONE, "pattikonda")) for s in my_data.SOURCES]
    theirs = [(s, fill(db, s, OTHER, "pattikonda")) for s in my_data.SOURCES]
    before = {s.label: dict(row(db, s.model.__tablename__, i)) for s, i in theirs}
    ask(client)
    n = rid(db)
    seen = client.get(f"/api/admin/data-requests/{n}", headers=editor).json()
    assert seen["phone"] == PHONE and set(seen["found"]) == {s.label for s in my_data.SOURCES}
    assert client.post(f"/api/admin/data-requests/{n}/erase", headers=editor, json={"called": False}).status_code == 422
    r = client.post(f"/api/admin/data-requests/{n}/erase", headers=editor, json={"called": True})
    assert r.status_code == 200 and r.json()["status"] == "done", r.text
    for s, i in mine:
        table = s.model.__tablename__
        if s.clear:
            kept = row(db, table, i)
            assert {k: kept[k] for k in s.clear} == s.clear, s.label
        else:
            assert i not in ids(db, table), s.label
    db.expire_all()
    for s, i in theirs:
        assert dict(row(db, s.model.__tablename__, i)) == before[s.label], s.label
    kept = row(db, "data_requests", n)
    assert kept["phone_sealed"] == kept["phone_hash"] == "" and kept["note"] is None and kept["closed_on"] == day(0)
    assert kept["removed"]["Board posts"] == 1
    assert client.post(f"/api/admin/data-requests/{n}/erase", headers=editor, json={"called": True}).status_code == 409


def test_a_dealers_posts_go_with_the_dealer_and_photo_files_too(client, db, editor, monkeypatch):
    dropped = []
    monkeypatch.setattr("app.routers.community2._drop_photo", lambda key, variants: dropped.append(key))
    dealer = add(db, "property_dealers", phone=PHONE)
    add(db, "properties", dealer_id=dealer, contact_phone=OTHER, photos=[{"key": "plot.webp", "variants": []}])
    add(db, "greetings", contact_phone=PHONE, photo_key="wish.webp", photo_variants=[])
    sent = add(db, "photos", status="draft", storage_key="old.webp", is_static=False)
    add(db, "submissions", kind="photo", photo_id=sent, reply_contact=PHONE)
    ask(client)
    client.post(f"/api/admin/data-requests/{rid(db)}/erase", headers=editor, json={"called": True})
    assert sorted(dropped) == ["old.webp", "plot.webp", "wish.webp"]
    assert ids(db, "properties") == ids(db, "property_dealers") == set() and sent not in ids(db, "photos")


def test_the_activity_log_forgets_the_number(client, db, editor):
    post = add(db, "classifieds", contact_phone=PHONE)
    log = [add(db, "audit_log", action="update", entity="classifieds", entity_id=post, label="Lost phone", before={"title": "x"}, after={"title": "y"}),
           add(db, "audit_log", action="delete", entity="classifieds", entity_id=12345, label="Older post", before={"contact_phone": f"+91 {PHONE[:5]} {PHONE[5:]}"}, after=None)]
    other = add(db, "audit_log", action="delete", entity="classifieds", entity_id=12346, label="Other", before={"contact_phone": OTHER})
    ask(client)
    client.post(f"/api/admin/data-requests/{rid(db)}/erase", headers=editor, json={"called": True})
    for i in log:
        r = row(db, "audit_log", i)
        assert r["before"] is None and r["after"] is None and r["label"] is None and r["action"]
    assert row(db, "audit_log", other)["before"] == {"contact_phone": OTHER}


def test_an_editor_deletes_in_their_town_and_an_admin_finishes(client, db, editor, writer):
    here, there = add(db, "classifieds", contact_phone=PHONE), add(db, "classifieds", "adoni", contact_phone=PHONE)
    ask(client, headers=ADONI)
    ask(client)
    n = rid(db)
    seen = client.get("/api/admin/data-requests", headers=writer).json()
    assert [r["id"] for r in seen] == [n]  # Adoni's request is not theirs
    r = client.post(f"/api/admin/data-requests/{n}/erase", headers=writer, json={"called": True}).json()
    assert r["elsewhere"] is True and r["status"] == "open" and r["needs_admin"] is True and "adoni" not in str(r).lower()
    assert ids(db, "classifieds") == {there} and here not in ids(db, "classifieds")
    assert client.post(f"/api/admin/data-requests/{n}/close", headers=writer, json={"done": True}).status_code == 409
    assert client.get(f"/api/admin/data-requests/{n - 1}", headers=writer).status_code == 404
    assert len(client.get("/api/admin/data-requests", headers=editor).json()) == 2  # an admin sees every town
    r = client.post(f"/api/admin/data-requests/{n}/erase", headers=editor, json={"called": True}).json()
    assert r["status"] == "done" and ids(db, "classifieds") == set()
    assert {row(db, "data_requests", i)["status"] for i in ids(db, "data_requests")} == {"done"}  # Adoni's too


def test_a_shop_or_clinic_is_left_to_the_editor(client, db, editor):
    for s in my_data.BY_HAND:
        fill(db, s, PHONE, "pattikonda")
    ask(client)
    n = rid(db)
    seen = client.get(f"/api/admin/data-requests/{n}", headers=editor).json()
    assert {b["what"] for b in seen["by_hand"]} == {s.label for s in my_data.BY_HAND} and seen["found"] == {}
    assert client.post(f"/api/admin/data-requests/{n}/erase", headers=editor, json={"called": True}).json()["status"] == "open"
    assert client.post(f"/api/admin/data-requests/{n}/close", headers=editor, json={"done": True}).json()["status"] == "done"


def test_closing_without_deleting_keeps_the_posts_and_wipes_the_number(client, db, editor):
    post = add(db, "classifieds", contact_phone=PHONE)
    ask(client)
    n = rid(db)
    assert client.post(f"/api/admin/data-requests/{n}/close", headers=editor, json={"done": True}).status_code == 409
    assert client.post(f"/api/admin/data-requests/{n}/close", headers=editor, json={"done": False}).json()["status"] == "refused"
    assert ids(db, "classifieds") == {post} and row(db, "data_requests", n)["phone_sealed"] == ""
    assert ask(client).status_code == 201 and len(ids(db, "data_requests")) == 2  # they can ask again


def test_requests_wait_in_the_editors_day_and_go_after_180_days(client, db, editor):
    ask(client)
    tasks = client.get("/api/admin/today", headers=editor).json()["tasks"]
    assert next(t for t in tasks if t["key"] == "data-requests")["count"] == 1
    add(db, "data_requests", status="done", closed_on=day(181), phone_sealed="", phone_hash="")
    kept = add(db, "data_requests", status="done", closed_on=day(179), phone_sealed="", phone_hash="")
    retention.run(db)
    assert ids(db, "data_requests") == {kept, 1}


# Tables with a phone number that are not someone's own details, or that hold it only until something else goes.
NOT_SEARCHED = {"bank_branches": "a bank's number", "phone_tips": "a shop's number, sent without a name",
                "data_requests": "the request itself; wiped when it is closed"}


def test_every_table_with_a_phone_number_is_searched():
    searched = {s.model.__tablename__ for s in my_data.SOURCES + my_data.BY_HAND}
    holds = {t.name for t in Base.metadata.tables.values() if any(re.search(r"phone|whatsapp|contact(?!ed)|sealed", c.name) for c in t.c)}
    missing = holds - searched - set(NOT_SEARCHED)
    assert not missing, f"add these to app/my_data.py: {sorted(missing)}"


def test_the_page_has_its_own_title():
    from app import seo
    assert "delete-my-data" in seo.KN_PAGES and seo.page_text("delete-my-data")[0] == "Delete my data"
