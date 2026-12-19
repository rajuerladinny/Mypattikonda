"""'I'm at this shop': positions for the Kodigehalli local lists from phones standing there."""

import pytest

from app import services as svc

BLR = "bengaluru"
SHOP = "ChIJHzz7gF8RrjsRWqB2fPIMgJo"
AT = (13.00490, 77.73040)


@pytest.fixture
def nets(monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)


def _tip(client, n, lat=AT[0], lon=AT[1], acc=12, town=BLR, net=None, headers=None):
    h = {"X-Forwarded-For": f"10.0.1.{n if net is None else net}", "X-Location": town, **(headers or {})}
    return client.post(f"/api/local-positions/{SHOP}", json={"device": f"phone-{n:04d}", "lat": lat, "lon": lon, "accuracy": acc}, headers=h)


def _saved(client):
    return client.get("/api/local-positions", headers={"X-Location": BLR}).json()


def test_two_phones_on_two_connections_agree(client, nets):
    assert _tip(client, 1).json() == {"saved": False, "by": None, "needed": 1}
    assert _tip(client, 1).json()["saved"] is False  # the same phone twice counts once
    assert _tip(client, 2, net=1).json()["saved"] is False  # a second phone on the same connection is not enough
    assert _saved(client) == {}
    got = _tip(client, 3, lat=AT[0] + 0.0001).json()  # about 11 m away
    assert got["saved"] is True and got["by"] == "residents"
    lat, lon = _saved(client)[SHOP]
    assert abs(lat - (AT[0] + 0.00003)) < 0.0001 and abs(lon - AT[1]) < 0.00001


def test_far_apart_reports_do_not_agree(client, nets):
    _tip(client, 1)
    assert _tip(client, 2, lat=AT[0] + 0.001).json()["saved"] is False  # about 110 m away
    assert _saved(client) == {}


def test_poor_fix_far_away_and_other_towns_are_refused(client, nets):
    assert _tip(client, 1, acc=120).status_code == 422
    assert _tip(client, 1, lat=12.90, lon=77.60).status_code == 422  # central Bengaluru, not Kodigehalli
    assert _tip(client, 1, town="pattikonda").status_code == 404
    assert client.get("/api/local-positions").json() == {}


def test_editor_saves_at_once_residents_cannot_move_it_and_editor_can_remove(client, nets, editor):
    got = _tip(client, 9, headers=editor).json()
    assert got == {"saved": True, "by": "editor", "needed": 0}
    _tip(client, 1, lat=AT[0] + 0.002)
    _tip(client, 2, lat=AT[0] + 0.002)
    assert abs(_saved(client)[SHOP][0] - AT[0]) < 0.00001  # the editor's position stays
    changes = client.get("/api/admin/resident-changes", headers={**editor, "X-Location": BLR}).json()
    assert any(c["kind"] == "position" and c["slug"] == SHOP for c in changes)
    assert client.delete(f"/api/admin/local-positions/{SHOP}", headers={**editor, "X-Location": BLR}).status_code == 200
    assert _saved(client) == {}


# --- Area reference lists (data/places/<area>.json) in the database, with where each position came from ---

from app import area_places  # noqa: E402
from app import locations  # noqa: E402
from app.models import AreaPlace  # noqa: E402
from sqlalchemy import select  # noqa: E402



def _area(client):
    return client.get("/api/area-places?area=kodigehalli", headers={"X-Location": BLR}).json()["positions"]


def test_area_files_load_every_place_with_its_source(db):
    files = area_places.files()
    assert len(files["kodigehalli"]["places"]) >= 379 and "ayyappa-nagar" in files
    for area, data in files.items():
        assert data["town"] == BLR and data["area"] == area
        assert len({p["id"] for p in data["places"]}) == len(data["places"])  # ids are unique within an area
        for p in data["places"]:
            assert p["list"] in ("retail", "places", "education") and p["band"] > 0
            assert ("lat" in p) == ("pos" in p) == ("acc" in p)
            if "pos" in p:
                assert p["pos"] in area_places.TRUST and p["acc"] <= 210
    assert sorted(area_places.sync(db)) == sorted(f"area {a}: {len(d['places'])} added, 0 updated, 0 retired" for a, d in files.items())
    assert area_places.sync(db) == []  # nothing changed the second time


