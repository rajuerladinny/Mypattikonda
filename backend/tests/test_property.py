"""Property listings: rent and sale (houses, rooms, PGs, plots, land, shops), live at once after automatic
checks, owner management, dealer plans, highlights and reports."""

import io
import json
from datetime import timedelta

from PIL import Image

from app import services as svc

PLOT = {"deal": "sale", "kind": "plot", "title": "200 sq yd east-facing plot near the bypass",
        "description": "Clear title, road on two sides, 1 km from the bus stand.", "price_rupees": 12_00_000,
        "size_value": 200, "size_unit": "sqyd", "facing": "east", "approval_note": "DTCP LP 12/2024",
        "contact_name": "Ramesh", "contact_phone": "9848012345", "agree": True}
HOUSE_RENT = {"deal": "rent", "kind": "house", "title": "2BHK first floor near the market", "description": "Water all day, bike parking.",
              "price_rupees": 6000, "deposit_rupees": 30000, "bedrooms": 2, "for_whom": "men", "approval_note": "x",
              "contact_name": "Lakshmi", "contact_phone": "9848099999", "agree": True}


def _jpg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "green").save(buf, "JPEG")
    return buf.getvalue()


def _post(client, body, headers=None, photos=0):
    files = [("photos", (f"p{i}.jpg", _jpg(), "image/jpeg")) for i in range(photos)]
    return client.post("/api/property", headers=headers or {}, data={"data": json.dumps(body)}, files=files or None)


def test_listing_goes_live_with_photos_and_clean_fields(client):
    r = _post(client, PLOT, photos=2)
    assert r.status_code == 201, r.text
    ref, key, pid = r.json()["reference"], r.json()["manage_key"], r.json()["id"]
    assert ref.startswith("PRP-")
    rows = client.get("/api/property", params={"deal": "sale", "kind": "plot"}).json()
    assert [x["id"] for x in rows] == [pid]
    p = rows[0]
    assert (p["size_value"], p["size_unit"], p["facing"], p["approval_note"]) == (200, "sqyd", "east", "DTCP LP 12/2024")
    assert len(p["photos"]) == 2 and p["photos"][0]["variants"]
    assert "reference" not in p and "views" not in p  # private fields stay private

    r = _post(client, HOUSE_RENT)
    assert r.status_code == 201, r.text
    h = client.get(f"/api/property/{r.json()['id']}").json()
    # a whole house has no "men only"; rent listings have no approval number
    assert (h["bedrooms"], h["for_whom"], h["approval_note"], h["deposit_rupees"]) == (2, None, None, 30000)
    s = client.get("/api/property/summary").json()
    assert s["counts"]["rent"] == 1 and s["counts"]["sale"] == 1 and s["counts"]["plot"] == 1 and s["total"] == 2
    assert client.get("/api/sections").json()["property"] == 2

    # the owner sees how many looked and tapped Call
    client.post(f"/api/property/{pid}/call")
    client.get(f"/api/property/{pid}")
    mine = client.post("/api/property/manage", json={"reference": ref, "key": key}).json()
    assert mine["views"] == 1 and mine["calls"] == 1 and mine["status"] == "published"


def test_automatic_checks(client):
    def err(body):
        r = _post(client, body)
        assert r.status_code == 422, r.text
        return r.json()["detail"]
    assert "between ₹30,000 and ₹50,00,00,000" in err({**PLOT, "price_rupees": 500})          # a typo price
    assert "size" in err({**PLOT, "size_value": None, "size_unit": None})                       # a plot without its size
    assert "only for sale" in err({**PLOT, "deal": "rent", "price_rupees": 5000})               # plots aren't rented here
    assert "Links" in err({**PLOT, "description": "See www.example.com for photos and the map."})
    assert "Tick the box" in err({**PLOT, "agree": False})
    assert "10-digit" in err({**PLOT, "contact_phone": "123"})
    assert _post(client, PLOT).status_code == 201
    assert _post(client, PLOT).status_code == 409                                                  # the same listing again
    assert _post(client, {**PLOT, "title": "Second plot, 150 sq yd, west facing"}).status_code == 201
    assert "already has 2 listings" in err({**PLOT, "title": "Third plot from the same number"})  # free limit per number
    # the honeypot pretends to work and stores nothing
    assert _post(client, {**PLOT, "contact_phone": "9000000009", "website": "spam"}).json()["id"] == 0
    assert len(client.get("/api/property").json()) == 2


def test_owner_renews_marks_sold_and_removes(client, monkeypatch):
    r = _post(client, PLOT).json()
    me = {"reference": r["reference"], "key": r["manage_key"]}
    assert client.post("/api/property/manage", json={**me, "key": "wrong"}).status_code == 404
    done = client.post("/api/property/manage", json={**me, "action": "done"}).json()
    assert done["resolved_at"]
    listed = client.get("/api/property").json()
    assert listed[0]["resolved_at"]                                     # still shown, marked sold, for a week
    assert client.get("/api/property/summary").json()["total"] == 0     # but not counted as available
    # a sold listing frees the number for a new one
    assert _post(client, {**PLOT, "title": "Another plot near the school"}).status_code == 201
    other = _post(client, {**PLOT, "title": "And a third one, by the tank"}).json()
    assert _post(client, {**PLOT, "title": "A fourth is one too many"}).status_code == 422
    # bringing the sold one back would make three: refused until another is marked sold
    assert client.post("/api/property/manage", json={**me, "action": "renew"}).status_code == 422
    client.post("/api/property/manage", json={"reference": other["reference"], "key": other["manage_key"], "action": "done"})
    renewed = client.post("/api/property/manage", json={**me, "action": "renew"}).json()
    assert renewed["resolved_at"] is None and renewed["expires_on"] == (svc.local_today() + timedelta(days=30)).isoformat()
    client.post("/api/property/manage", json={**me, "action": "remove"})
    assert client.post("/api/property/manage", json=me).status_code == 404
    # listings close by themselves after 30 days
    later = svc.local_today() + timedelta(days=31)
    monkeypatch.setattr(svc, "local_today", lambda: later)
    assert client.get("/api/property").json() == []


