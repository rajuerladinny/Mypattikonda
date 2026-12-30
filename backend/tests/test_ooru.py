"""Mana Ooru phase 1: several towns in one app, each with its own content, editors and settings."""

from datetime import timedelta

import pytest
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import StatementError

from app import locations, town_facts, weather
from app.db import NoLocation, current_location
from app.models import Notice, Place, SiteSetting
from app.services import local_now

ADONI = {"X-Location": "adoni"}


def _notice(client, headers, title):
    start = (local_now() - timedelta(hours=1)).isoformat()
    n = client.post("/api/admin/notices", headers=headers, json={"title_en": title, "starts_at": start}).json()
    assert client.post(f"/api/admin/notices/{n['id']}/status/published", headers=headers).status_code == 200
    return n


def _titles(client, headers=None):
    d = client.get("/api/notices", headers=headers or {}).json()
    return {n["title_en"] for n in d["current"] + d["upcoming"]}


def test_town_list_and_current_town(client):
    # Adoni is a draft pilot: reachable, but not on the town picker yet.
    assert [t["slug"] for t in client.get("/api/locations").json()] == ["pattikonda"]
    here = client.get("/api/location")
    assert here.json()["slug"] == "pattikonda" and here.json()["is_default"] is True
    assert "X-Location" in here.headers["vary"]  # caches keep one copy per town
    adoni = client.get("/api/location", headers=ADONI).json()
    assert (adoni["name_te"], adoni["status"], adoni["mandi_market"]) == ("ఆదోని", "draft", "Adoni")
    assert client.get("/api/location", headers={"X-Location": "nowhere"}).status_code == 404
    assert client.get("/api/notices", headers={"X-Location": "nowhere"}).status_code == 404


def test_content_stays_in_its_town(client, editor):
    _notice(client, editor, "Pattikonda water timings")
    _notice(client, {**editor, **ADONI}, "Adoni power cut")
    assert _titles(client) == {"Pattikonda water timings"}
    assert _titles(client, ADONI) == {"Adoni power cut"}
    # Admin lists are per town too.
    assert {n["title_en"] for n in client.get("/api/admin/notices", headers={**editor, **ADONI}).json()} == {"Adoni power cut"}
    # An id from another town is simply not found there.
    pk = client.get("/api/admin/notices", headers=editor).json()[0]["id"]
    assert client.post(f"/api/admin/notices/{pk}/status/draft", headers={**editor, **ADONI}).status_code == 404


def test_same_address_can_exist_in_each_town(client, editor):
    body = {"slug": "sri-lakshmi-medicals", "category_slug": "pharmacies", "name_en": "Sri Lakshmi Medicals"}
    assert client.post("/api/admin/places", headers=editor, json=body).status_code == 201
    assert client.post("/api/admin/places", headers={**editor, **ADONI}, json=body).status_code == 201
    assert client.post("/api/admin/places", headers={**editor, **ADONI}, json=body).status_code == 409


def test_editors_work_only_in_their_town(client, editor, writer):
    # writer@example.com is a Pattikonda editor; ed@example.com is an admin (every town).
    assert client.get("/api/admin/notices", headers=writer).status_code == 200
    assert client.get("/api/admin/notices", headers={**writer, **ADONI}).status_code == 403
    assert client.get("/api/admin/notices", headers={**editor, **ADONI}).status_code == 200
    # An editor added while working on Adoni belongs to Adoni.
    u = client.post("/api/admin/users", headers={**editor, **ADONI}, json={
        "email": "adoni.editor@example.com", "name": "Adoni Editor", "password": "tomato market 2026", "role": "editor"}).json()
    assert u["location"]["slug"] == "adoni"
    token = client.post("/api/admin/login", json={"email": "adoni.editor@example.com", "password": "tomato market 2026"}).json()["token"]
    adoni_ed = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/admin/notices", headers={**adoni_ed, **ADONI}).status_code == 200
    assert client.get("/api/admin/notices", headers=adoni_ed).status_code == 403


def test_settings_that_differ_per_town(client, editor):
    facts = {"facts": [{"key": "pin", "label_en": "PIN code", "value": "518301", "source": "India Post"}]}
    assert client.put("/api/admin/directory/facts", headers={**editor, **ADONI}, json=facts).status_code == 200
    assert client.get("/api/directory", headers=ADONI).json()["facts"][0]["value"] == "518301"
    # Pattikonda keeps its own checked facts.
    assert next(f for f in client.get("/api/directory").json()["facts"] if f["key"] == "pin")["value"] == "518380"


