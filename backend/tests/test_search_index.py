"""The town's search index for the in-browser search: public entries only, this town only."""

from sqlalchemy import select

from app.models import BusRoute, Category, Place

ADONI = {"X-Location": "adoni"}


def _cat(db):
    cat = db.scalar(select(Category).where(Category.slug == "hospitals-test"))
    if not cat:
        cat = Category(slug="hospitals-test", group_key="services", name_en="Hospitals", name_te="ఆసుపత్రులు", status="published")
        db.add(cat)
        db.flush()
    return cat


def test_index_has_public_entries_only(client, db):
    cat = _cat(db)
    db.add(Place(slug="govt-hospital-x", category_id=cat.id, name_en="Government Hospital", name_te="ప్రభుత్వ ఆసుపత్రి",
                 alt_names=["GH"], locality="Old town", status="published"))
    db.add(Place(slug="draft-clinic-x", category_id=cat.id, name_en="Draft Clinic", status="draft"))
    db.add(Place(slug="demo-clinic-x", category_id=cat.id, name_en="Demo Clinic", status="published", is_fictional=True))
    db.add(BusRoute(slug="ptk-kurnool-x", origin="Pattikonda", destination="Kurnool", destination_te="కర్నూలు",
                    boarding_point="Bus station", operator="APSRTC", status="published"))
    db.add(BusRoute(slug="ptk-draft-x", origin="Pattikonda", destination="Nowhere", boarding_point="x", operator="x", status="draft"))
    db.commit()
    r = client.get("/api/search-index")
    assert r.status_code == 200 and "max-age=600" in r.headers["cache-control"]
    items = {i["url"]: i for i in r.json()["items"]}
    h = next(i for i in items.values() if i["name_en"] == "Government Hospital")
    assert h["names"] == ["Government Hospital", "ప్రభుత్వ ఆసుపత్రి", "GH"]
    assert h["keywords"] == ["Hospitals", "ఆసుపత్రులు", "Old town"] and h["sub_te"] == "ఆసుపత్రులు"
    assert items["/buses/ptk-kurnool-x"]["names"] == ["Kurnool", "కర్నూలు"]
    names = {i["name_en"] for i in items.values()}
    assert not names & {"Draft Clinic", "Demo Clinic"} and "/buses/ptk-draft-x" not in items


def test_index_is_per_town(client, db):
    db.add(BusRoute(slug="ptk-gooty-x", origin="Pattikonda", destination="Gooty", boarding_point="x", operator="x", status="published"))
    db.commit()
    assert "/buses/ptk-gooty-x" in {i["url"] for i in client.get("/api/search-index").json()["items"]}
    assert "/buses/ptk-gooty-x" not in {i["url"] for i in client.get("/api/search-index", headers=ADONI).json()["items"]}