def test_dealer_plan_link_badge_and_limit(client, editor):
    r = client.post("/api/admin/property-dealers", headers=editor, json={
        "name": "Srinivas", "firm": "Sri Sai Real Estate", "phone": "9848077777", "months": 1, "max_listings": 3,
        "amount_rupees": 699, "reference": "UPI998877"})
    assert r.status_code == 201, r.text
    url = r.json()["url"]
    assert "/property/dealer#" in url
    dk = {"X-Dealer-Key": url.split("#", 1)[1]}
    for i in range(3):
        body = {**PLOT, "title": f"Layout plot number {i + 1}", "contact_phone": "9000000001", "poster_type": "owner"}
        assert _post(client, body, headers=dk).status_code == 201
    assert "most your plan allows" in _post(client, {**PLOT, "title": "Layout plot number 4"}, headers=dk).json()["detail"]
    p = client.get("/api/property").json()[0]
    # the dealer's own number and a broker badge, whatever the form said
    assert p["contact_phone"] == "9848077777" and p["poster_type"] == "broker" and p["dealer"]["firm"] == "Sri Sai Real Estate"
    me = client.get("/api/property/dealer/me", headers=dk).json()
    assert me["active"] == 3 and me["max_listings"] == 3 and len(me["listings"]) == 3
    first = me["listings"][-1]["id"]
    assert client.post(f"/api/property/dealer/listings/{first}/done", headers=dk).status_code == 200
    assert client.get("/api/property/dealer/me", headers=dk).json()["active"] == 2
    # extending the same phone keeps one dealer and one link; the payment is in Income
    again = client.post("/api/admin/property-dealers", headers=editor, json={"name": "Srinivas", "phone": "9848077777", "months": 2}).json()
    assert again["url"] is None and len(client.get("/api/admin/property-dealers", headers=editor).json()) == 1
    assert any(x["amount_rupees"] == 699 for x in client.get("/api/admin/income", headers=editor).json()["payments"])
    # a stopped dealer's link stops working
    client.post(f"/api/admin/property-dealers/{again['id']}/stop", headers=editor)
    assert client.get("/api/property/dealer/me", headers=dk).status_code == 403
    assert client.get("/api/property/dealer/me", headers={"X-Dealer-Key": "nonsense"}).status_code == 403


def test_highlight_reports_and_town_isolation(client, editor, monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)
    a = _post(client, HOUSE_RENT).json()
    b = _post(client, {**HOUSE_RENT, "title": "Single room near the college", "kind": "room", "price_rupees": 2500,
                       "bedrooms": None, "contact_phone": "9848011111"}).json()
    # paid highlight: the editor confirms the payment and it goes to the top with a star
    client.post("/api/highlight", json={"kind": "property", "reference": a["reference"], "payment_ref": "UPI4455"})
    hl = next(h for h in client.get("/api/admin/highlights", headers=editor).json() if h["kind"] == "property")
    assert hl["rental"] is True
    client.post(f"/api/admin/highlights/property/{hl['id']}", headers=editor, json={"days": 7, "amount_rupees": 49})
    rows = client.get("/api/property", params={"deal": "rent"}).json()
    assert [r["id"] for r in rows] == [a["id"], b["id"]] and rows[0]["highlighted"]
    # three different people report it: hidden until an editor looks
    for ip in ("1.1.1.1", "2.2.2.2", "3.3.3.3"):
        client.post("/api/report", headers={"X-Forwarded-For": ip}, json={"kind": "property", "id": b["id"], "reason": "scam"})
    assert [r["id"] for r in client.get("/api/property").json()] == [a["id"]]
    hidden = next(x for x in client.get("/api/admin/property", headers=editor).json() if x["id"] == b["id"])
    assert hidden["status"] == "draft" and "reports" in hidden["editor_note"]
    client.post(f"/api/admin/property/{b['id']}/status/published", headers=editor)
    assert len(client.get("/api/property").json()) == 2
    # another town sees none of it
    assert client.get("/api/property", headers={"X-Location": "bengaluru"}).json() == []


def test_old_rental_posts_move_to_property(client, db):
    """The migration copies rental board posts; here the same shape is checked via the model defaults."""
    from app.models import Property
    p = Property(deal="rent", kind="other", title="Old rental post", description="Moved from the board.", price_rupees=0,
                 contact_name="A", contact_phone="9000000002", expires_on=svc.local_today() + timedelta(days=5), reference="BRD-ABC123",
                 manage_hash="x" * 64, status="published")
    db.add(p)
    db.commit()
    assert client.get("/api/property").json()[0]["kind"] == "other"
