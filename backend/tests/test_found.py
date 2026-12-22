"""Being found: only the real Google and Bing count, a crawl is saved in one go, and arrivals keep a name only."""
import socket

import pytest

from app import found
from app.models import Arrival, SearchRead

GOOGLE = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
BING = "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"
URL = "/api/admin/found"


@pytest.fixture
def reads(monkeypatch):
    w = found.Waiting()
    monkeypatch.setattr(found, "waiting", w)
    monkeypatch.setattr(found, "_offered", None)
    monkeypatch.setattr(found, "genuine", lambda ip, names: True)
    return w


def test_what_google_reads_is_saved_and_reported_by_town(client, db, reads, admin_headers):
    for path in ("/robots.txt", "/sitemap.xml", "/sitemap.xml"):
        client.get(path, headers={"User-Agent": GOOGLE})
    client.get("/sitemap.xml", headers={"User-Agent": BING})
    client.get("/sitemap.xml", headers={"User-Agent": "Mozilla/5.0 (Android 14) Chrome/140"})  # a person
    client.get("/api/health", headers={"User-Agent": GOOGLE})  # data, not a page
    reads.add("google", "1.1.1.1", "/shops", 200)
    reads.add("google", "1.1.1.1", "/shops?lang=te", 200)
    reads.add("google", "1.1.1.1", "/temples", 503)
    reads.add("google", "1.1.1.1", "/no-such-page", 404)  # not a page of ours: nothing to fix
    assert found.save(db) == 7
    assert db.get(SearchRead, ("google", "/sitemap.xml")).reads == 2
    r = client.get(URL, headers=admin_headers).json()
    town = next(t for t in r["towns"] if t["slug"] == "pattikonda")
    assert (town["google"], town["google_recent"], town["bing"]) == (2, 2, 0) and town["pages"] > 20
    assert r["bots"]["google"]["sitemap"] and r["bots"]["bing"]["last_visit"] and r["counting_since"]
    assert [(p["page"], p["status"]) for p in r["refused"]] == [("/temples", 503)]


def test_the_pages_counted_are_the_ones_in_the_sitemaps(client, db, reads):
    import re
    from html import unescape

    from app import locations
    from app.config import get_settings

    site = get_settings().site_url.rstrip("/")
    for town in locations.published():
        listed = set()
        for name in (town.slug, f"{town.slug}-areas"):
            listed |= {unescape(u).removeprefix(site) for u in re.findall(r"<loc>(.*?)</loc>", client.get(f"/sitemap-{name}.xml").text)}
        assert found.offered(db)[town.slug] == {found.address(*u.partition("?")[::2]) for u in listed}


def test_someone_pretending_to_be_google_is_not_counted(db, reads, monkeypatch):
    monkeypatch.setattr(found, "genuine", lambda ip, names: ip == "66.249.66.1")
    reads.add("google", "66.249.66.1", "/", 200)
    reads.add("google", "10.0.0.9", "/shops", 200)
    assert found.save(db) == 1 and [r.page for r in db.query(SearchRead)] == ["/"]
    reads.add("google", "10.0.0.9", "/temples", 200)  # known by now: not even kept
    assert not reads.reads


def test_the_address_must_lead_to_google_and_back(monkeypatch):
    names = found.BOTS["google"][1]
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: [(0, 0, 0, "", ("66.249.66.1", 0))])
    monkeypatch.setattr(socket, "gethostbyaddr", lambda ip: ("crawl-66-249-66-1.googlebot.com", [], [ip]))
    assert found.genuine("66.249.66.1", names) is True
    assert found.genuine("10.0.0.9", names) is False  # says it is Google's, but the name leads elsewhere
    monkeypatch.setattr(socket, "gethostbyaddr", lambda ip: ("googlebot.com.example.net", [], [ip]))
    assert found.genuine("66.249.66.1", names) is False

    def fails(error):
        def ask(ip):
            raise error
        return ask
    monkeypatch.setattr(socket, "gethostbyaddr", fails(socket.herror(1, "Unknown host")))
    assert found.genuine("10.0.0.9", names) is False
    monkeypatch.setattr(socket, "gethostbyaddr", fails(socket.herror(2, "Try again")))
    assert found.genuine("10.0.0.9", names) is None


def test_reads_wait_for_dns_and_survive_a_failed_save(db, reads, monkeypatch):
    reads.add("google", "66.249.66.1", "/", 200)
    monkeypatch.setattr(found, "genuine", lambda ip, names: None)
    assert found.save(db) == 0 and len(reads.reads) == 1
    monkeypatch.setattr(found, "genuine", lambda ip, names: True)
    assert found.save(db, look_up=False) == 0  # stopping: no slow question to DNS

    def refuse(*a, **k):
        raise RuntimeError("database is away")
    with monkeypatch.context() as m:
        m.setattr(db, "execute", refuse)
        with pytest.raises(RuntimeError):
            found.save(db)
    reads.add("google", "66.249.66.1", "/", 200)
    assert found.save(db) == 1 and db.query(SearchRead).one().reads == 2


def test_arrivals_keep_only_the_name_of_the_source(client, db, reads, admin_headers):
    here = {"User-Agent": "Mozilla/5.0 (Android 14) Chrome/140"}
    for _ in range(2):
        assert client.post("/api/stats/view", json={"path": "/shops", "source": "google"}, headers=here).status_code == 204
    client.post("/api/stats/view", json={"path": "/temples", "source": "whatsapp"}, headers={**here, "X-Location": "adoni"})
    client.post("/api/stats/view", json={"path": "/shops"}, headers=here)
    client.post("/api/stats/view", json={"path": "/shops", "source": "google"}, headers={"User-Agent": GOOGLE})  # a crawler is no visitor
    assert client.post("/api/stats/view", json={"path": "/", "source": "https://example.com/private?q=1"}, headers=here).status_code == 422
    assert set(Arrival.__table__.columns.keys()) == {"id", "location_id", "day", "source", "path", "people"}
    r = client.get(URL, headers=admin_headers).json()
    assert next(t for t in r["towns"] if t["slug"] == "pattikonda")["people"] == {"google": 2}
    assert r["landing"] == [{"path": "/shops", "people": 2}]  # WhatsApp is not a search


def test_the_report_is_for_administrators(client, reads, editor_headers):
    assert client.get(URL).status_code == 401
    assert client.get(URL, headers=editor_headers).status_code == 403
