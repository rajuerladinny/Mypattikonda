"""Invite links (M15, part 2): made by choice, readable only with the maker's key, and never about a person."""
import re
from datetime import timedelta

from sqlalchemy import select, text

from app import retention, services as svc
from app.models import Invite
from tests.sitemaps import whole_sitemap
from tests.test_seo import site  # noqa: F401  (fixture)


def _make(client, town="pattikonda"):
    r = client.post("/api/invites", headers={"X-Location": town})
    assert r.status_code == 201, r.text
    return r.json()


def test_make_count_and_delete(client, db):
    a, b = _make(client), _make(client)
    key = {"X-Invite-Key": a["key"]}
    assert client.get(f"/api/invites/{a['code']}", headers=key).json()["used"] == 0
    for _ in range(2):
        assert client.post(f"/api/invites/{a['code']}/use").status_code == 204
    assert client.get(f"/api/invites/{a['code']}", headers=key).json()["used"] == 2
    # Only the maker's key opens it, and it opens only that one.
    for headers in ({"X-Invite-Key": b["key"]}, {"X-Invite-Key": "x"}):
        assert client.get(f"/api/invites/{a['code']}", headers=headers).status_code == 404
        assert client.delete(f"/api/invites/{a['code']}", headers=headers).status_code == 404
    assert client.get(f"/api/invites/{a['code']}").status_code == 422
    assert client.delete(f"/api/invites/{a['code']}", headers=key).status_code == 204
    assert client.get(f"/api/invites/{a['code']}", headers=key).status_code == 404
    assert client.post(f"/api/invites/{a['code']}/use").status_code == 204  # says nothing about what exists
    assert client.post("/api/invites/no-such-code/use").status_code == 422


def test_an_invite_belongs_to_its_town(client):
    a = _make(client, "bengaluru")
    key = {"X-Invite-Key": a["key"]}
    client.post(f"/api/invites/{a['code']}/use")  # Pattikonda: not its invite
    assert client.get(f"/api/invites/{a['code']}", headers=key).status_code == 404
    assert client.get(f"/api/invites/{a['code']}", headers=key | {"X-Location": "bengaluru"}).json()["used"] == 0


def test_only_a_code_a_hash_and_a_count_are_kept(client, db):
    a = _make(client)
    row = db.execute(text("select * from invites")).mappings().one()
    assert set(row) == {"id", "location_id", "code", "key_hash", "used", "created_on", "last_on"}
    assert a["key"] not in str(dict(row))
    # The page count never keeps the code.
    client.post("/api/stats/view", json={"path": f"/invite/{a['code']}"})
    assert not db.execute(text("select 1 from page_stats where path like '%invite%'")).all()


def test_unused_links_are_deleted_and_the_privacy_page_says_so(client, db):
    old, fresh = _make(client, "bengaluru"), _make(client)
    db.execute(text("update invites set last_on = :d where code = :c"),
               {"d": svc.local_today() - timedelta(days=retention.INVITE_DAYS + 1), "c": old["code"]})
    db.commit()
    assert retention.run(db)["invites"] == 1
    db.expire_all()
    assert db.scalars(select(Invite.code)).all() == [fresh["code"]]
    assert "invites" in client.get("/api/privacy/retention").text


def test_the_link_opens_in_its_language_and_stays_out_of_search(client, site):  # noqa: F811
    code = _make(client)["code"]
    titles = []
    for path in (f"/invite/{code}", f"/invite/{code}?lang=te", f"/bengaluru/invite/{code}?lang=kn"):
        r = client.get(path)
        assert r.status_code == 200 and 'content="noindex' in r.text, path
        titles.append(re.search(r'og:title" content="(.*?)"', r.text).group(1))
    assert "invited" in titles[0] and "ఆహ్వాన" in titles[1] and "ಆಹ್ವಾನ" in titles[2]
    assert client.get("/invite").status_code == 200
    assert "/invite" not in whole_sitemap(client)
