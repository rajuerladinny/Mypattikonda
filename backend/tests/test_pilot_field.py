"""Pilot fieldwork: research leads from the review sheet, street survey, and the apartment overview."""
from app import locations
from app import services as svc
from app.models import Category, FieldLead, Place, Society
from app.pilot import PILOT

BLR = {"X-Location": "bengaluru"}
LAT, LNG = PILOT["lat"], PILOT["lng"]
HEADER = ("ID,Category,Candidate,Survey area hint,PIN lead only,Source,Additional source,Research date,Review status,"
          "Latitude,Longitude,Confirmed address,Confirmed PIN,Reviewer,Checked on,Review notes\n")
SHEET = HEADER + (
    "T-001,Apartment,Test Lake Apartments,Sadaramangala,560067,https://example.org/a,,2026-12-13,Needs review,,,,,,,Check entrance\n"
    "T-002,Supermarket,Test Mart,Hoodi,560048,javascript:alert(1),,2026-12-13,Needs review,,,,,,,\n"
    "T-003,Snake charmer,Test Odd One,KR Puram,,,,2026-12-13,Needs review,,,,,,,\n"
    ",Salon,No id,,,,,,,,,,,,,\n"
)


def _leads(client, editor, status=None):
    params = {"status": status} if status else {}
    return client.get("/api/admin/pilot/leads", params=params, headers={**editor, **BLR}).json()


def test_import_review_add_and_export(client, editor, db):
    url = "/api/admin/pilot/leads/import"
    assert client.post(url, json={"csv": SHEET}, headers=BLR).status_code == 401
    assert client.post(url, json={"csv": "a,b,c\n1,2,3\n"}, headers={**editor, **BLR}).status_code == 422
    r = client.post(url, json={"csv": SHEET}, headers={**editor, **BLR}).json()
    assert r["added"] == 3 and r["updated"] == 0 and len(r["skipped"]) == 1
    data = _leads(client, editor)
    by = {x["ref"]: x for x in data["items"]}
    assert data["counts"]["needs_review"] == 3
    assert by["T-001"]["category"] == "apartments" and by["T-002"]["category"] == "kirana"
    assert by["T-003"]["category"] is None  # unknown sheet category: the editor chooses
    assert by["T-002"]["source_url"] is None  # only http(s) links are kept
    assert "pin" in by["T-001"]["missing"] and by["T-001"]["zone"] == "unknown"

    lid = by["T-001"]["id"]
    add = f"/api/admin/pilot/leads/{lid}/add"
    assert client.post(add, headers={**editor, **BLR}).status_code == 422  # not confirmed yet
    patch = f"/api/admin/pilot/leads/{lid}"
    assert client.patch(patch, json={"pin": "5600"}, headers={**editor, **BLR}).status_code == 422
    client.patch(patch, json={"status": "confirmed"}, headers={**editor, **BLR})
    r = client.post(add, headers={**editor, **BLR})
    assert r.status_code == 422 and "address" in r.json()["detail"]
    # The reviewer's entrance pin, 1 km north of Sowmya Sankalp.
    body = {"latitude": LAT + 1 / 111.0, "longitude": LNG, "address": "Test Road, Sadaramangala", "pin": "560067",
            "reviewer": "Field team", "checked_on": svc.local_today().isoformat()}
    out = client.patch(patch, json=body, headers={**editor, **BLR}).json()
    assert out["zone"] == "core" and out["missing"] == []
    r = client.post(add, headers={**editor, **BLR})
    assert r.status_code == 201 and r.json()["zone"] == "core"
    slug = r.json()["slug"]
    with locations.using("bengaluru"):
        p = db.query(Place).filter_by(slug=slug).one()
        assert p.status == "draft" and p.verified_at is None  # publishing stays a separate step
        assert p.address.endswith("560067") and "Field team" in p.source and p.category.slug == "apartments"
    assert client.get(f"/api/places/{slug}", headers=BLR).status_code == 404  # drafts aren't public
    assert client.post(add, headers={**editor, **BLR}).status_code == 409
    assert client.patch(patch, json={"notes": "x"}, headers={**editor, **BLR}).status_code == 409

    # Re-uploading a sheet filled in the field takes the new details, and never undoes an added lead.
    filled = HEADER + "T-002,Supermarket,Test Mart,Hoodi,560048,,,2026-12-13,Confirmed,12.99,77.73,Hoodi Main Road,560048,Asha,2026-12-12,Open daily\n" \
        "T-001,Apartment,Test Lake Apartments,Sadaramangala,560067,,,2026-12-13,Needs review,,,,,,,\n"
    r = client.post(url, json={"csv": filled}, headers={**editor, **BLR}).json()
    assert r["added"] == 0 and r["updated"] == 1
    by = {x["ref"]: x for x in _leads(client, editor)["items"]}
    assert by["T-002"]["status"] == "confirmed" and by["T-002"]["pin"] == "560048" and by["T-001"]["status"] == "added"

    csv = client.get("/api/admin/pilot/leads.csv", headers={**editor, **BLR})
    assert csv.status_code == 200 and csv.text.startswith("ID,Category,Candidate")
    assert "T-002,Supermarket,Test Mart" in csv.text and ",Added," in csv.text
    # Leads are never public.
    for path in ("/api/search-index", "/api/live"):
        assert "Test Mart" not in client.get(path, headers=BLR).text


