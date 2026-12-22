"""app/retention_people.py: names, phone numbers and what people wrote go when their time is up, in every town."""

import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import Boolean, Date, DateTime, Integer, String, Text, insert, select, update

import app.models  # noqa: F401
from app import locations, retention
from app import services as svc
from app.db import Base
from app.models import AdminUser, Place
from app.retention_people import KEPT

T = Base.metadata.tables


def ago(days):
    return datetime.now(timezone.utc) - timedelta(days=days)


def day(days):
    return svc.local_today() - timedelta(days=days)


# Values the tables insist on.
FIXED = {"submissions": {"kind": "other"}, "classifieds": {"kind": "lost"}, "properties": {"deal": "sale", "kind": "plot", "poster_type": "owner"},
         "greetings": {"kind": "birthday"}, "local_news": {"category": "town"}, "missing_alerts": {"kind": "person"},
         "blood_requests": {"blood_group": "O+"}, "service_bookings": {"skill": "plumber", "slot": "08-11"},
         "place_claims": {"role": "owner"}, "questions": {"topic": "other"}, "notices": {"kind": "power"}, "insta_posts": {"kind": "p", "source": "resident"},
         "feedback": {"rating": 4, "wants": []}, "photos": {"kind": "place", "focal_x": 0.5, "focal_y": 0.5}}
STATUS = {"submissions": "new", "service_bookings": "requested", "place_claims": "pending", "societies": "pending", "society_members": "pending",
          "volunteer_applications": "new", "blood_requests": "new", "missing_alerts": "published"}
n = iter(range(1, 10_000))


def add(db, table, town="pattikonda", **values):
    """A row with every compulsory column filled in, so a test only names what matters to it."""
    t, row = T[table], {**FIXED.get(table, {}), **values}
    for c in t.c:
        if c.name in row or c.primary_key or c.nullable or c.server_default is not None and c.name not in ("created_at", "updated_at"):
            continue
        if c.name == "location_id":
            row[c.name] = locations.get(town).id
        elif c.name == "status":
            row[c.name] = STATUS.get(table, "published")
        elif isinstance(c.type, DateTime):
            row[c.name] = datetime.now(timezone.utc)
        elif isinstance(c.type, Date):
            row[c.name] = svc.local_today() + timedelta(days=5)
        elif isinstance(c.type, Boolean):
            row[c.name] = False
        elif isinstance(c.type, (String, Text)):
            row[c.name] = f"x{next(n)}"[:c.type.length or 20]
        elif isinstance(c.type, Integer) or "INT" in str(c.type):
            row[c.name] = 1
        else:
            row[c.name] = []
    rid = db.execute(insert(t).values(**row).returning(t.c.id)).scalar_one()
    db.commit()
    return rid


def ids(db, table):
    return set(db.scalars(select(T[table].c.id)))


def row(db, table, rid):
    return db.execute(select(T[table]).where(T[table].c.id == rid)).mappings().one()


CASES = [
    # table, limit in days, the row as it stands d days after its clock started
    ("submissions", 180, lambda d: {"status": "resolved", "reviewed_at": ago(d)}),
    ("submissions", 365, lambda d: {"status": "new", "created_at": ago(d)}),
    ("feedback", 180, lambda d: {"done": True, "done_on": day(d)}),
    ("feedback", 365, lambda d: {"created_at": ago(d)}),
    ("classifieds", 90, lambda d: {"expires_on": day(d)}),
    ("classifieds", 90, lambda d: {"status": "archived", "updated_at": ago(d)}),
    ("classifieds", 90, lambda d: {"resolved_at": ago(d)}),
    ("properties", 90, lambda d: {"expires_on": day(d)}),
    ("jobs", 90, lambda d: {"expires_on": day(d)}),
    ("greetings", 90, lambda d: {"expires_on": day(d)}),
    ("local_news", 90, lambda d: {"status": "archived", "updated_at": ago(d)}),
    ("memories", 90, lambda d: {"status": "archived", "updated_at": ago(d)}),
    ("questions", 90, lambda d: {"status": "archived", "updated_at": ago(d)}),
    ("missing_alerts", 30, lambda d: {"found_at": ago(d)}),
    ("missing_alerts", 30, lambda d: {"status": "archived", "updated_at": ago(d)}),
    ("missing_alerts", 30, lambda d: {"expires_on": day(d)}),
    ("missing_alerts", 365, lambda d: {"created_at": ago(d)}),
    ("blood_requests", 30, lambda d: {"created_at": ago(d), "needed_by": day(d - 1)}),
    ("volunteer_applications", 180, lambda d: {"status": "declined", "closed_on": day(d)}),
    ("volunteer_applications", 180, lambda d: {"created_at": ago(d)}),
    ("merchants", 180, lambda d: {"created_at": ago(d)}),
    ("societies", 90, lambda d: {"status": "suspended", "updated_at": ago(d)}),
    ("societies", 365, lambda d: {"status": "pending", "created_at": ago(d)}),
    ("service_workers", 90, lambda d: {"status": "archived", "updated_at": ago(d)}),
    ("service_workers", 365, lambda d: {"status": "draft", "created_at": ago(d)}),
    ("property_dealers", 90, lambda d: {"status": "archived", "updated_at": ago(d)}),
]