def test_sync_updates_and_retires(db, monkeypatch):
    real = area_places.files()["kodigehalli"]
    area_places.sync(db)
    fake = {**real, "places": [{**real["places"][0], "name": "Renamed"}, *real["places"][2:]]}
    monkeypatch.setattr(area_places, "files", lambda: {"kodigehalli": fake})
    assert area_places.sync(db) == ["area kodigehalli: 0 added, 1 updated, 1 retired"]  # other areas untouched
    with locations.using(BLR):
        gone = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == real["places"][1]["id"]))
        assert gone.active is False


def test_area_positions_follow_the_trust_order(client, db, nets, editor):
    area_places.sync(db)
    got = _area(client)
    placed = [p for p in area_places.files()["kodigehalli"]["places"] if "pos" in p and not p.get("check")]
    assert len(got) == len(placed) and SHOP not in got
    pilot = next(p for p in placed if p["pos"] == "pilot")
    assert got[pilot["id"]][2:] == ["pilot", 10]
    assert {v[2] for v in got.values()} == {"pilot", "osm", "overture", "estimate"}
    _tip(client, 9, headers=editor)  # an editor stands at a shop the file has no position for
    assert _area(client)[SHOP] == [round(AT[0], 5), round(AT[1], 5), "editor", 15]
    assert client.get("/api/area-places", headers={"X-Location": "pattikonda"}).json()["positions"] == {}


def test_coverage_counts_and_walking_list(client, db, editor):
    area_places.sync(db)
    assert client.get("/api/admin/area-places/coverage", headers={"X-Location": BLR}).status_code in (401, 403)
    got = client.get("/api/admin/area-places/coverage", headers={**editor, "X-Location": BLR}).json()
    places = [p for p in area_places.files()["kodigehalli"]["places"] if not p.get("check")]
    assert sum(got["total"].values()) == len(places)
    assert got["waiting"] == sum(1 for p in area_places.files()["kodigehalli"]["places"] if p.get("check"))
    assert got["total"]["exact"] == sum(1 for p in places if p.get("acc", 999) <= 50)
    assert got["total"]["estimate"] == sum(1 for p in places if 50 < p.get("acc", 0))
    bands = [w["band"] for w in got["walk"]]
    assert bands == sorted(bands) and len(got["walk"]) == got["total"]["estimate"] + got["total"]["none"]
    assert set(got["categories"]["apartments"]) == {"exact", "estimate", "none"}


def test_photo_positions_are_for_editors_and_beat_residents(client, db, nets, editor):
    area_places.sync(db)
    assert _tip(client, 1, headers=None).json()["saved"] is False
    body = {"device": "phone-0009", "lat": AT[0], "lon": AT[1], "accuracy": 20, "via": "photo"}
    h = {"X-Forwarded-For": "10.0.1.9", "X-Location": BLR}
    assert client.post(f"/api/local-positions/{SHOP}", json=body, headers=h).status_code == 403  # residents can't
    assert client.post(f"/api/local-positions/{SHOP}", json=body, headers={**h, **editor}).json()["saved"] is True
    assert _area(client)[SHOP][2:] == ["photo", 20]
    _tip(client, 2, lat=AT[0] + 0.002)
    _tip(client, 3, lat=AT[0] + 0.002)
    assert _area(client)[SHOP][0] == round(AT[0], 5)  # two residents agreeing elsewhere don't move it


# --- One-time owner pin links ---

def _make_link(client, editor, ref=SHOP):
    return client.post("/api/admin/pin-links", json={"ref_id": ref}, headers={**editor, "X-Location": BLR})