def test_add_refuses_outside_and_duplicates(client, editor, db):
    with locations.using("bengaluru"):
        cat = db.query(Category).filter_by(slug="kirana").one()
        db.add(Place(slug="test-mart", name_en="Test Mart", category=cat, status="published",
                     latitude=LAT, longitude=LNG))
        db.add(FieldLead(ref="T-9", name="Test Mart", category_hint="Supermarket", category=cat, status="confirmed",
                         latitude=LAT + 0.0005, longitude=LNG, address="Main Road", pin="560067", reviewer="A",
                         checked_on=svc.local_today()))
        db.add(FieldLead(ref="T-10", name="Far Shop", category_hint="Supermarket", category=cat, status="confirmed",
                         latitude=LAT + 8 / 111.0, longitude=LNG, address="Far Road", pin="560066", reviewer="A",
                         checked_on=svc.local_today()))
        db.commit()
    by = {x["ref"]: x for x in _leads(client, editor)["items"]}
    assert by["T-9"]["possible_duplicates"][0]["slug"] == "test-mart"
    assert client.post(f"/api/admin/pilot/leads/{by['T-9']['id']}/add", headers={**editor, **BLR}).status_code == 409
    r = client.post(f"/api/admin/pilot/leads/{by['T-10']['id']}/add", headers={**editor, **BLR})
    assert r.status_code == 422 and "outside" in r.json()["detail"]


def test_street_survey(client, editor):
    h = {**editor, **BLR}
    assert client.get("/api/admin/pilot/streets", headers=BLR).status_code == 401
    assert client.post("/api/admin/pilot/streets/plan", headers=h).json()["added"] == 5
    assert client.post("/api/admin/pilot/streets/plan", headers=h).json()["added"] == 0
    s = client.post("/api/admin/pilot/streets", json={"name": "Test Cross Road", "zone": "core"}, headers=h).json()
    assert client.post("/api/admin/pilot/streets", json={"name": "test cross road"}, headers=h).status_code == 409
    assert client.patch(f"/api/admin/pilot/streets/{s['id']}", json={"status": "bad"}, headers=h).status_code == 422
    done = client.patch(f"/api/admin/pilot/streets/{s['id']}", json={"status": "done", "reviewer": "Asha"}, headers=h).json()
    assert done["status"] == "done" and done["surveyed_on"] == svc.local_today().isoformat()
    cov = client.get("/api/admin/pilot/coverage", headers=h).json()
    assert cov["streets"] == {"total": 6, "done": 1, "in_progress": 0}
    assert client.delete(f"/api/admin/pilot/streets/{s['id']}", headers=h).status_code == 204
    assert len(client.get("/api/admin/pilot/streets", headers=h).json()) == 5


