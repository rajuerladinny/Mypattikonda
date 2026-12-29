"""Mana Ooru phase 2: each town has its own addresses (/adoni/...), page previews, sitemap and alerts."""

import re

import pytest
from sqlalchemy import delete, update

from app import locations, push
from app import services as svc
from app.models import Location, SiteSetting
from tests.sitemaps import whole_sitemap

INDEX = ('<!doctype html><html lang="en"><head><meta name="description" content="x" /><title>x</title></head>'
         '<body><div id="root"></div></body></html>')


@pytest.fixture
def site(tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text(INDEX)
    settings = svc.get_settings()
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    monkeypatch.setattr(settings, "site_url", "https://manaooru.example")


def _publish_adoni(db):
    db.execute(update(Location).where(Location.slug == "adoni").values(status="published"))
    db.commit()
    locations.refresh(db)


def test_town_pages_live_under_the_town_address(client, site, db):
    _publish_adoni(db)
    page = client.get("/adoni/buses").text
    assert '<meta name="ooru" content="adoni" />' in page
    assert "<title>Adoni bus stand and railway station" in page  # no times yet, so none are promised
    assert '<link rel="canonical" href="https://manaooru.example/adoni/buses" />' in page
    assert 'hreflang="te-IN" href="https://manaooru.example/adoni/buses?lang=te"' in page
    home = client.get("/adoni/").text
    assert re.search(r"<title>Adoni \(ఆదోని\)[^<]*Mana Ooru</title>", home) and '"latitude": 15.63' in home
    assert 'href="/adoni/market-prices"' in home  # crawlable links stay inside the town
    # The default town keeps its plain addresses.
    plain = client.get("/buses").text
    assert '<meta name="ooru" content="pattikonda" />' in plain and "https://manaooru.example/buses\"" in plain


def test_default_town_prefix_redirects_to_the_plain_address(client, site):
    r = client.get("/pattikonda/buses?lang=te", follow_redirects=False)
    assert r.status_code == 301 and r.headers["location"] == "/buses?lang=te"


def test_draft_town_pages_are_kept_out_of_search(client, site):
    page = client.get("/adoni/notices").text
    assert '<meta name="robots" content="noindex, follow" />' in page
    assert "/adoni/" not in whole_sitemap(client)


def test_sitemap_lists_every_live_town(client, site, db):
    _publish_adoni(db)
    xml = whole_sitemap(client)
    assert "<loc>https://manaooru.example/adoni/buses</loc>" in xml
    assert "<loc>https://manaooru.example/buses</loc>" in xml
    assert "<loc>https://manaooru.example/pattikonda" not in xml


def test_unknown_first_part_is_still_a_page_not_a_town(client, site):
    assert client.get("/no-such-town/buses").status_code == 404
    assert client.get("/shops").status_code == 200


def test_alerts_and_qr_codes_open_the_right_town(db, client, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "_deliver", lambda sub, vapid, subject, payload, ttl=0: sent.append(payload["url"]) or "sent")
    with locations.using("adoni"):
        db.add(push.PushSubscription(endpoint="https://fcm.googleapis.com/x", p256dh="k", auth="a", topics=["notices"]))
        db.commit()
        push.send_topic(db, "notices", {"en": "Power cut"}, {"en": "10-2"}, url="/notices")
    assert sent == ["/adoni/notices"]
    svg = client.get("/api/qr.svg?path=/today", headers={"X-Location": "adoni"})
    assert svg.status_code == 200


def test_town_names_cannot_take_page_names():
    assert {"buses", "admin", "api", "assets"} <= locations.RESERVED


def test_whatsapp_bot_answers_for_the_town_named_first(db):
    from app import whatsapp

    assert "518380" in whatsapp.reply_for(db, "pin code")
    assert "/adoni/" not in whatsapp.reply_for(db, "adoni pin code")  # draft towns aren't on the bot
    _publish_adoni(db)
    reply = whatsapp.reply_for(db, "adoni pin code")
    assert "Adoni PIN code 518301, STD code 08512." in reply and "/adoni/directory" in reply
    db.execute(update(Location).where(Location.slug.in_(["anantapur", "vijayawada", "visakhapatnam", "hyderabad"])).values(status="published"))
    db.commit()
    locations.refresh(db)
    assert "STD code 08554." in whatsapp.reply_for(db, "anantapur pin code")
    assert "STD code 0866." in whatsapp.reply_for(db, "vijayawada pin code")
    assert "STD code 0891." in whatsapp.reply_for(db, "visakhapatnam pin code")
    assert "STD code 040." in whatsapp.reply_for(db, "hyderabad pin code")
    db.execute(delete(SiteSetting).where(SiteSetting.key == "town_facts@hyderabad"))  # as in a town just added
    db.commit()
    assert "hasn't been added" in whatsapp.reply_for(db, "hyderabad pin code")
    assert "Adoni weather" in whatsapp.reply_for(db, "adoni weather") or "/adoni/weather" in whatsapp.reply_for(db, "adoni weather")
    assert "Mana Ooru bot" in whatsapp.reply_for(db, "hello")
