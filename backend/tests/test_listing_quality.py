from datetime import timedelta

from sqlalchemy import select

from app import services
from app.models import AuditLog, Category, Place, PlaceClaim, Submission

URL = "/api/admin/listing-quality"


def sample(db):
    cat = db.scalar(select(Category).where(Category.status == "published"))
    place = Place(name_en="Sample branch", slug="sample-review", category=cat,
                  status="published", phone="9999900000", hours=[{"label": "Mon", "value": "9-5"}])
    db.add(place)
    db.commit()
    return place


def test_review_is_scoped_private_and_reversible(client, db, editor):
    place = sample(db)
    db.add(Submission(reference="CHECK101", place_id=place.id, kind="correction", message="private message"))
    db.add(PlaceClaim(place_id=place.id, name="private claimant", phone_sealed="private seal",
                      phone_hash="private hash"))
    db.commit()
    assert client.get(URL).status_code == 401
    response = client.get(URL, headers=editor)
    assert response.status_code == 200 and "no-store" in response.headers["cache-control"]
    assert "private message" not in response.text and "private claimant" not in response.text
    row = next(r for r in response.json()["rows"] if r["slug"] == place.slug)
    assert {"claim", "report", "hours", "pin"} <= set(row["flags"])
    contact = next(f for f in row["fields"] if f["field"] == "contact")
    data = dict(field="contact", decision="confirm", note="private check", source="owner", version=contact["version"])
    path = URL + "/" + place.slug
    assert client.post(path, headers=editor, json=data).status_code == 409
    data["source"] = "editor"
    assert client.post(path, headers={**editor, "X-Location": "bengaluru"}, json=data).status_code in (403, 404)
    checked = client.post(path, headers=editor, json=data)
    assert checked.status_code == 200 and checked.json()["state"] == "checked"
    assert client.post(path, headers=editor, json=data).status_code == 409
    public = client.get("/api/places/" + place.slug)
    assert public.status_code == 200 and "private check" not in public.text
    assert public.json()["field_checks"] == [{"field": "contact", "source": "editor",
        "state": "checked", "date": services.local_today().isoformat()}]
    data.update(version=checked.json()["version"], decision="dispute")
    assert client.post(path, headers=editor, json=data).json()["state"] == "disputed"
    entry = db.scalar(select(AuditLog).where(AuditLog.entity == "places",
                      AuditLog.entity_id == place.id).order_by(AuditLog.id.desc()))
    assert client.post(f"/api/admin/activity/{entry.id}/undo", headers=editor).status_code == 200
    db.refresh(place)
    assert place.field_reviews["contact"]["decision"] == "confirm"
    place.phone = "9999900001"
    db.commit()
    assert services.place_detail(place).field_checks[0].state == "changed"


def test_hours_age_and_missing_field(client, db, editor):
    place = sample(db)
    row = next(r for r in client.get(URL, headers=editor).json()["rows"] if r["slug"] == place.slug)
    fields = {f["field"]: f for f in row["fields"]}
    for key, status in (("pin", 422), ("hours", 200)):
        res = client.post(URL + "/" + place.slug, headers=editor, json={
            "field": key, "version": fields[key]["version"], "decision": "confirm",
            "source": "editor", "note": "Observed on site"})
        assert res.status_code == status
    db.refresh(place)
    old = (services.local_today() - timedelta(days=90)).isoformat()
    place.field_reviews = {"hours": {**place.field_reviews["hours"], "date": old}}
    assert services.place_detail(place).field_checks[0].state == "stale"


def test_repeat_import_preserves_changes_and_branches(client, db, editor):
    cat = db.scalar(select(Category).where(Category.status == "published"))
    header = "name_en,category,source,source_id,locality\n"

    def upload(rows):
        res = client.post("/api/admin/import/places", headers=editor, json={"dry_run": False, "csv": header + rows})
        assert res.status_code == 200
        return res.json()

    first = f"Two Stores,{cat.slug},Sample,a,North\n"
    second = f"Two Stores,{cat.slug},Sample,b,South\n"
    initial = upload(first + second + second)
    assert len(initial["added"]) == 2 and len(initial["problems"]) == 1
    slug = initial["added"][0]["slug"]
    place = db.scalar(select(Place).where(Place.slug == slug))
    place.locality = "Corrected"
    place.verified_at = services.local_today()
    db.commit()
    assert upload(first.replace("North", "Old") + second)["added"] == []
    db.refresh(place)
    assert place.locality == "Corrected" and place.verified_at == services.local_today()
    assert upload(first.replace("Sample,a", "Sample,"))["added"]
    assert not upload(first.replace("Sample,a", "Sample,"))["added"]
