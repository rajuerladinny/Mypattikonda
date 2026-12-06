"""Residents add a shop the site doesn't have; three phones (two connections) agreeing publish it."""

from sqlalchemy import select

from app.models import Place, PlaceCheck
from app.routers.autofill import RESIDENT_SOURCE

from .test_autofill import _answer, _hdr, nets  # noqa: F401
from .test_seo import site  # noqa: F401


def _add(client, n, **kw):
    body = {"device": f"phone-{n:04d}", "name": "Sri Sai Tailors", "category": "clothing", "landmark": "near the bus stand"} | kw
    return client.post("/api/places/add", json=body, headers=_hdr(n))


def test_options_are_shops_and_local_services(client):
    slugs = {c["slug"] for c in client.get("/api/places/add/options").json()["categories"]}
    assert {"kirana", "clothing", "caterers", "tent-houses"} <= slugs
    assert not slugs & {"hospitals", "police", "banks-atms", "government-offices", "schools", "agri-services"}


def test_added_place_waits_for_two_more_phones(client, db, nets):
    r = _add(client, 1, phone="98480 12345", latitude=15.41, longitude=77.50).json()
    assert r["result"] == "waiting" and r["slug"] is None
    p = db.get(Place, r["id"])
    assert p.status == "draft" and p.source == RESIDENT_SOURCE and p.phone == "98480 12345" and p.latitude == 15.41
    assert client.get(f"/api/places/{p.slug}").status_code == 404  # not public yet
    # It's on the Help check page for others, not for the phone that added it.
    assert any(c["id"] == p.id and c["added_by_resident"] for c in client.get("/api/help-check?device=phone-0002").json()["places"])
    assert all(c["id"] != p.id for c in client.get("/api/help-check?device=phone-0001").json()["places"])
    assert _answer(client, p.id, 2, "yes").json()["result"] is None
    assert _answer(client, p.id, 3, "yes").json()["result"] == "published"
    db.refresh(p)
    assert p.status == "published" and client.get(f"/api/places/{p.slug}").status_code == 200


def test_adding_the_same_place_again_counts_as_a_yes(client, db, nets):
    pid = _add(client, 1).json()["id"]
    assert _add(client, 2, name="Sri Sai  tailors").json()["id"] == pid  # same name, other spacing and case
    assert _add(client, 3, name="SRI SAI TAILORS").json()["result"] == "published"
    assert db.scalar(select(Place).where(Place.id == pid)).status == "published"
    assert _add(client, 4).json() == {"result": "exists", "slug": db.get(Place, pid).slug}


def test_residents_can_say_it_isnt_there(client, db, nets):
    pid = _add(client, 1).json()["id"]
    for n in (2, 3, 4):
        _answer(client, pid, n, "no")
    assert db.get(Place, pid).status == "archived"


def test_refused(client, db, nets):
    assert _add(client, 1, category="hospitals").status_code == 422
    assert _add(client, 1, category="no-such").status_code == 422
    assert _add(client, 1, name="Best deals www.example.com").status_code == 422
    assert _add(client, 1, phone="12345").status_code == 422
    # A location far from the town is dropped, not shown on the wrong map.
    p = db.get(Place, _add(client, 2, name="Far Away Stores", latitude=17.0, longitude=78.5).json()["id"])
    assert p.latitude is None and p.longitude is None
    # The bots' trap field: nothing is saved.
    n = db.scalar(select(Place).where(Place.name_en == "Trap Shop"))
    assert _add(client, 2, name="Trap Shop", website="x").status_code == 200 and n is None
    assert db.scalar(select(Place).where(Place.name_en == "Trap Shop")) is None
    assert db.scalar(select(PlaceCheck).where(PlaceCheck.place_id == p.id)).answer == "yes"


def test_editors_see_resident_added_places(client, db, editor, nets):
    pid = _add(client, 1).json()["id"]
    for n in (2, 3):
        _answer(client, pid, n, "yes")
    kinds = [(c["kind"], c["name"]) for c in client.get("/api/admin/resident-changes", headers=editor).json()]
    assert ("published", "Sri Sai Tailors") in kinds


def test_new_pages_are_known(client, site):  # noqa: F811
    for page, title in (("add-place", "Add a shop or service"), ("volunteer", "editor")):
        r = client.get(f"/{page}")
        assert r.status_code == 200 and title in r.text, page