def test_a_row_goes_the_day_after_its_time_is_up_in_every_town(db):
    """All cases in one run of the clean-up, the way it happens on the site. The number in a failure is the case."""
    due, fresh = {}, {}
    for i, (table, limit, at) in enumerate(CASES):
        due[(i, table, add(db, table, **at(limit + 1)))] = due[(i, table, add(db, table, town="adoni", **at(limit + 1)))] = True
        fresh[(i, table, add(db, table, **at(limit - 1)))] = True
    retention.run(db)
    left = {table: ids(db, table) for table, _, _ in CASES}
    assert [c for c in due if c[2] in left[c[1]]] == []
    assert [c for c in fresh if c[2] not in left[c[1]]] == []


def test_active_things_are_not_touched(db):
    long_ago = {"created_at": ago(2000), "updated_at": ago(2000)}
    keep = {"classifieds": add(db, "classifieds", **long_ago), "properties": add(db, "properties", **long_ago),
            "questions": add(db, "questions", **long_ago), "societies": add(db, "societies", status="approved", **long_ago),
            "service_workers": add(db, "service_workers", **long_ago), "property_dealers": add(db, "property_dealers", **long_ago),
            "local_news": add(db, "local_news", **long_ago), "greetings": add(db, "greetings", **long_ago)}
    donor = add(db, "blood_donors", blood_group="O+", **long_ago)
    member = add(db, "society_members", society_id=keep["societies"], status="approved", created_at=ago(2000))
    retention.run(db)
    for table, rid in {**keep, "blood_donors": donor, "society_members": member}.items():
        assert rid in ids(db, table), table


def test_a_story_keeps_its_name_but_loses_the_private_number(db):
    for table, name in (("local_news", "reporter_name"), ("memories", "name")):
        changed = ago(95)
        old = add(db, table, contact_phone="9876543210", created_at=ago(91), updated_at=changed, **{name: "Lakshmi"})
        new = add(db, table, contact_phone="9876543211", created_at=ago(89))
        retention.run(db)
        assert row(db, table, old)["contact_phone"] == "" and row(db, table, old)[name] == "Lakshmi"
        assert row(db, table, old)["updated_at"] == changed  # clearing it isn't an edit
        assert row(db, table, new)["contact_phone"] == "9876543211"
    assert retention.run(db)["story-phones"] == 0  # done once


def test_contacts_on_notices_and_instagram_links_are_cleared_and_the_post_stays(db):
    a = add(db, "notices", reporter_contact="9876543210", updated_at=ago(181))
    b = add(db, "insta_posts", submitter_contact="9876543210", updated_at=ago(181))
    c = add(db, "notices", reporter_contact="9876543210", updated_at=ago(179))
    retention.run(db)
    assert row(db, "notices", a)["reporter_contact"] is None and row(db, "insta_posts", b)["submitter_contact"] is None
    assert row(db, "notices", c)["reporter_contact"] == "9876543210"


def test_a_booking_goes_and_a_review_stays_without_the_person(client, db):
    w = add(db, "service_workers", rating_sum=5, rating_count=1)
    who = {"worker_id": w, "name": "Ravi Kumar", "phone": "9876543210", "address": "12 Temple Street", "problem": "Tap leaks"}
    add(db, "service_bookings", day=day(91), status="done", **who)
    rated = add(db, "service_bookings", day=day(91), status="done", stars=5, review="Good work", reviewed_at=ago(90), **who)
    recent = add(db, "service_bookings", day=day(89), status="done", **who)
    retention.run(db)
    assert ids(db, "service_bookings") == {rated, recent}
    kept = row(db, "service_bookings", rated)
    assert (kept["name"], kept["phone"], kept["address"], kept["problem"], kept["resident_hash"]) == ("", "", None, "", "")
    assert row(db, "service_bookings", recent)["phone"] == "9876543210"
    page = client.get(f"/api/home-services/workers/{w}").json()
    assert page["reviews"][0]["review"] == "Good work" and page["reviews"][0]["name"] == ""


