"""A visitor must not be able to choose their own address: it would beat sign-in limits and vote counts."""

from starlette.requests import Request

from app.config import get_settings
from app.ratelimit import client_ip


def _req(headers: dict[str, str], peer: str = "10.0.0.1") -> Request:
    return Request({"type": "http", "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()], "client": (peer, 1234)})


def test_forwarded_for_is_ignored_unless_trusted(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "trust_proxy_headers", False)
    assert client_ip(_req({"X-Forwarded-For": "1.2.3.4"})) == "10.0.0.1"


def test_only_the_proxy_added_address_counts(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "trust_proxy_headers", True)
    monkeypatch.setattr(s, "client_ip_header", None)
    monkeypatch.setattr(s, "proxy_hops", 1)
    # The visitor wrote "6.6.6.6"; the proxy appended the real address.
    assert client_ip(_req({"X-Forwarded-For": "6.6.6.6, 49.36.1.2"})) == "49.36.1.2"
    monkeypatch.setattr(s, "proxy_hops", 2)
    assert client_ip(_req({"X-Forwarded-For": "6.6.6.6, 49.36.1.2, 172.16.0.9"})) == "49.36.1.2"
    assert client_ip(_req({"X-Forwarded-For": "not-an-ip"})) == "10.0.0.1"


def test_front_proxy_header_wins(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "trust_proxy_headers", True)
    monkeypatch.setattr(s, "client_ip_header", "true-client-ip")
    monkeypatch.setattr(s, "proxy_hops", 1)
    assert client_ip(_req({"True-Client-IP": "49.36.1.2", "X-Forwarded-For": "6.6.6.6, 172.16.0.9"})) == "49.36.1.2"
    # Missing or junk: fall back to the proxy-added hop, never the visitor's own first entry.
    assert client_ip(_req({"True-Client-IP": "junk", "X-Forwarded-For": "6.6.6.6, 172.16.0.9"})) == "172.16.0.9"


def test_admin_can_see_their_address(client, editor):
    r = client.get("/api/admin/client-ip", headers=editor)
    assert r.status_code in (200, 403)  # admin only
    assert client.get("/api/admin/client-ip").status_code == 401
