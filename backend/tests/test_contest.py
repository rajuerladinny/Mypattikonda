"""The weekly photo contest: hidden until an admin switches it on, photos shown only after an editor
approves them, one vote per phone per week (which can move), and the winner picked automatically."""

import io
from datetime import date, timedelta

from PIL import Image

from app import locations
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