def test_claims_go_but_a_shop_keeps_its_checked_owner(client, db, editor):
    pid = db.scalar(select(Place.id).limit(1))
    add(db, "place_claims", place_id=pid, status="rejected", decided_at=ago(181))
    ok = add(db, "place_claims", place_id=pid, status="approved", decided_at=ago(181), name="Sita")
    new = add(db, "place_claims", place_id=pid, status="rejected", decided_at=ago(179))
    retention.run(db)
    assert ids(db, "place_claims") == {ok, new}
    assert row(db, "place_claims", ok)["name"] == "" and row(db, "place_claims", ok)["phone_sealed"] == ""
    assert client.get("/api/admin/claims?status=approved", headers=editor).json()[0]["phone"] == ""


def test_an_owners_details_go_only_once_the_shop_has_been_off_the_site(db):
    listed, off = db.scalars(select(Place).limit(2)).all()
    owner_a, owner_b = add(db, "merchants", created_at=ago(900)), add(db, "merchants", created_at=ago(900))
    p = Place.__table__
    db.execute(update(p).where(p.c.id == listed.id).values(owner_id=owner_a, status="published", updated_at=ago(900)))
    db.execute(update(p).where(p.c.id == off.id).values(owner_id=owner_b, status="archived", updated_at=ago(181)))
    db.commit()
    retention.run(db)
    assert ids(db, "merchants") == {owner_a}
    assert row(db, "places", off.id)["owner_id"] is None and row(db, "places", listed.id)["owner_id"] == owner_a


def test_a_removed_member_goes_after_90_days(db):
    s = add(db, "societies", status="approved")
    add(db, "society_members", society_id=s, status="removed", removed_on=day(91))
    new = add(db, "society_members", society_id=s, status="removed", removed_on=day(89))
    retention.run(db)
    assert ids(db, "society_members") == {new}


def test_the_photo_file_goes_with_the_post_and_an_unpublished_photo_with_its_message(db, monkeypatch):
    dropped = []
    monkeypatch.setattr("app.routers.community2._drop_photo", lambda key, variants: dropped.append(key))
    add(db, "greetings", expires_on=day(91), photo_key="w.webp", photo_variants=[])
    add(db, "properties", expires_on=day(91), photos=[{"key": "p1.webp", "variants": []}, {"key": "p2.webp", "variants": []}])
    sent = add(db, "photos", status="draft", storage_key="sent.webp", is_static=False)
    live = add(db, "photos", status="published", storage_key="live.webp", is_static=False)
    for photo in (sent, live):
        add(db, "submissions", kind="photo", photo_id=photo, status="resolved", reviewed_at=ago(181))
    retention.run(db)
    assert sorted(dropped) == ["p1.webp", "p2.webp", "sent.webp", "w.webp"]
    assert ids(db, "submissions") == set() and live in ids(db, "photos") and sent not in ids(db, "photos")


def test_vote_marks_are_wiped_after_a_year_and_totals_stay(db):
    a = add(db, "memory_votes", voter_hash="a" * 64, created_at=ago(366))
    b = add(db, "memory_votes", card=row(db, "memory_votes", a)["card"], voter_hash="b" * 64, created_at=ago(366))
    new = add(db, "memory_votes", voter_hash="c" * 64, created_at=ago(364))
    assert retention.run(db)["vote-marks"] == 2
    marks = [row(db, "memory_votes", i)["voter_hash"] for i in (a, b)]
    assert all(m.startswith("gone:") for m in marks) and marks[0] != marks[1]
    assert row(db, "memory_votes", new)["voter_hash"] == "c" * 64
    assert retention.run(db)["vote-marks"] == 0


def _log(db, days, entity="classifieds", entity_id=999, action="update"):
    return add(db, "audit_log", at=ago(days), action=action, entity=entity, entity_id=entity_id, label="Lost phone, call Ravi",
               before={"contact_phone": "9876543210"}, after={"contact_phone": "9876543211"})


