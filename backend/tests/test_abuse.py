"""M16, part 2: too many requests, too much data, awkward photos, and guessing at sign-in."""

import asyncio
import io
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
from PIL import Image
from sqlalchemy import select

from app import locations, ratelimit, storage, totp
from app.auth import hash_password
from app.models import AdminUser, Notice
from tests.access import LIST

MB = 1024 * 1024


def _picture(size, fmt="JPEG", **kw) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, "green").save(buf, fmt, **kw)
    return buf.getvalue()


# ---------- how often ----------

def test_every_public_change_has_a_request_limit():
    assert [line for line in LIST.read_text().splitlines() if line.endswith("no limit") and "  public" in line] == []


def test_one_ipv6_home_counts_as_one_visitor():
    ip = ratelimit._ip
    assert ip("2401:4900:1:2:aaaa::1") == ip("2401:4900:1:2:bbbb::9") == "2401:4900:1:2::"
    assert ip("2401:4900:1:3::1") != ip("2401:4900:1:2::1")
    assert ip("::ffff:49.36.1.2") == ip("49.36.1.2") == "49.36.1.2"


def test_old_visits_are_forgotten(client, monkeypatch):
    client.post("/api/push/status", json={"endpoint": "https://push.example/1"})
    assert any(k.startswith("push-mine:") for k in ratelimit._hits)
    later = time.monotonic() + 4000
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: later)
    client.post("/api/share", json={})
    assert not any(k.startswith("push-mine:") for k in ratelimit._hits)


# ---------- how much ----------

def test_a_body_is_counted_even_without_its_size(client, editor):
    def endless():
        for _ in range(40):
            yield b"x" * (MB // 2)
    assert client.post("/api/board", content=endless(), headers={"Content-Type": "application/json"}).status_code == 413
    form = {"Content-Type": "multipart/form-data; boundary=x"}
    assert client.post("/api/wishes", content=endless(), headers=form).status_code == 413
    assert client.post("/api/board", content=b" " * (3 * MB), headers={"Content-Type": "application/json"}).status_code == 413
    # An editor's import may be longer than a visitor's form.
    assert client.post("/api/admin/notices", content=b" " * (3 * MB), headers={**editor, "Content-Type": "application/json"}).status_code == 422


def test_a_shop_application_has_sensible_lengths(client):
    ok = {"owner_name": "Ravi", "owner_phone": "9876543210", "shop_name_en": "Sample stores", "category_slug": "clothing", "landmark": "Bus stand"}
    send = lambda **kw: client.post("/api/merchant/applications", json={**ok, **kw}).status_code  # noqa: E731
    assert send(offerings=[{"title": "Sarees", "items": ["Silk", "Cotton"]}], hours=[{"label": "Mon-Sat", "value": "10-8"}]) == 201
    assert send(offerings=[{"title": "x"}] * 21) == 422
    assert send(offerings=[{"title": "x", "items": ["y" * 161]}]) == 422
    assert send(hours=[{"label": "x" * 81, "value": "y"}]) == 422


# ---------- photos ----------

@pytest.mark.parametrize("data", [
    _picture((5000, 5000), "PNG"),              # a few KB that would need 300 MB
    _picture((300, 9000)),                      # too long and thin for WebP
    b"%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 9 9\n",  # a format we never accept is not even opened
    _picture((40, 40))[:-300], b"not a photo", b"",
], ids=["flat-png", "strip", "eps", "cut-off", "text", "empty"])
def test_awkward_photos_are_refused_politely(client, data):
    with pytest.raises(ValueError):
        storage.process_upload(data, storage.get_storage())


def test_a_large_phone_photo_is_read_at_a_smaller_size(tmp_path):
    exif = Image.Exif()
    exif[0x0112] = 6  # held upright
    data = _picture((8000, 6000), exif=exif)
    img, width, height = storage._decode(data)
    assert (width, height) == (6000, 8000) and img.size == (1600, 2133)
    out = storage.process_upload(data, storage.LocalStorage(tmp_path, "/m"))
    assert [(v["width"], v["height"]) for v in out.variants] == [(480, 640), (960, 1280), (1600, 2133)]
    with Image.open(tmp_path / out.storage_key) as saved:
        assert saved.size == (1600, 2133) and not saved.getexif()


def test_the_site_answers_while_a_photo_is_being_resized(client, monkeypatch):
    finish = threading.Event()

    def slow(data, st):
        assert finish.wait(20)
        raise ValueError("File is not a readable image.")
    monkeypatch.setattr(storage, "process_upload", slow)
    form = {"contributor_name": "Ravi", "contributor_contact": "9876543210", "description": "The old fort", "consent": "true"}

    async def visitors():  # all on one loop, as on the server
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=client.app), base_url="http://testserver") as web:
            send = lambda: web.post("/api/photo-contributions", data=form, files={"file": ("a.jpg", b"x", "image/jpeg")})  # noqa: E731
            waiting = [asyncio.create_task(send()) for _ in range(storage.MAX_QUEUE)]
            try:
                async with asyncio.timeout(10):
                    while storage._queue < storage.MAX_QUEUE:
                        await asyncio.sleep(0.02)
                    assert (await web.get("/api/health")).status_code == 200
                    assert (await send()).status_code == 503  # the queue is full
            finally:
                finish.set()
            assert {r.status_code for r in await asyncio.gather(*waiting)} == {422}
    asyncio.run(visitors())
    assert storage._queue == 0


