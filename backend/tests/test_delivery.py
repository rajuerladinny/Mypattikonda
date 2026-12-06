"""Shop delivery areas, doctors seeing patients now (and by area), and rental highlights."""

from datetime import datetime
from zoneinfo import ZoneInfo

from app import services as svc

BLR = {"X-Location": "bengaluru"}
IST = ZoneInfo("Asia/Kolkata")


def _shop(client, hdr, slug, area, delivers=None):
    body = {"slug": slug, "category_slug": "pharmacies", "name_en": slug.replace("-", " ").title(), "town_slug": area}
    if delivers is not None:
        body["delivery_area_slugs"] = delivers
    r = client.post("/api/admin/places", headers=hdr, json=body)
    assert r.status_code == 201, r.text
    client.post(f"/api/admin/places/{slug}/status/published", headers=hdr)
    return r.json()


def test_area_shows_shops_that_deliver_there(client, editor):
    hdr = {**editor, **BLR}
    made = _shop(client, hdr, "itpl-medicals", "whitefield", ["koramangala", "jayanagar", "whitefield"])
    assert sorted(made["delivery_area_slugs"]) == ["jayanagar", "koramangala"]  # its own area is not repeated
    _shop(client, hdr, "jayanagar-chemists", "jayanagar")
    kor = client.get("/api/places?area=koramangala", headers=BLR).json()["items"]
    assert [p["slug"] for p in kor] == ["itpl-medicals"]
    assert [a["slug"] for a in kor[0]["delivers_to"]] == ["jayanagar", "koramangala"]  # by name
    jay = client.get("/api/places?area=jayanagar", headers=BLR).json()
    assert sorted(p["slug"] for p in jay["items"]) == ["itpl-medicals", "jayanagar-chemists"] and jay["total"] == 2
    assert [p["slug"] for p in client.get("/api/places?area=whitefield", headers=BLR).json()["items"]] == ["itpl-medicals"]
    # Editing without the field keeps the list; sending an empty list clears it.
    put = {"slug": "itpl-medicals", "category_slug": "pharmacies", "name_en": "ITPL Medicals", "town_slug": "whitefield"}
    assert len(client.put("/api/admin/places/itpl-medicals", headers=hdr, json=put).json()["delivery_area_slugs"]) == 2
    client.put("/api/admin/places/itpl-medicals", headers=hdr, json={**put, "delivery_area_slugs": []})
    assert client.get("/api/places?area=koramangala", headers=BLR).json()["items"] == []


def test_delivery_areas_belong_to_the_town(client, editor):
    hdr = {**editor, **BLR}
    body = {"slug": "x-shop", "category_slug": "pharmacies", "name_en": "X", "delivery_area_slugs": ["pattikonda-village-nope"]}
    assert client.post("/api/admin/places", headers=hdr, json=body).status_code == 422
    # Bengaluru's areas are unknown in Pattikonda.
    assert client.post("/api/admin/places", headers=editor, json={**body, "delivery_area_slugs": ["whitefield"]}).status_code == 422


def _doctor(client, hdr, name, hours, place=None):
    body = {"name": name, "specialty": "general", "opd_hours_spec": hours, **({"place_slug": place} if place else {})}
    r = client.post("/api/admin/doctors", headers=hdr, json=body)
    assert r.status_code == 201, r.text
    client.post(f"/api/admin/doctors/{r.json()['id']}/status/published", headers=hdr)


def test_doctors_seeing_patients_now_and_by_area(client, editor, monkeypatch):
    hdr = {**editor, **BLR}
    _shop(client, hdr, "whitefield-clinic", "whitefield")
    _doctor(client, hdr, "Dr. Morning", "Mon-Sat 10:00-13:00", "whitefield-clinic")
    _doctor(client, hdr, "Dr. Evening", "Mon-Sat 17:00-20:00")
    _doctor(client, hdr, "Dr. No Hours", "")
    monkeypatch.setattr(svc, "local_now", lambda: datetime(2026, 11, 23, 11, 0, tzinfo=IST))  # Monday 11 am
    assert len(client.get("/api/doctors", headers=BLR).json()) == 3
    now = client.get("/api/doctors", headers=BLR, params={"open_now": "true"}).json()
    assert [d["name"] for d in now] == ["Dr. Morning"]  # no hours = not shown as available
    wf = client.get("/api/doctors", headers=BLR, params={"area": "whitefield"}).json()
    assert [d["name"] for d in wf] == ["Dr. Morning"]
    assert client.get("/api/doctors", headers=BLR, params={"area": "koramangala"}).json() == []
    assert client.get("/api/doctors", headers=BLR, params={"area": "Bad Slug"}).status_code == 422


def test_rental_highlight_is_marked_for_editors(client, editor):
    import json
    post = {"deal": "rent", "kind": "pg", "title": "PG for men, Koramangala", "description": "Food included, near the bus stop.",
            "contact_name": "Owner", "contact_phone": "9876543210", "agree": True, "town_slug": "koramangala", "price_rupees": 9000}
    r = client.post("/api/property", headers=BLR, data={"data": json.dumps(post)})
    assert r.status_code == 201, r.text
    ref = r.json()["reference"]
    assert client.post("/api/highlight", headers=BLR, json={"kind": "property", "reference": ref, "payment_ref": "UPI12345"}).json() == {"ok": True}
    rows = client.get("/api/admin/highlights", headers={**editor, **BLR}).json()
    assert [(r["reference"], r["rental"]) for r in rows] == [(ref, True)]
    assert client.get("/api/admin/highlights", headers=editor).json() == []  # Pattikonda's editors don't see it