def test_apartment_amenities_and_around(client, editor, db):
    with locations.using("bengaluru"):
        cats = {c.slug: c for c in db.query(Category).all()}
        db.add(Place(slug="test-towers", name_en="Test Towers", category=cats["apartments"], status="published",
                     verified_at=svc.local_today(), latitude=LAT, longitude=LNG))
        db.add(Place(slug="near-kirana", name_en="Near Kirana", category=cats["kirana"], status="published",
                     verified_at=svc.local_today(), latitude=LAT + 0.5 / 111.0, longitude=LNG))
        db.add(Place(slug="far-school", name_en="Far School", category=cats["schools"], status="published",
                     verified_at=svc.local_today(), latitude=LAT + 3 / 111.0, longitude=LNG))
        db.add(Place(slug="unchecked-clinic", name_en="Unchecked Clinic", category=cats["hospitals"], status="published",
                     latitude=LAT, longitude=LNG + 0.001))
        db.add(Society(name="Test Towers", contact_name="Sec", phone_sealed="x", status="approved", members_enabled=True))
        db.commit()
    h = {**editor, **BLR}
    pl = client.get("/api/admin/places/test-towers", headers=h).json()["public"]
    body = {"slug": "test-towers", "category_slug": "apartments", "name_en": "Test Towers", "latitude": LAT,
            "longitude": LNG, "amenities": ["gym", "lift", "nope"]}
    assert client.put("/api/admin/places/test-towers", json=body, headers=h).status_code == 422
    body["amenities"] = ["gym", "lift"]
    assert client.put("/api/admin/places/test-towers", json=body, headers=h).status_code == 200
    assert pl["amenities"] == []
    assert client.get("/api/places/test-towers", headers=BLR).json()["amenities"] == ["lift", "gym"]
    # Saving without amenities keeps them.
    body.pop("amenities")
    client.put("/api/admin/places/test-towers", json=body, headers=h)
    assert client.get("/api/places/test-towers", headers=BLR).json()["amenities"] == ["lift", "gym"]

    a = client.get("/api/places/test-towers/around", headers=BLR).json()
    names = [i["slug"] for g in a["groups"] for i in g["items"]]
    assert names == ["near-kirana"]  # within 2 km and checked only
    assert a["groups"][0]["key"] == "groceries" and a["groups"][0]["items"][0]["distance_km"] == 0.5
    assert a["residents_space"] is True and a["rentals"] == []
    assert client.get("/api/places/nope/around", headers=BLR).status_code == 404


def test_pilot_starter_is_private_and_preserves_review(client, editor, db):
    from app.pilot_starter import prepare_fieldwork

    headers = {**editor, **BLR}
    before = client.get("/api/places", headers=BLR).json()
    assert prepare_fieldwork(db) == (345, 5)
    leads = _leads(client, editor)["items"]
    assert len(leads) == 345 and sum(l["category"] == "apartments" for l in leads) == 110
    assert all(l["status"] == "needs_review" and l["zone"] == "unknown" and not l["place"] for l in leads)
    assert client.get("/api/admin/pilot/leads", headers=editor).status_code == 403
    path = f"/api/admin/pilot/leads/{leads[0]['id']}"
    assert client.patch(path, headers=headers, json={"status": "rejected"}).is_success
    assert prepare_fieldwork(db) == (0, 0)
    assert _leads(client, editor)["counts"]["rejected"] == 1
    assert len(client.get("/api/admin/pilot/streets", headers=headers).json()) == 5
    assert client.get("/api/places", headers=BLR).json() == before