# ---------- sign-in ----------

def _login(client, email="ed@example.com", pw="pw"):
    return client.post("/api/admin/login", json={"email": email, "password": pw})


def test_an_unknown_email_is_locked_like_a_real_one(client):
    said = {}
    for email in ("ed@example.com", "nobody@example.com"):
        ratelimit._hits.clear()
        said[email] = [(r.status_code, r.json()["detail"]) for r in (_login(client, email, "wrong") for _ in range(7))]
    assert said["ed@example.com"] == said["nobody@example.com"]
    assert [code for code, _ in said["nobody@example.com"]] == [401] * 5 + [429] * 2


def test_wrong_codes_lock_the_account_from_any_address(client, editor, db):
    user = db.scalar(select(AdminUser).where(AdminUser.email == "ed@example.com"))
    user.totp_secret = totp.new_secret()
    db.commit()
    good = totp.code_at(user.totp_secret, totp.current_step())
    wrong = "000000" if good != "000000" else "111111"
    for n in range(5):
        ratelimit._hits.clear()  # as if each try came from a new address
        ticket = _login(client).json()["ticket"]  # knowing the password doesn't wipe the count
        assert client.post("/api/admin/login/two-step", json={"ticket": ticket, "code": wrong}).status_code == 401, n
    r = client.post("/api/admin/login/two-step", json={"ticket": ticket, "code": good})
    assert r.status_code == 429 and "locked" in r.json()["detail"]
    assert _login(client).status_code == 429
    db.refresh(user)
    user.locked_until = None
    db.commit()
    ticket = _login(client).json()["ticket"]
    code = {"ticket": ticket, "code": totp.code_at(user.totp_secret, totp.current_step())}
    assert client.post("/api/admin/login/two-step", json=code).status_code == 200
    assert client.post("/api/admin/login/two-step", json=code).status_code == 401  # a code works once


def test_guesses_sent_at_once_are_all_counted(client, db):
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: _login(client, pw="wrong").status_code, range(8)))
    assert codes.count(401) == 5 and codes.count(429) == 3
    assert db.scalar(select(AdminUser.locked_until).where(AdminUser.email == "ed@example.com")) is not None


def test_password_guessing_in_an_open_session_is_limited(client, editor):
    tries = [client.post("/api/admin/me/password", headers=editor, json={"current": f"guess {n}", "new": "a long new phrase 42"}).status_code for n in range(12)]
    assert tries == [403] * 10 + [429] * 2


@pytest.mark.parametrize("change", [{"is_active": False}, {"role": "admin"}, {"password": "a long new phrase 42"}])
def test_an_open_session_ends_when_the_account_changes(client, editor, db, change):
    db.add(AdminUser(email="leaver@example.com", name="L", password_hash=hash_password("pw"), role="editor", location_id=locations.default().id))
    db.commit()
    uid = db.scalar(select(AdminUser.id).where(AdminUser.email == "leaver@example.com"))
    open_session = {"Authorization": f"Bearer {_login(client, 'leaver@example.com').json()['token']}"}
    notice = {"title_en": "Water cut", "starts_at": "2026-12-22T10:00:00+05:30"}
    assert client.post("/api/admin/notices", headers=open_session, json=notice).status_code == 201
    assert client.patch(f"/api/admin/users/{uid}", headers=editor, json=change).status_code == 200
    assert client.post("/api/admin/notices", headers=open_session, json=notice).status_code == 401
    assert len(db.scalars(select(Notice).where(Notice.title_en == "Water cut")).all()) == 1
