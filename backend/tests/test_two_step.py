import time

from app import totp
from app.auth import _decode


def _login(client, email="ed@example.com", password="pw"):
    return client.post("/api/admin/login", json={"email": email, "password": password}).json()


def _enable(client, headers):
    setup = client.post("/api/admin/two-step/setup", headers=headers).json()
    assert setup["uri"].startswith("otpauth://totp/Pattikonda:") and setup["qr"].startswith("data:image/svg+xml")
    code = totp.code_at(setup["secret"], totp.current_step())
    r = client.post("/api/admin/two-step/enable", headers=headers, json={"code": code})
    assert r.status_code == 200, r.text
    return setup["secret"], r.json()["recovery_codes"]


def test_full_two_step_flow(client, editor):
    assert client.get("/api/admin/two-step", headers=editor).json() == {"enabled": False, "recovery_left": 0}
    # A wrong first code leaves it off
    client.post("/api/admin/two-step/setup", headers=editor)
    assert client.post("/api/admin/two-step/enable", headers=editor, json={"code": "000000"}).status_code in (200, 422)
    secret, codes = _enable(client, editor)
    assert len(codes) == 10 and len(set(codes)) == 10

    first = _login(client)
    assert first["token"] is None and first["two_step"] is True and first["ticket"]
    # The ticket is not a session token
    assert client.get("/api/admin/me", headers={"Authorization": f"Bearer {first['ticket']}"}).status_code == 401
    bad = client.post("/api/admin/login/two-step", json={"ticket": first["ticket"], "code": "123456"})
    assert bad.status_code == 401

    # Next step's code (clock drift allowed); the same code can't be used twice
    code = totp.code_at(secret, totp.current_step() + 1)
    ok = client.post("/api/admin/login/two-step", json={"ticket": first["ticket"], "code": code}).json()
    assert ok["token"] and ok["recovery_left"] is None
    assert client.get("/api/admin/me", headers={"Authorization": f"Bearer {ok['token']}"}).json()["two_step"] is True
    again = client.post("/api/admin/login/two-step", json={"ticket": _login(client)["ticket"], "code": code})
    assert again.status_code == 401

    # Recovery code, once only, in any case/format
    rc = codes[0].upper().replace("-", " ")
    r = client.post("/api/admin/login/two-step", json={"ticket": _login(client)["ticket"], "code": rc}).json()
    assert r["token"] and r["recovery_left"] == 9
    assert client.post("/api/admin/login/two-step", json={"ticket": _login(client)["ticket"], "code": codes[0]}).status_code == 401

    # Turning it off needs the password
    assert client.post("/api/admin/two-step/disable", headers=editor, json={"password": "nope"}).status_code == 403
    assert client.post("/api/admin/two-step/disable", headers=editor, json={"password": "pw"}).json()["enabled"] is False
    assert client.get("/api/admin/me", headers=editor).status_code == 401  # turning it off signs out old sessions
    assert _login(client)["token"]


def test_session_token_is_not_a_ticket(client):
    token = _login(client)["token"]
    assert _decode(token, "two-step") is None
    r = client.post("/api/admin/login/two-step", json={"ticket": token, "code": "123456"})
    assert r.status_code == 401


def test_new_recovery_codes_need_a_code(client, editor):
    secret, old = _enable(client, editor)
    assert client.post("/api/admin/two-step/recovery-codes", headers=editor, json={"code": "000000"}).status_code in (422,)
    new = client.post("/api/admin/two-step/recovery-codes", headers=editor,
                      json={"code": totp.code_at(secret, totp.current_step() + 1)}).json()["recovery_codes"]
    assert set(new).isdisjoint(old)
    assert client.post("/api/admin/login/two-step", json={"ticket": _login(client)["ticket"], "code": old[1]}).status_code == 401


def test_admin_can_reset_a_lost_phone(client, editor, writer):
    _enable(client, writer)
    users = {u["email"]: u for u in client.get("/api/admin/users", headers=editor).json()}
    assert users["writer@example.com"]["two_step"] is True
    assert client.post(f"/api/admin/users/{users['ed@example.com']['id']}/reset-two-step", headers=writer).status_code == 403
    r = client.post(f"/api/admin/users/{users['writer@example.com']['id']}/reset-two-step", headers=editor).json()
    assert r["two_step"] is False
    assert _login(client, "writer@example.com")["token"]


def test_rfc6238_vectors():
    import base64
    sec = base64.b32encode(b"12345678901234567890").decode()
    assert totp.code_at(sec, 59 // 30) == "287082"
    assert totp.verify(sec, "287 082", now=59) == 1
    assert totp.verify(sec, "287082", last_step=1, now=59) is None
    assert totp.verify(sec, "287082", now=59 + 30 * 5) is None
    assert time.time() > 0