def test_preview_and_conflicting_rows(client, editor):
    path = "/api/admin/pilot/leads/import"
    hdr = {**editor, **BLR}
    result = client.post(path, headers=hdr, json={"csv": SHEET, "dry_run": True}).json()
    assert result["added"] == 3 and result["skipped_count"] == 1
    assert not _leads(client, editor)["items"]
    assert client.post(path, headers=hdr, json={"csv": SHEET}).json()["added"] == 3
    bad = HEADER + "T-001,Apartment,Wrong Name,,,,,,Confirmed,,,,,,,\n" \
        "T-002,Supermarket,Test Mart,,,,,,Confirmed,13,77,Market,560036,Team,2999-01-01,\n" \
        "T-004,School,Alpha,,,,,,Needs review,,,,,,,\nT-004,School,Beta,,,,,,Needs review,,,,,,,\n"
    result = client.post(path, headers=hdr, json={"csv": bad}).json()
    assert result["skipped_count"] == 4 and result["updated"] == result["added"] == 0
    assert _leads(client, editor)["counts"]["confirmed"] == 0

def test_refresh_only_generated_map_distances(db):
    from app.pilot_starter import prepare_fieldwork

    prepare_fieldwork(db)
    with locations.using("bengaluru"):
        lead = db.query(FieldLead).filter_by(ref="OSM-W96550628").one()
        assert lead.area_hint == "~250 m · Sowmya Sankalp"
        lead.area_hint = "~466 m · Sadaramangala Lake"
        lead.status = "rejected"
        other = db.query(FieldLead).filter_by(ref="OSM-N10864500320").one()
        other.area_hint = "Survey team notes"
        db.commit()
        assert prepare_fieldwork(db) == (0, 0)
        db.refresh(lead)
        db.refresh(other)
        assert lead.area_hint == "~250 m · Sowmya Sankalp" and lead.status == "rejected"
        assert other.area_hint == "Survey team notes"


def test_visit_sheet_preserves_order_scope_and_pin_priority(client, editor, db):
    import csv
    from app.pilot_starter import prepare_fieldwork
    prepare_fieldwork(db)
    headers = {**editor, **BLR}
    by = {r["ref"]: r for r in _leads(client, editor)["items"]}
    a, b = by["OSM-W96550628"], by["OSM-N10864500320"]
    assert a["estimate_metres"] == 250 and a["distance_km"] is None and a["zone"] == "unknown"
    assert b["estimate_metres"] == 392
    path = "/api/admin/pilot/leads.csv"
    params = {"ids": [a["id"], b["id"]]}
    assert client.get(path, params=params, headers=BLR).status_code == 401
    result = client.get(path, params=params, headers=headers)
    assert [r["ID"] for r in csv.DictReader(result.text.splitlines())] == [a["ref"], b["ref"]]
    for bad in [[-1], [a["id"], a["id"]], list(range(1, 22))]:
        assert client.get(path, params={"ids": bad}, headers=headers).status_code == 422
    with locations.using("bengaluru"):
        lead = db.get(FieldLead, a["id"])
        lead.latitude, lead.longitude = LAT, LNG
        db.commit()
    updated = next(r for r in _leads(client, editor)["items"] if r["id"] == a["id"])
    assert updated["distance_km"] == 0 and updated["estimate_metres"] is None


def test_apartment_request_is_private_deduplicated_and_never_verifies(client, editor, db):
    path = "/api/pilot/apartment-requests"
    data = {"name": "Example Greens", "street": "Lake Road"}
    assert client.post(path, json=data).status_code == 404
    for invalid in ("   ", "Flat 101", "Call 9876543210", "=FORMULA()"):
        assert client.post(path, headers=BLR, json={**data, "street": invalid}).status_code == 422
    for name in ("Example Greens", "Example-Greens"):
        r = client.post(path, headers=BLR, json={**data, "name": name})
        assert r.status_code == 202 and r.json() == {"received": True}
    items = [r for r in _leads(client, editor)["items"] if r["ref"].startswith("RES-")]
    assert len(items) == 1
    lead = items[0]
    assert lead["status"] == "needs_review" and lead["area_hint"] == "Lake Road"
    assert lead["category"] == "apartments" and lead["latitude"] is None and not lead["place"]
    assert client.get("/api/places?q=Example%20Greens", headers=BLR).json()["total"] == 0
    assert client.get("/api/admin/pilot/leads", headers=BLR).status_code == 401