def test_owner_pin_link_saves_once_and_beats_residents(client, db, nets, editor):
    area_places.sync(db)
    assert client.post("/api/admin/pin-links", json={"ref_id": SHOP}, headers={"X-Location": BLR}).status_code in (401, 403)
    got = _make_link(client, editor).json()
    assert got["name"] == "Kaveri Provision Store" and "/bengaluru/pin#" in got["url"]
    key = got["url"].split("#", 1)[1]
    h = {"X-Location": BLR, "X-Pin-Key": key}
    assert client.get("/api/pin-link", headers=h).json()["name"] == "Kaveri Provision Store"
    assert client.post("/api/pin-link", json={"lat": AT[0], "lon": AT[1], "accuracy": 90}, headers=h).status_code == 422
    assert client.post("/api/pin-link", json={"lat": 12.90, "lon": 77.60, "accuracy": 10}, headers=h).status_code == 422
    assert client.post("/api/pin-link", json={"lat": AT[0], "lon": AT[1], "accuracy": 10}, headers=h).json()["saved"] is True
    assert _area(client)[SHOP] == [round(AT[0], 5), round(AT[1], 5), "owner", 15]
    assert client.get("/api/pin-link", headers=h).status_code == 404  # used once
    assert client.post("/api/pin-link", json={"lat": AT[0], "lon": AT[1], "accuracy": 10}, headers=h).status_code == 404
    _tip(client, 2, lat=AT[0] + 0.002)
    _tip(client, 3, lat=AT[0] + 0.002)
    assert _area(client)[SHOP][2] == "owner"  # residents don't move the owner's pin


def test_pin_links_expire_are_replaced_and_need_a_listed_place(client, db, editor, monkeypatch):
    area_places.sync(db)
    assert _make_link(client, editor, ref="not-a-listed-place").status_code == 404
    first = _make_link(client, editor).json()["url"].split("#", 1)[1]
    second = _make_link(client, editor).json()["url"].split("#", 1)[1]
    assert client.get("/api/pin-link", headers={"X-Location": BLR, "X-Pin-Key": first}).status_code == 404  # replaced
    assert client.get("/api/pin-link", headers={"X-Location": BLR, "X-Pin-Key": second}).status_code == 200
    assert client.get("/api/pin-link", headers={"X-Location": BLR}).status_code == 404  # no key
    later = svc.local_today() + __import__("datetime").timedelta(days=15)
    monkeypatch.setattr(svc, "local_today", lambda: later)
    assert client.get("/api/pin-link", headers={"X-Location": BLR, "X-Pin-Key": second}).status_code == 404  # expired


CHECK = {"id": "ovt-test-check-apartment", "name": "Test Meadows Apartment", "category": "apartments", "type": "apartment",
         "area": "Kodigehalli", "band": 750, "list": "places", "lat": 13.0080, "lon": 77.7350, "pos": "overture", "acc": 50,
         "check": True}


@pytest.fixture
def with_check(db, monkeypatch):
    real = area_places.files()["kodigehalli"]
    fake = {**real, "places": [p for p in real["places"] if not p.get("check")] + [CHECK]}
    monkeypatch.setattr(area_places, "files", lambda: {"kodigehalli": fake})
    area_places.sync(db)


def _checks(client, n):
    return client.get(f"/api/area-checks?device=phone-{n:04d}", headers={"X-Location": BLR}).json()


def _answer(client, n, answer, net=None, headers=None):
    h = {"X-Location": BLR, "X-Forwarded-For": f"10.0.0.{net if net is not None else n}", **(headers or {})}
    return client.post(f"/api/area-checks/{CHECK['id']}", json={"device": f"phone-{n:04d}", "answer": answer}, headers=h)


def test_check_apartments_wait_until_three_phones_on_two_connections_say_yes(client, with_check, nets):
    assert CHECK["id"] not in _area(client)  # not on the site yet
    got = _checks(client, 1)
    assert got["waiting"] == 1 and got["needed"] == 3 and got["places"][0]["id"] == CHECK["id"]
    assert got["places"][0]["map_url"].startswith("https://www.openstreetmap.org/")
    assert _answer(client, 1, "yes").json()["result"] is None
    assert _checks(client, 1)["places"] == []  # this phone answered; others still see it
    assert _answer(client, 2, "yes", net=1).json()["result"] is None
    assert _answer(client, 2, "yes", net=1).json()["yes"] == 2  # the same phone twice counts once
    got = _answer(client, 3, "yes", net=1).json()
    assert got["result"] is None  # three phones, but one connection
    assert _answer(client, 4, "yes").json()["result"] == "confirmed"
    body = client.get("/api/area-places?area=kodigehalli", headers={"X-Location": BLR}).json()
    assert body["confirmed"] == [CHECK["id"]] and body["positions"][CHECK["id"]][2] == "overture"
    assert _checks(client, 9)["waiting"] == 0
    assert _answer(client, 5, "no").status_code == 404  # already decided


