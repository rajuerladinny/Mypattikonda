"""Advertise in several towns: one advertiser's banner or morning-card sponsorship copied town by town."""

from datetime import timedelta

from app import services as svc

from .test_ads import _create

ADONI = {"X-Location": "adoni"}
KURNOOL = {"X-Location": "kurnool"}


def _live(client, headers):
    return [a["title"] for a in client.get("/api/ads", params={"placement": "home"}, headers=headers).json()]


def test_banner_copied_into_other_towns(client, editor):
    ad = _create(client, editor)
    client.post(f"/api/admin/ads/{ad['id']}/status/published", headers=editor)
    r = client.post("/api/admin/campaigns", headers=editor, json={
        "kind": "ad", "id": ad["id"], "towns": ["adoni", "kurnool", "pattikonda"], "amount_rupees": 2400, "reference": "UPI 123"})
    assert r.status_code == 201, r.text
    body = r.json()
    assert [(a["town"], a["status"]) for a in body["added"]] == [("adoni", "published"), ("kurnool", "published")]
    # Each town shows its own copy; Anantapur (not chosen) shows nothing.
    for h in ({}, ADONI, KURNOOL):
        assert _live(client, h) == ["Diwali offer: 10% off making charges"]
    assert _live(client, {"X-Location": "anantapur"}) == []
    # The click link of another town's copy names its town, so it works from a plain link.
    adoni_ad = client.get("/api/ads", params={"placement": "home"}, headers=ADONI).json()[0]
    assert adoni_ad["click_url"].endswith("?ooru=adoni")
    assert client.get(adoni_ad["click_url"], follow_redirects=False).status_code == 302
    assert "?" not in client.get("/api/ads", params={"placement": "home"}).json()[0]["click_url"]
    # Copying again doesn't double up.
    again = client.post("/api/admin/campaigns", headers=editor, json={"kind": "ad", "id": ad["id"], "towns": ["adoni"]}).json()
    assert again["added"] == [] and again["skipped"][0]["town"] == "adoni"
    # One overview across towns, with clicks per town.
    camp = next(c for c in client.get("/api/admin/campaigns", headers=editor).json() if c["campaign"] == body["campaign"])
    assert sorted(t["slug"] for t in camp["towns"]) == ["adoni", "kurnool", "pattikonda"] and camp["clicks"] == 1
    # The payment is recorded once, in the town it was copied from.
    pays = client.get("/api/admin/income", headers=editor).json()
    assert any(p["amount_rupees"] == 2400 and "Adoni" in p["note"] for p in pays["payments"])
    # Stop everywhere at once.
    assert sorted(client.post(f"/api/admin/campaigns/{body['campaign']}/status/archived", headers=editor).json()["changed"]) \
        == ["adoni", "kurnool", "pattikonda"]
    assert _live(client, {}) == [] and _live(client, ADONI) == []


def test_deleting_one_copy_keeps_the_shared_banner(client, editor):
    ad = _create(client, editor)
    added = client.post("/api/admin/campaigns", headers=editor, json={"kind": "ad", "id": ad["id"], "towns": ["adoni"]}).json()["added"]
    assert client.delete(f"/api/admin/ads/{ad['id']}", headers=editor).status_code == 204
    adoni = client.get("/api/admin/ads", headers={**editor, **ADONI}).json()
    assert [a["id"] for a in adoni] == [added[0]["id"]]
    assert client.get(adoni[0]["image"]["src"]).status_code == 200


def test_sponsor_copy_respects_each_towns_card(client, editor):
    today = svc.local_today()
    week = {"starts_on": today.isoformat(), "ends_on": (today + timedelta(days=6)).isoformat()}
    client.post("/api/admin/sponsors", headers={**editor, **ADONI}, json={"sponsor_name": "Adoni Cotton Traders", **week})
    s = client.post("/api/admin/sponsors", headers=editor, json={"sponsor_name": "Lakshmi Jewellers", "place_slug": "demo", **week}).json()
    body = client.post("/api/admin/campaigns", headers=editor, json={"kind": "sponsor", "id": s["id"], "towns": ["adoni", "kurnool"]}).json()
    assert {a["town"]: a["status"] for a in body["added"]} == {"adoni": "draft", "kurnool": "published"}
    assert "Adoni Cotton Traders" in body["skipped"][0]["reason"]
    kurnool = client.get("/api/admin/sponsors", headers={**editor, **KURNOOL}).json()
    assert [(k["sponsor_name"], k["place_slug"]) for k in kurnool] == [("Lakshmi Jewellers", None)]


def test_only_admins_and_only_from_the_current_town(client, editor, writer):
    ad = _create(client, editor)
    assert client.post("/api/admin/campaigns", headers=writer, json={"kind": "ad", "id": ad["id"], "towns": ["adoni"]}).status_code == 403
    assert client.get("/api/admin/campaigns", headers=writer).status_code == 403
    assert client.post("/api/admin/campaigns", headers={**editor, **ADONI}, json={"kind": "ad", "id": ad["id"], "towns": ["kurnool"]}).status_code == 404
    assert client.post("/api/admin/campaigns", headers=editor, json={"kind": "ad", "id": ad["id"], "towns": ["nowhere"]}).status_code == 422
    assert client.post("/api/admin/campaigns", headers=editor, json={"kind": "ad", "id": ad["id"], "towns": ["pattikonda"]}).status_code == 422
