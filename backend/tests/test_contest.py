"""The weekly photo contest: hidden until an admin switches it on, photos shown only after an editor
approves them, one vote per phone per week (which can move), and the winner picked automatically."""

import io
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest
from PIL import Image

from app import locations, retention, storage
from app.models import ContestEntry, ContestVote
from app.routers import contest
from app.routers.pages import _town_pages
from app.security import lookup_hash
from app.services import local_today


def _jpg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), (200, 120, 40)).save(buf, "JPEG")
    return buf.getvalue()


def _send(client, device="phone-aaaa-1", name="Ravi", **extra):
    data = {"name": name, "caption": "Sunset over the hill", "device": device, "consent": "true", **extra}
    return client.post("/api/contest/entries", files={"file": ("a.jpg", _jpg(), "image/jpeg")}, data=data)


def test_weeks_and_themes():
    assert contest.week_of(date(2026, 12, 6)) == date(2026, 11, 30)  # Sunday belongs to the week from Monday
    assert contest.number(date(2026, 11, 30)) == 1 and contest.number(date(2026, 12, 7)) == 2
    themes = {contest.theme(date(2026, 11, 30) + timedelta(weeks=i))["en"] for i in range(len(contest.THEMES))}
    assert len(themes) == len(contest.THEMES)  # every theme once before any repeats


def test_hidden_until_switched_on(client, db, editor, writer):
    assert client.get("/api/contest").json() == {"enabled": False}
    assert client.get("/api/sections").json()["contest"] == 0
    assert _send(client).status_code == 404
    assert client.put("/api/admin/contest", json={"on": True}, headers=writer).status_code == 403
    assert client.put("/api/admin/contest", json={"on": True}, headers=editor).json()["on"] is True
    c = client.get("/api/contest").json()
    assert c["enabled"] and c["entries"] == [] and c["theme"]["en"] and c["winners"] == []
    assert client.get("/api/sections").json()["contest"] == 1
    assert ("/photo-contest", local_today().isoformat()) in _town_pages(db)
    assert client.get("/api/contest", headers={"X-Location": "bengaluru"}).json() == {"enabled": False}


def test_entries_wait_for_an_editor_and_votes_count_once(client, db, editor, writer):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    assert _send(client, consent="false").status_code == 422
    assert _send(client).status_code == 201 and _send(client, name="Ravi again").status_code == 201
    assert _send(client).status_code == 429  # two photos a week per phone
    assert _send(client, device="phone-bbbb-2", name="Sita").status_code == 201
    assert client.get("/api/contest").json()["entries"] == []  # nothing shown before an editor approves
    a = client.get("/api/admin/contest", headers=writer).json()
    assert len(a["pending"]) == 3
    first, second, third = (e["id"] for e in a["pending"])
    client.put(f"/api/admin/contest/entries/{first}", json={"approve": True}, headers=writer)
    client.put(f"/api/admin/contest/entries/{second}", json={"approve": True}, headers=writer)
    a = client.put(f"/api/admin/contest/entries/{third}", json={"approve": False}, headers=writer).json()
    assert not a["pending"] and len(a["approved"]) == 2 and db.get(ContestEntry, third) is None  # rejected: deleted
    assert client.post("/api/contest/vote", json={"entry_id": third, "device": "voter-0001"}).status_code == 404
    assert client.post("/api/contest/vote", json={"entry_id": first, "device": "voter-0001"}).json()["votes"] == {str(first): 1}
    client.post("/api/contest/vote", json={"entry_id": first, "device": "voter-0002"})
    r = client.post("/api/contest/vote", json={"entry_id": second, "device": "voter-0001"}).json()  # moves the vote
    assert r["my_vote"] == second
    c = client.get("/api/contest", params={"device": "voter-0001"}).json()
    assert {e["id"]: e["votes"] for e in c["entries"]} == {first: 1, second: 1} and c["my_vote"] == second
    assert c["voters"] == 2


def test_last_weeks_winner_and_clean_up(client, db, editor):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    this = contest.week_of(local_today())
    with locations.using("pattikonda"):
        def entry(week, name):
            e = ContestEntry(week=week, name=name, storage_key="photos/x-800.webp", status="approved",
                             variants=[{"width": 800, "height": 600, "key": "photos/x-800.webp"}], width=800, height=600, sender_hash="s")
            db.add(e)
            db.flush()
            return e
        last, old = this - timedelta(weeks=1), this - timedelta(weeks=10)
        a, b = entry(last, "Anil"), entry(last, "Bhanu")
        o1, o2 = entry(old, "Old winner"), entry(old, "Old other")
        for i, e in enumerate((b, b, a, o1)):
            db.add(ContestVote(week=e.week, entry_id=e.id, voter_hash=f"v{i}", ip_hash="ip"))
        db.commit()
        b_id, o1_id, o2_id = b.id, o1.id, o2.id
    c = client.get("/api/contest").json()
    assert c["winners"][0]["id"] == b_id and c["winners"][0]["votes"] == 2
    _send(client)  # sending a photo also clears entries older than 8 weeks, except winners
    db.expire_all()
    assert db.get(ContestEntry, o1_id) is not None and db.get(ContestEntry, o2_id) is None