def test_check_apartments_residents_can_hide_and_editors_decide_at_once(client, db, with_check, nets, editor):
    for n in (1, 2, 3):
        _answer(client, n, "no")
    with locations.using(BLR):
        row = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == CHECK["id"]))
        assert row.decided == "hidden"
        row.decided = None
        db.commit()
    assert _answer(client, 9, "yes", headers=editor).json() == {"result": "confirmed", "by": "editor"}
    area_places.sync(db)  # a later start-up keeps the decision
    assert client.get("/api/area-places", headers={"X-Location": BLR}).json()["confirmed"] == [CHECK["id"]]
    assert client.get("/api/area-checks?device=phone-0001", headers={"X-Location": "pattikonda"}).json()["places"] == []
    assert _answer(client, 1, "maybe").status_code == 422


# ---------- residents add an apartment the lists miss ----------

def _add(client, n, name, lat=AT[0], lon=AT[1], acc=15, net=None, headers=None, town=BLR):
    h = {"X-Location": town, "X-Forwarded-For": f"10.0.2.{net if net is not None else n}", **(headers or {})}
    return client.post("/api/area-apartments", headers=h,
                       json={"device": f"phone-{n:04d}", "name": name, "lat": lat, "lon": lon, "accuracy": acc})


def test_a_resident_adds_an_apartment_and_neighbours_confirm_it(client, db, with_check, nets):
    got = _add(client, 1, "  Lakeview   Nest ").json()
    assert got["result"] == "waiting" and got["yes"] == 1 and got["needed"] == 3 and got["name"] == "Lakeview Nest"
    ref = got["id"]
    assert ref.startswith("added-lakeview-nest-")
    assert _add(client, 1, "Lakeview Nest Apartments").json()["yes"] == 1  # same phone, same place (name variant)
    card = next(p for p in _checks(client, 2)["places"] if p["id"] == ref)
    assert card["added"] is True and card["band"] == 100 and card["lat"] == round(AT[0], 4)
    assert _checks(client, 1)["places"] == [p for p in _checks(client, 1)["places"] if p["id"] != ref]  # answered
    again = _add(client, 2, "lakeview nest").json()  # another phone adding the same name counts as a second "yes"
    assert again["id"] == ref and again["yes"] == 2 and again["existing"] is True and again["result"] == "waiting"
    h = {"X-Location": BLR, "X-Forwarded-For": "10.0.2.3"}
    assert client.post(f"/api/area-checks/{ref}", json={"device": "phone-0003", "answer": "yes"}, headers=h).json()["result"] == "confirmed"
    body = client.get("/api/area-places?area=kodigehalli", headers={"X-Location": BLR}).json()
    row = next(a for a in body["added"] if a["id"] == ref)
    assert row["name"] == "Lakeview Nest" and row["category"] == "apartments" and row["pos"] == "residents"
    assert body["positions"][ref][:2] == [round(AT[0], 4), round(AT[1], 4)]
    area_places.sync(db)  # a later start-up doesn't retire it (it isn't in the file)
    assert any(a["id"] == ref for a in client.get("/api/area-places", headers={"X-Location": BLR}).json()["added"])
    assert _add(client, 4, "Lakeview Nest").json() == {"result": "listed", "id": ref, "name": "Lakeview Nest"}


def test_adding_an_apartment_already_listed_points_to_it(client, with_check, nets):
    listed = next(p for p in area_places.files()["kodigehalli"]["places"] if p["category"] == "apartments" and not p.get("check"))
    got = _add(client, 1, listed["name"].upper()).json()
    assert got == {"result": "listed", "id": listed["id"], "name": listed["name"]}


