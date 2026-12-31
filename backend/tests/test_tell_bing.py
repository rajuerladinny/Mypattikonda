"""Bing is told about public pages only, once each, again when one changes, and never by a copy of the site."""
import json
import re
from datetime import datetime, timedelta, timezone
from html import unescape

import httpx
import pytest

from app import found, locations, tell_bing
from app import services as svc
from app.models import SiteSetting, ToldBing

SITE = "https://town.example"


@pytest.fixture
def live(monkeypatch):
    s = tell_bing.get_settings()
    monkeypatch.setattr(s, "site_url", SITE)
    monkeypatch.setattr(s, "environment", "production")
    monkeypatch.setattr(found, "_offered", None)


def bing(sent, status=200):
    def answer(request):
        sent.append(json.loads(request.content))
        if status is None:
            raise httpx.ConnectError("away")
        return httpx.Response(status)
    return httpx.Client(transport=httpx.MockTransport(answer))


def an_hour_later(db):
    row = db.get(SiteSetting, tell_bing.STATE)
    row.value = {**row.value, "at": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()}
    db.commit()


def test_only_the_live_site_tells(live, monkeypatch):
    s = tell_bing.get_settings()
    assert tell_bing.on()
    for name, value in (("environment", "development"), ("site_url", "http://localhost:8000"), ("site_url", "https://review.onrender.com")):
        with monkeypatch.context() as m:
            m.setattr(s, name, value)
            assert not tell_bing.on()


def test_the_list_is_the_sitemaps(client, db, live):
    listed = [p for p, _ in tell_bing.listed(db)]
    in_maps = []
    for town in locations.published():
        for name in (town.slug, f"{town.slug}-areas"):
            in_maps += [unescape(u).removeprefix(SITE) for u in re.findall(r"<loc>(.*?)</loc>", client.get(f"/sitemap-{name}.xml").text)]
    assert len(listed) == len(set(listed)) and sorted(listed) == sorted(in_maps)
    drafts = [t.slug for t in locations.everywhere() if t.status != "published"]
    assert drafts and not [p for p in listed if p.split("/")[1].split("?")[0] in drafts]


def test_each_page_is_told_once_and_again_when_it_changes(client, db, live, monkeypatch):
    monkeypatch.setattr(tell_bing, "PER_ROUND", 30)
    sent, everything = [], {p for p, _ in tell_bing.listed(db)}
    assert tell_bing.tell(db, bing(sent)) == 30
    assert tell_bing.tell(db, bing(sent)) == 0 and len(sent) == 1  # a restart doesn't start another round
    message = sent[0]
    assert message["host"] == "town.example" and set(message) == {"host", "key", "keyLocation", "urlList"}
    proof = client.get(message["keyLocation"].removeprefix(SITE))
    assert proof.status_code == 200 and proof.text == message["key"] and re.fullmatch(r"[0-9a-f]{32}", proof.text)
    assert client.get("/indexnow-0123456789abcdef.txt").status_code == 404
    monkeypatch.setattr(tell_bing, "PER_ROUND", 10_000)
    an_hour_later(db)
    tell_bing.tell(db, bing(sent))
    told = [u.removeprefix(SITE) for m in sent for u in m["urlList"]]
    assert len(told) == len(everything) and set(told) == everything
    an_hour_later(db)
    assert tell_bing.tell(db, bing(sent)) == 0 and len(sent) == 2  # nothing new: Bing isn't called

    place = next(p for p in db.scalars(svc.public_places_query()) if svc.place_path(p) in everything)
    page = svc.place_path(place)
    place.updated_at = datetime.now(timezone.utc) + timedelta(days=2)
    db.commit()
    assert tell_bing.tell(db, bing(sent)) == 2
    assert {u.removeprefix(SITE) for u in sent[-1]["urlList"]} == {page, f"{page}?lang=te"}


@pytest.mark.parametrize("status", [None, 403, 429, 500])
def test_what_bing_refuses_is_told_again(client, db, live, editor, status):
    sent = []
    assert tell_bing.tell(db, bing(sent, status)) == 0 and db.query(ToldBing).count() == 0
    assert tell_bing.tell(db, bing(sent)) == 0 and len(sent) == 1  # not before an hour has passed
    r = client.get("/api/admin/found", headers=editor).json()["told_bing"]
    assert (r["on"], r["accepted"], r["told"]) == (True, False, 0)
    an_hour_later(db)
    assert tell_bing.tell(db, bing(sent)) > 0 and sent[0]["urlList"] == sent[1]["urlList"]
    r = client.get("/api/admin/found", headers=editor).json()["told_bing"]
    assert r["accepted"] and 0 < r["told"] == len(sent[1]["urlList"]) <= r["pages"]
