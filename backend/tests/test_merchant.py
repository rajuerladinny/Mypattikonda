import io

from PIL import Image
from sqlalchemy import select

from app import services as svc
from app.models import ListingTerm

APPLICATION = {
    "owner_name": "Owner", "owner_phone": "9000000000", "owner_email": "owner@example.com",
    "shop_name_en": "Sri Sai Mobiles", "shop_name_te": "శ్రీ సాయి మొబైల్స్", "category_slug": "mobile-shops",
    "landmark": "Near Ambedkar Circle", "phone": "9000000001",
    "offerings": [{"title": "Handsets", "items": ["Samsung", "Redmi"]}],
}


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (1200, 900), "red").save(buf, "PNG")
    return buf.getvalue()


def _apply(client):
    r = client.post("/api/merchant/applications", json=APPLICATION)
    assert r.status_code == 201
    return r.json()


def test_full_merchant_journey(client, editor):
    draft = _apply(client)
    token, slug = draft["preview_token"], draft["place"]["slug"]
    assert slug == "sri-sai-mobiles" and draft["price_paise"] == 49_900
    assert client.get(f"/api/places/{slug}").status_code == 404  # private draft

    pay = {"payment_reference": "UPI-123456"}
    # Payment cannot publish an unchecked, unapproved draft.
    r = client.post(f"/api/admin/places/{slug}/payments", headers=editor, json=pay)
    assert r.status_code == 409

    up = client.post("/api/admin/photos", headers=editor, files={"file": ("s.png", _png(), "image/png")},
                     data={"place_slug": slug, "alt_text": "Shop front", "credit": "Owner", "kind": "storefront"})
    assert up.status_code == 201
    photo_id = up.json()["id"]
    assert client.post(f"/api/admin/places/{slug}/verify-images", headers=editor).status_code == 409
    client.patch(f"/api/admin/photos/{photo_id}", headers=editor,
                 json={"permission_recorded": True, "permission_note": "Owner consent form", "status": "published"})
    assert client.post(f"/api/admin/places/{slug}/verify-images", headers=editor).status_code == 200
    client.post(f"/api/admin/places/{slug}/verify-contact", headers=editor)
    assert client.post(f"/api/merchant/drafts/{token}/approve").json()["owner_approved"] is True

    r = client.post(f"/api/admin/places/{slug}/payments", headers=editor, json=pay)
    assert r.status_code == 200, r.text
    result = r.json()
    assert result["created"] and result["published"] and result["public_url"] == f"/shops/{slug}"

    public = client.get(f"/api/places/{slug}").json()
    assert public["name_te"] == "శ్రీ సాయి మొబైల్స్"
    # Payment alone never produces a verification badge.
    assert public["verified"] is False
    text = str(public)
    for private in ("owner@example.com", "9000000000", "UPI-123456", "49900", "payment"):
        assert private not in text

    # Confirming the same payment again creates no second term.
    again = client.post(f"/api/admin/places/{slug}/payments", headers=editor, json=pay).json()
    assert again["created"] is False and again["term"]["id"] == result["term"]["id"]


def test_duplicate_payment_reference_creates_one_term(client, editor, db):
    slug = _apply(client)["place"]["slug"]
    token = client.get(f"/api/admin/places/{slug}", headers=editor).json()["preview_token"]
    client.post(f"/api/admin/places/{slug}/verify-contact", headers=editor)
    client.post(f"/api/merchant/drafts/{token}/approve")
    for _ in range(3):
        assert client.post(f"/api/admin/places/{slug}/payments", headers=editor,
                           json={"payment_reference": "CASH-0001"}).status_code == 200
    assert db.scalar(select(ListingTerm.id).where(ListingTerm.payment_reference == "CASH-0001")) is not None
    assert len(client.get(f"/api/admin/places/{slug}", headers=editor).json()["terms"]) == 1


def test_expired_term_hides_page(client, editor, db, monkeypatch):
    slug = _apply(client)["place"]["slug"]
    token = client.get(f"/api/admin/places/{slug}", headers=editor).json()["preview_token"]
    client.post(f"/api/admin/places/{slug}/verify-contact", headers=editor)
    client.post(f"/api/merchant/drafts/{token}/approve")
    term = client.post(f"/api/admin/places/{slug}/payments", headers=editor,
                       json={"payment_reference": "UPI-9"}).json()["term"]
    assert client.get(f"/api/places/{slug}").status_code == 200

    from datetime import date
    expired = date.fromisoformat(term["expires_on"])
    monkeypatch.setattr(svc, "local_today", lambda: expired)
    assert client.get(f"/api/places/{slug}").status_code == 404


def test_editor_edit_requires_owner_reapproval(client, editor):
    draft = _apply(client)
    slug, token = draft["place"]["slug"], draft["preview_token"]
    client.post(f"/api/merchant/drafts/{token}/approve")
    body = {**{k: draft["place"][k] for k in ("slug", "name_en", "name_te", "landmark")},
            "category_slug": "mobile-shops", "summary": "Edited by editor"}
    assert client.put(f"/api/admin/places/{slug}", headers=editor, json=body).status_code == 200
    assert client.get(f"/api/merchant/drafts/{token}").json()["owner_approved"] is False


def test_add_months_clamps_day():
    from datetime import date
    assert svc.add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert svc.add_months(date(2027, 2, 28), 12) == date(2028, 2, 28)