def test_adding_an_apartment_refuses_rough_far_and_odd_entries(client, with_check, nets, editor):
    assert _add(client, 1, "Green Nest", acc=400, net=11).status_code == 422  # too rough to be standing there
    assert _add(client, 1, "Green Nest", lat=12.90, lon=77.60, net=12).status_code == 422  # central Bengaluru
    assert _add(client, 1, "Call 9876543210", net=13).status_code == 422
    assert _add(client, 1, "www.example.com", net=14).status_code == 422
    assert _add(client, 1, "The Apartments", net=15).status_code == 422  # no name of its own
    assert _add(client, 1, "Green Nest", town="pattikonda", net=16).status_code == 404
    for i, name in enumerate(("Nest One", "Nest Two", "Nest Three")):
        assert _add(client, 5, name, net=20 + i).json()["result"] == "waiting"
    assert _add(client, 5, "Nest Four", net=30).status_code == 429  # a few still waiting from this phone
    got = _add(client, 9, "Nest Four", headers=editor).json()
    assert got["result"] == "confirmed" and got["by"] == "editor"


def test_everyone_sees_how_complete_each_category_is(client, with_check, nets):
    got = client.get("/api/area-coverage?area=kodigehalli", headers={"X-Location": BLR}).json()
    k = got["categories"]["kirana"]
    assert k["listed"] == k["exact"] + k["estimate"] + k["none"] > 0 and k["waiting"] == 0
    assert got["categories"]["apartments"]["waiting"] == 1 and got["exact_within_m"] == 50
    for n in (1, 2, 3):
        _answer(client, n, "yes")
    after = client.get("/api/area-coverage", headers={"X-Location": BLR}).json()["categories"]["apartments"]
    assert after["waiting"] == 0 and after["confirmed_30d"] == 1
    assert after["listed"] == got["categories"]["apartments"]["listed"] + 1
    assert client.get("/api/area-coverage", headers={"X-Location": "pattikonda"}).json()["categories"] == {}


def _add_shop(client, n, name, category="kirana", lat=AT[0], lon=AT[1], net=None, headers=None):
    h = {"X-Location": BLR, "X-Forwarded-For": f"10.0.3.{net if net is not None else n}", **(headers or {})}
    return client.post("/api/area-shops", headers=h, json={"device": f"phone-{n:04d}", "name": name, "category": category,
                                                           "lat": lat, "lon": lon, "accuracy": 15})


def test_a_resident_or_owner_adds_a_shop_and_branches_stay_apart(client, db, with_check, nets):
    got = _add_shop(client, 1, "Sri Lakshmi Provision Stores").json()
    assert got["result"] == "waiting" and got["yes"] == 1
    ref = got["id"]
    assert _add_shop(client, 2, "Sri Lakshmi Provision").json()["id"] == ref  # "Stores" or not, the same shop
    far = _add_shop(client, 3, "Sri Lakshmi Provision", lat=AT[0] + 0.01).json()  # about 1.1 km away: another branch
    assert far["id"] != ref and far["yes"] == 1
    assert _add_shop(client, 4, "Sri Lakshmi Provision", category="bakeries").json()["id"] not in (ref, far["id"])
    card = next(p for p in _checks(client, 9)["places"] if p["id"] == ref)
    assert card["category"] == "kirana" and card["added"] is True
    h = {"X-Location": BLR, "X-Forwarded-For": "10.0.3.50"}
    assert client.post(f"/api/area-checks/{ref}", json={"device": "phone-0050", "answer": "yes"}, headers=h).json()["result"] == "confirmed"
    row = next(a for a in client.get("/api/area-places", headers={"X-Location": BLR}).json()["added"] if a["id"] == ref)
    assert row["list"] == "retail" and row["category"] == "kirana" and row["type"] == "grocery"
    assert _add_shop(client, 1, "Anything", category="banks-atms").status_code == 422  # not a shop kind we take
    kirana = client.get("/api/area-coverage", headers={"X-Location": BLR}).json()["categories"]["kirana"]
    assert kirana["added_by_residents"] == 2  # both branches; the lists credit neighbours
    fix = _add_shop(client, 6, "Sai Mobile Repair", category="repairs-services").json()
    row = next(a for a in client.get("/api/area-checks", params={"device": "phone-0099"}, headers={"X-Location": BLR}).json()["places"] if a["id"] == fix["id"])
    assert row["category"] == "repairs-services"
    from app.routers.positions import shop_type
    assert shop_type("repairs-services", "Lakshmi Ladies Tailor") == "tailor" and shop_type("repairs-services", "Steam Iron Point") == "laundry"
    assert shop_type("repairs-services", "Ganesh Works") == "repair" and shop_type("kirana", "Anything") == "grocery"