def test_my_badges_counts(client, db, editor):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    _send(client, device="badge-phone-1")
    a = client.get("/api/admin/contest", headers=editor).json()
    client.put(f"/api/admin/contest/entries/{a['pending'][0]['id']}", json={"approve": True}, headers=editor)
    client.post("/api/contest/vote", json={"entry_id": a["pending"][0]["id"], "device": "badge-phone-1"})
    me = client.get("/api/contest/me", params={"device": "badge-phone-1"}).json()
    assert me == {"enabled": True, "sent": 1, "shown": 1, "wins": [], "voted_weeks": 1}
    assert client.get("/api/contest/me", params={"device": "someone-else"}).json()["sent"] == 0
    with locations.using("pattikonda"):  # last week's winner from this phone
        last = contest.week_of(local_today()) - timedelta(weeks=1)
        e = ContestEntry(week=last, name="Me", storage_key="k", variants=[], width=1, height=1, status="approved",
                         sender_hash=lookup_hash("contest:badge-phone-1"))
        db.add(e)
        db.flush()
        db.add(ContestVote(week=last, entry_id=e.id, voter_hash="x", ip_hash="y"))
        db.commit()
    assert client.get("/api/contest/me", params={"device": "badge-phone-1"}).json()["wins"][0]["week"] == last.isoformat()


def _entries(db):
    db.expire_all()
    with locations.using("pattikonda"):
        return db.query(ContestEntry).all()


def test_a_photo_sent_again_after_a_lost_answer_is_kept_once(client, db, editor):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    assert [_send(client, send_id="try-1").status_code for _ in range(3)] == [201] * 3
    assert len(_entries(db)) == 1
    assert _send(client, send_id="try-2").status_code == 201 and _send(client, send_id="try-3").status_code == 429
    assert _send(client, send_id="try-2").status_code == 201 and len(_entries(db)) == 2


def test_photos_sent_together_wait_their_turn_and_a_phone_still_gets_two(client, db, editor):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    with ThreadPoolExecutor(9) as ex:  # more than ten would share the site's own line, which belongs to one event loop
        others = [ex.submit(_send, client, device=f"phone-many-{i}") for i in range(5)]
        same = [ex.submit(_send, client, device="phone-same-1") for _ in range(4)]
        assert [f.result().status_code for f in others] == [201] * 5
        assert sorted(f.result().status_code for f in same) == [201, 201, 429, 429]
    assert len(_entries(db)) == 7 and not storage._line


def test_the_line_has_an_end(monkeypatch, client, db, editor):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    monkeypatch.setattr(storage, "MAX_LINE", 0)
    r = _send(client)
    assert r.status_code == 503 and r.headers["Retry-After"] == "60"


def test_late_sunday_photos_can_be_checked_on_monday(client, db, editor, monkeypatch):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    _send(client, name="Late Lakshmi")
    today = local_today()
    monkeypatch.setattr(contest.svc, "local_today", lambda: today + timedelta(weeks=1))
    a = client.get("/api/admin/contest", headers=editor).json()
    assert [(e["name"], e["late"]) for e in a["pending"]] == [("Late Lakshmi", True)]
    assert [r["count"] for r in client.get("/api/admin/contest/waiting", headers=editor).json()] == [1]
    a = client.put(f"/api/admin/contest/entries/{a['pending'][0]['id']}", json={"approve": True}, headers=editor).json()
    assert [e["name"] for e in a["last_week"]] == ["Late Lakshmi"] and a["approved"] == a["pending"] == []
    e = a["last_week"][0]["id"]
    assert client.post("/api/contest/vote", json={"entry_id": e, "device": "voter-0001"}).status_code == 404  # the week is over
    assert client.put(f"/api/admin/contest/entries/{e}", json={"approve": False}, headers=editor).json()["last_week"] == []


def test_an_editor_sees_many_votes_from_one_connection(client, db, editor):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    _send(client)
    e = client.get("/api/admin/contest", headers=editor).json()["pending"][0]["id"]
    client.put(f"/api/admin/contest/entries/{e}", json={"approve": True}, headers=editor)
    seen = lambda: client.get("/api/admin/contest", headers=editor).json()["approved"][0]["from_one_place"]  # noqa: E731
    for i in range(contest.TELL_FROM - 1):
        client.post("/api/contest/vote", json={"entry_id": e, "device": f"voter-{i:04}"})
    assert seen() == 0
    client.post("/api/contest/vote", json={"entry_id": e, "device": "voter-last"})
    assert seen() == contest.TELL_FROM and "from_one_place" not in client.get("/api/contest").json()["entries"][0]


def test_old_photos_go_with_every_file_even_when_nobody_sends_a_new_one(client, db, editor, monkeypatch):
    client.put("/api/admin/contest", json={"on": True}, headers=editor)
    _send(client)
    key = _entries(db)[0].storage_key
    st = storage.get_storage()
    assert st.read(key) and st.read(storage.og_key(key))
    retention.run(db, local_today() + timedelta(weeks=8))
    assert len(_entries(db)) == 1
    retention.run(db, local_today() + timedelta(weeks=9))
    assert _entries(db) == []
    for k in (key, storage.og_key(key)):
        with pytest.raises(FileNotFoundError):
            st.read(k)