def test_the_activity_log_loses_peoples_details_first_and_goes_after_a_year(client, db, editor):
    live = add(db, "classifieds")
    place = db.scalar(select(Place.id).limit(1))
    add_old = _log(db, 366)
    cleared = [_log(db, 91, entity_id=live), _log(db, 31)]          # over 90 days; or the post is gone and over 30 days
    whole = [_log(db, 89, entity_id=live), _log(db, 29), _log(db, 360, entity="places", entity_id=place)]
    retention.run(db)
    assert add_old not in ids(db, "audit_log")
    for i in cleared:
        r = row(db, "audit_log", i)
        assert r["before"] is None and r["after"] is None and r["label"] is None and r["action"] == "update"
    for i in whole:
        assert row(db, "audit_log", i)["before"]["contact_phone"] == "9876543210"
    r = client.post(f"/api/admin/activity/{cleared[0]}/undo", headers=editor)
    assert r.status_code == 409 and "too old" in r.json()["detail"]
    assert client.get("/api/admin/activity", headers=editor).status_code == 200
    assert retention.run(db)["activity-log"] == 0


def test_dealing_with_something_starts_its_clock(client, db, editor):
    f = add(db, "feedback")
    client.post(f"/api/admin/feedback/{f}/done", headers=editor)
    assert row(db, "feedback", f)["done_on"] == svc.local_today()
    client.post(f"/api/admin/feedback/{f}/done", headers=editor)
    assert row(db, "feedback", f)["done_on"] is None


# ---------- nothing personal without a time limit or a reason ----------

PERSONAL = re.compile(r"phone|contact|email|sealed|_hash$|^name$|_name$|address|^lat|^lon|endpoint|sender|recovery")
# Columns that look personal but hold a place's, a machine's or our own data.
NOT_PEOPLE = {"towns", "locations", "area_names", "area_places", "essential_numbers", "news_feeds", "news_items", "trains",
              "survey_streets", "shop_items", "ttd_pages", "society_buildings"}


def test_every_table_with_personal_details_has_a_time_limit_or_a_reason():
    covered = {p.table.__tablename__ for r in retention.RULES for p in r.steps()}
    looks = {t.name for t in T.values() if any(PERSONAL.search(c.name) for c in t.c)}
    missing = looks - covered - set(KEPT) - NOT_PEOPLE
    assert not missing, f"add a rule or a reason in app/retention_people.py for: {sorted(missing)}"
    assert set(KEPT) <= set(T)


def test_every_rule_is_explained_in_three_languages():
    for r in retention.describe():
        assert all(r[k].strip() for k in ("what_en", "what_te", "what_kn", "why_en", "why_te", "why_kn")), r["key"]


# ---------- closing an editor's account ----------

def test_closing_an_account_removes_the_person_and_keeps_the_record(client, db, editor, writer):
    uid = db.scalar(select(AdminUser.id).where(AdminUser.email == "writer@example.com"))
    add(db, "audit_log", user_id=uid, action="update", entity="places", entity_id=1, label="A shop")
    q = add(db, "questions")
    a = add(db, "answers", question_id=q, name="Writer", by_editor=True)
    assert client.get("/api/admin/activity", headers=writer).status_code == 200
    assert client.post(f"/api/admin/users/{uid}/close", headers=writer).status_code == 403
    assert client.post(f"/api/admin/users/{uid}/close", headers=editor).status_code == 204
    r = row(db, "admin_users", uid)
    assert (r["name"], r["is_active"], r["closed_on"]) == (f"Former editor {uid}", False, svc.local_today())
    assert "writer" not in str(dict(r)).lower()
    assert row(db, "answers", a)["name"] == "Mana Ooru"
    assert client.get("/api/admin/activity", headers=writer).status_code == 401  # signed out at once
    assert client.post("/api/admin/login", json={"email": "writer@example.com", "password": "pw"}).status_code == 401
    assert "Former editor" in client.get("/api/admin/activity", headers=editor).text
    assert [u["id"] for u in client.get("/api/admin/users", headers=editor).json()] != [] and \
        uid not in [u["id"] for u in client.get("/api/admin/users", headers=editor).json()]
    for path, body in ((f"/api/admin/users/{uid}/close", None), (f"/api/admin/users/{uid}/reset-two-step", None)):
        assert client.post(path, headers=editor, json=body).status_code == 409
    assert client.patch(f"/api/admin/users/{uid}", headers=editor, json={"is_active": True}).status_code == 409
    again = client.post("/api/admin/users", headers=editor, json={"email": "writer@example.com", "name": "Writer", "password": "a long new password 2026"})
    assert again.status_code == 201


def test_an_admin_cannot_close_their_own_account(client, db, editor):
    me = db.scalar(select(AdminUser.id).where(AdminUser.email == "ed@example.com"))
    assert client.post(f"/api/admin/users/{me}/close", headers=editor).status_code == 409