def _ask(client, n, name, town=BLR):
    return client.post("/api/area-requests", headers={"X-Location": town, "X-Forwarded-For": f"10.0.4.{n}"},
                       json={"device": f"phone-{n:04d}", "name": name})


def test_residents_outside_ask_for_their_area_counted_once_per_phone(client, db, nets):
    assert _ask(client, 1, "HSR Layout").json()["count"] == 1
    assert _ask(client, 1, "hsr  layout").json()["count"] == 1  # the same phone again
    got = _ask(client, 2, "HSR").json()  # "Layout" or not, the same area; shown as first typed
    assert got["name"] == "HSR Layout" and got["count"] == 2
    _ask(client, 3, "Whitefield")
    top = client.get("/api/area-requests", headers={"X-Location": BLR}).json()
    assert top["areas"] == [{"name": "HSR Layout", "count": 2}, {"name": "Whitefield", "count": 1}] and top["kept_days"] == 180
    assert _ask(client, 4, "www.example.com").status_code == 422
    assert _ask(client, 4, "12345").status_code == 422
    assert _ask(client, 4, "Whitefield", town="pattikonda").status_code == 404
    from app import retention
    from app.models import AreaRequest
    with locations.using(BLR):
        for r in db.scalars(select(AreaRequest)):
            r.day = r.day - __import__("datetime").timedelta(days=retention.REQUEST_DAYS + 1)
        db.commit()
    assert retention.run(db)["area-requests"] == 3
    assert client.get("/api/area-requests", headers={"X-Location": BLR}).json()["areas"] == []


# ---------- "Not here / closed" ----------

def _gone(client, ref, n, net=None, headers=None, reason="closed"):
    h = {"X-Location": BLR, "X-Forwarded-For": f"10.0.3.{net if net is not None else n}", **(headers or {})}
    return client.post(f"/api/area-gone/{ref}", json={"device": f"phone-{n:04d}", "reason": reason}, headers=h)


def test_three_phones_on_two_connections_hide_a_closed_place_and_an_editor_restores_it(client, db, nets, editor):
    area_places.sync(db)
    ref = next(p["id"] for p in area_places.files()["kodigehalli"]["places"] if p["id"].startswith("osm-"))
    gone = lambda: client.get("/api/area-places", headers={"X-Location": BLR}).json()["gone"]  # noqa: E731
    assert _gone(client, ref, 1).json() == {"hidden": False, "reports": 1, "needed": 3}
    assert _gone(client, ref, 1, reason="moved").json()["reports"] == 1  # the same phone counts once
    # A phone can take its report back.
    assert client.delete(f"/api/area-gone/{ref}?device=phone-0001", headers={"X-Location": BLR}).json()["reports"] == 0
    for n in (1, 2, 3):
        got = _gone(client, ref, n, net=7).json()
    assert got == {"hidden": False, "reports": 3, "needed": 3}  # three phones, one connection
    assert ref not in gone()
    assert _gone(client, ref, 4).json()["hidden"] is True
    assert gone() == [ref]
    area_places.sync(db)  # a later start-up keeps it hidden
    assert gone() == [ref]
    changes = client.get("/api/admin/resident-changes", headers={**editor, "X-Location": BLR}).json()
    assert any(c["kind"] == "gone" and c["slug"] == ref and c["after"] == "residents" for c in changes)
    assert client.post(f"/api/admin/area-gone/{ref}/restore", headers={**editor, "X-Location": BLR}).status_code == 200
    assert gone() == []
    # An editor hides at once; other towns, unknown places and odd reasons are refused.
    assert _gone(client, ref, 9, headers=editor).json()["by"] == "editor"
    assert _gone(client, "osm-node-0", 5).status_code == 404
    assert _gone(client, ref, 5, reason="rude").status_code == 422
    assert client.post(f"/api/area-gone/{ref}", json={"device": "phone-0005", "reason": "closed"},
                       headers={"X-Location": "pattikonda"}).status_code == 404