def test_new_town_starts_with_only_its_district_and_state(client, db, monkeypatch):
    # Every town now has its own facts and introduction; a town added later starts without any.
    monkeypatch.delitem(town_facts.TOWNS, "hyderabad")
    db.execute(delete(SiteSetting).where(SiteSetting.key == "town_facts@hyderabad"))
    db.commit()
    facts = client.get("/api/directory", headers={"X-Location": "hyderabad"}).json()["facts"]
    assert [(f["key"], f["value"]) for f in facts] == [("district", "Hyderabad"), ("state", "Telangana")]


def test_weather_and_prices_follow_the_town(db, client):
    seen = []

    class FakeClient:
        def get(self, url, params):
            seen.append(params)
            raise RuntimeError("offline")

    with locations.using("adoni"):
        assert weather.cache_key() == "weather_cache@adoni"
        with pytest.raises(RuntimeError):
            weather.fetch_raw(FakeClient())
    assert seen == [{"lat": 15.63, "lon": 77.28}]
    assert client.get("/api/market-prices", headers=ADONI).json()["market"] == "Adoni"
    assert client.get("/api/market-prices").json()["market"] == "Pattikonda"


def test_database_filter_covers_reads_updates_and_counts(db):
    pattikonda_places = db.scalar(select(func.count()).select_from(Place))
    assert pattikonda_places > 0
    anantapur = locations.get("anantapur")
    own = db.scalar(select(func.count()).select_from(Place).where(Place.location_id == anantapur.id)
                    .execution_options(all_locations=True))
    with locations.using("anantapur"):
        assert db.scalar(select(func.count()).select_from(Place)) == own < pattikonda_places
        assert all(p.location_id == anantapur.id for p in db.scalars(select(Place)).all())
        pattikonda_id = locations.get("pattikonda").id
        assert db.get(Place, db.scalar(select(Place.id).where(Place.location_id == pattikonda_id)
                                       .execution_options(all_locations=True).limit(1))) is None
        # A bulk change made for Anantapur can't touch Pattikonda's rows.
        assert db.execute(update(Place).values(summary="changed")).rowcount == own
        db.add(Notice(title_en="Anantapur only", starts_at=local_now()))
        db.commit()
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Place).where(Place.summary == "changed")) == 0  # Pattikonda's untouched
    assert db.scalar(select(Notice).where(Notice.title_en == "Anantapur only")) is None
    # Shared tables (settings, categories, prices) are not filtered.
    db.add(SiteSetting(key="test", value={}))
    db.commit()
    with locations.using("anantapur"):
        assert db.get(SiteSetting, "test") is not None


def test_writing_town_content_without_a_town_fails_loudly(db):
    token = current_location.set(None)
    try:
        db.add(Notice(title_en="Which town?", starts_at=local_now()))
        with pytest.raises(StatementError) as err:
            db.flush()
        assert isinstance(err.value.orig, NoLocation)
    finally:
        db.rollback()
        current_location.reset(token)


def test_links_and_beacons_carry_the_town(client, editor):
    # Images and beacons can't send headers, so ?ooru= works too.
    assert client.get("/api/location?ooru=adoni").json()["slug"] == "adoni"
    # A private link made for an Adoni shop opens in Adoni on any phone.
    body = {"slug": "adoni-shop", "category_slug": "pharmacies", "name_en": "Adoni Medicals"}
    client.post("/api/admin/places", headers={**editor, **ADONI}, json=body)
    url = client.post("/api/admin/places/adoni-shop/owner-link", headers={**editor, **ADONI}).json()["url"]
    assert "/adoni/owner#" in url
    key = url.split("#", 1)[1]
    assert client.get("/api/owner/me", headers={"X-Owner-Key": key, **ADONI}).status_code == 200
    assert client.get("/api/owner/me", headers={"X-Owner-Key": key}).status_code == 401  # not a Pattikonda shop
    # Pattikonda links stay as they were.
    assert "/owner#" in client.post("/api/admin/places/demo/owner-link", headers=editor).json()["url"].replace("http://localhost:8000", "")
