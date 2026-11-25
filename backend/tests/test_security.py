"""Security hardening: lock-out, token revocation, password rules, headers, unsafe links, body limits."""

from sqlalchemy import select

from app.models import AdminUser, Place
from app.security import check_password, seal, unseal


def _login(client, pw="pw", email="ed@example.com"):
    return client.post("/api/admin/login", json={"email": email, "password": pw})


def test_account_locks_after_repeated_wrong_passwords(client, db):
    for _ in range(5):
        assert _login(client, "wrong").status_code == 401
    r = _login(client)  # right password, but locked now
    assert r.status_code == 429 and "locked" in r.json()["detail"]
    u = db.scalar(select(AdminUser).where(AdminUser.email == "ed@example.com"))
    db.refresh(u)
    u.locked_until = None
    db.commit()
    assert _login(client).status_code == 200


def test_tampered_or_garbage_tokens_are_rejected_not_crashing(client, editor):
    tok = editor["Authorization"].split()[1]
    for bad in ("garbage", "a.b", tok + "x", "!!!.???", tok.split(".")[0] + ".", "e30." + tok.split(".")[1]):
        assert client.get("/api/admin/me", headers={"Authorization": f"Bearer {bad}"}).status_code == 401


def test_password_change_signs_out_other_sessions(client, editor):
    other = {"Authorization": f"Bearer {_login(client).json()['token']}"}
    assert client.post("/api/admin/me/password", headers=editor, json={"current": "pw", "new": "short"}).status_code == 422
    assert client.post("/api/admin/me/password", headers=editor, json={"current": "nope", "new": "a long new phrase 42"}).status_code == 403
    r = client.post("/api/admin/me/password", headers=editor, json={"current": "pw", "new": "a long new phrase 42"})
    assert r.status_code == 200
    assert client.get("/api/admin/me", headers=other).status_code == 401
    assert client.get("/api/admin/me", headers={"Authorization": f"Bearer {r.json()['token']}"}).status_code == 200
    assert _login(client, "a long new phrase 42").status_code == 200


def test_sign_out_everywhere_and_deactivation(client, editor, writer, db):
    assert client.post("/api/admin/logout-everywhere", headers=writer).status_code == 204
    assert client.get("/api/admin/me", headers=writer).status_code == 401
    w = db.scalar(select(AdminUser).where(AdminUser.email == "writer@example.com"))
    tok = {"Authorization": f"Bearer {_login(client, email='writer@example.com').json()['token']}"}
    client.patch(f"/api/admin/users/{w.id}", headers=editor, json={"is_active": False})
    assert client.get("/api/admin/me", headers=tok).status_code == 401


def test_password_rules():
    assert check_password("short")
    assert check_password("password123")
    assert check_password("aaaaaaaaaaaa")
    assert check_password("ravi.kumar2026!", "ravi.kumar@example.com")
    assert check_password("tomato season in pattikonda") is None


def test_seal_round_trip():
    s = seal("9876543210")
    assert "9876543210" not in s and unseal(s) == "9876543210"
    assert unseal("not-a-token").startswith("(unreadable")


def test_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert r.headers["cross-origin-opener-policy"] == "same-origin"
    assert "microphone=(self)" in r.headers["permissions-policy"]  # voice search needs the mic
    assert client.get("/api/admin/me").headers.get("cache-control") == "no-store"


def test_oversized_body_rejected(client):
    r = client.post("/api/board", content=b"x", headers={"Content-Length": str(50 * 1024 * 1024), "Content-Type": "application/json"})
    assert r.status_code == 413


def test_javascript_links_refused(client, editor, db):
    p = db.scalar(select(Place).where(Place.status == "published"))
    body = {"slug": p.slug, "category_slug": p.category.slug, "name_en": p.name_en, "website": "javascript:alert(1)"}
    r = client.put(f"/api/admin/places/{p.slug}", headers=editor, json=body)
    assert r.status_code == 422


def test_weak_password_refused_for_new_editor(client, editor):
    r = client.post("/api/admin/users", headers=editor, json={"email": "new@example.com", "name": "New", "password": "password123"})
    assert r.status_code == 422


def test_cors_origins_accepts_plain_comma_and_json(monkeypatch):
    from app.config import Settings
    for raw, want in [("http://localhost:5173", ["http://localhost:5173"]),
                      ("https://a.in, https://b.in", ["https://a.in", "https://b.in"]),
                      ('["https://a.in"]', ["https://a.in"])]:
        monkeypatch.setenv("CORS_ORIGINS", raw)
        assert Settings().cors_origins == want
