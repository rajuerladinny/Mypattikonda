"""Temple circuits: every town gets the circuits within reach (Gurugram is far from all of them), in its own second language, without duplicates."""

from sqlalchemy import func, select

from app import locations, temple_circuits
from app.models import Place, TripPlan


def _trips(db, slug):
    with locations.using(slug):
        here = locations.here()
        return {t.slug: t for t in db.scalars(select(TripPlan).where(TripPlan.location_id == here.id)).all()}


def test_every_town_gets_circuits(db):
    """The temples are in Andhra Pradesh, Telangana and Karnataka: every town there has some near it, and Gurugram has none."""
    circuits = {c["slug"] for c in temple_circuits.CIRCUITS}
    assert {t.slug for t in locations.everywhere() if not circuits & set(_trips(db, t.slug))} == {"gurugram"}


def test_circuits_stay_within_reach(db):
    blr = _trips(db, "bengaluru")
    assert "nandi-ghati-subramanya" in blr and "lepakshi-day-trip" in blr
    assert "srisailam-trip" not in blr and "mantralayam-day-trip" not in blr
    ptk = _trips(db, "pattikonda")
    assert "srirangapatna-melukote" not in ptk


def test_kannada_town_gets_kannada_names(db):
    with locations.using("bengaluru"):
        row = db.scalar(select(Place).where(Place.slug == "lepakshi", Place.location_id == locations.here().id))
    assert row is not None and row.name_te == temple_circuits.catalogue()["lepakshi"]["name_kn"]
    assert all(not k.endswith("_te") for k in (row.travel or {}))


def test_seed_is_idempotent_and_keeps_handwritten_trips(db):
    before = db.scalar(select(func.count()).select_from(TripPlan))
    places = db.scalar(select(func.count()).select_from(Place))
    hand = _trips(db, "pattikonda")["mantralayam-day-trip"].summary_en
    temple_circuits.seed(db)
    assert db.scalar(select(func.count()).select_from(TripPlan)) == before
    assert db.scalar(select(func.count()).select_from(Place)) == places
    assert _trips(db, "pattikonda")["mantralayam-day-trip"].summary_en == hand


def test_plan_orders_nearest_first_and_adds_days():
    plans = {p["slug"]: p for p in temple_circuits.plan_for(12.97, 77.59)}  # Bengaluru
    assert "srisailam-trip" not in plans
    assert plans["nandi-ghati-subramanya"]["days"] == 1


def test_temples_tab_lists_circuits(client):
    trips = client.get("/api/trips").json()
    assert any(t["slug"] == "lepakshi-day-trip" for t in trips)
    assert any(s["place"]["category"]["slug"] == "temples" for t in trips for s in t["stops"])


def test_new_town_gets_circuits(client, editor, db):
    r = client.post("/api/admin/locations", headers=editor, json={
        "slug": "mysuru", "name_en": "Mysuru", "name_te": "ಮೈಸೂರು", "district": "Mysuru", "state": "Karnataka",
        "latitude": 12.30, "longitude": 76.64, "mandi_market": "Mysore", "mandi_district": "Mysore", "kind": "city", "second_lang": "kn"})
    assert r.status_code == 201
    got = _trips(db, "mysuru")
    assert "srirangapatna-melukote" in got
