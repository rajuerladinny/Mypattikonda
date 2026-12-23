""""Is this your shop?" on the open map list (app/map_claims.py): claim, approval, the owner's details and photos."""
import io

import pytest
from PIL import Image
from sqlalchemy import select

from app import area_places, locations, map_claims
from app import services as svc
from app.models import AreaPlace, OwnerInvite, Photo, Place, PlaceClaim

ADONI = {"X-Location": "adoni"}
BODY = {"name": "Ravi", "role": "owner", "phone": "98450 12345"}


def spot(db, ref, name="Sri Balaji Kirana", category="kirana", **more):
    row = {"id": ref, "name": name, "category": category, "type": category, "list": "retail", "area": "Bus Stand Road", "band": 400,
           "lat": 15.6281, "lon": 77.2751, "pos": "osm", "acc": 20}
    with locations.using("adoni"):
        r = AreaPlace(area="adoni-city", ref_id=ref, active=True, location_id=locations.here().id, **area_places._row(row))
        for k, v in more.items():
            setattr(r, k, v)
        db.add(r)
        db.commit()


def picture() -> bytes:
    b = io.BytesIO()
    Image.new("RGB", (900, 700), (20, 90, 60)).save(b, "JPEG")
    return b.getvalue()


def approved(client, editor, ref) -> dict:
    """The owner's headers after an approved claim."""
    assert client.post(f"/api/map-places/{ref}/claim", json=BODY, headers=ADONI).status_code == 201
    c = next(c for c in client.get("/api/admin/claims", headers={**editor, **ADONI}).json() if c["place"]["slug"] is None)
    r = client.post(f"/api/admin/claims/{c['id']}", json={"approve": True}, headers={**editor, **ADONI})
    assert r.status_code == 200, r.text
    return {**ADONI, "X-Owner-Key": r.json()["owner_url"].split("#", 1)[1]}


def test_claim_to_live_page(client, editor, db):
    spot(db, "osm-1")
    assert client.get("/api/map-places/osm-1", headers=ADONI).json() == {
        "id": "osm-1", "name": "Sri Balaji Kirana", "category": "kirana", "locality": "Bus Stand Road", "claimable": True, "slug": None}
    assert client.post("/api/map-places/osm-1/claim", json={**BODY, "phone": "123"}, headers=ADONI).status_code == 422
    for body in (BODY, BODY, {**BODY, "name": "Other", "phone": "9845099999"}):  # asking twice adds nothing
        assert client.post("/api/map-places/osm-1/claim", json=body, headers=ADONI).status_code == 201
    claims = client.get("/api/admin/claims", headers={**editor, **ADONI}).json()
    assert len(claims) == 2 and claims[0]["place"]["name_en"] == "Sri Balaji Kirana" and claims[0]["on_map"]["locality"] == "Bus Stand Road"
    mine = next(c for c in claims if c["name"] == "Ravi")
    r = client.post(f"/api/admin/claims/{mine['id']}", json={"approve": True}, headers={**editor, **ADONI}).json()
    assert client.get("/api/admin/claims", headers={**editor, **ADONI}).json() == []  # the other claim is closed
    owner = {**ADONI, "X-Owner-Key": r["owner_url"].split("#", 1)[1]}
    me = client.get("/api/owner/me", headers=owner).json()
    assert me["status"] == "draft" and me["photos"] == []
    page = f"/api/places/{me['slug']}"
    assert client.get(page, headers=ADONI).status_code == 404  # nothing shows until the owner's details are checked

    hours = [{"label": "Every day", "value": "8 am to 9 pm"}]
    assert client.post("/api/owner/me", json={"phone": "98450 12345", "hours": hours}, headers=owner).status_code == 200
    assert client.get(page, headers=ADONI).status_code == 404
    with locations.using("adoni"):  # back after the page was taken off: the details it has can be sent again as they are
        p = db.scalar(select(Place).where(Place.slug == me["slug"]))
        p.phone, p.hours = "98450 12345", hours
        db.commit()
    assert client.post("/api/owner/me", json={"phone": "98450 12345", "hours": hours}, headers=owner).status_code == 200
    waiting = client.get("/api/admin/owner-updates", headers={**editor, **ADONI}).json()
    assert [(w["slug"], w["goes_live"]) for w in waiting] == [(me["slug"], True)]
    done = client.post(f"/api/admin/owner-updates/{me['slug']}", json={"approve": True}, headers={**editor, **ADONI}).json()
    assert done["status"] == "published" and set(done["applied"]) == {"phone", "hours"}
    live = client.get(page, headers=ADONI).json()
    assert live["phone"] == "98450 12345" and live["hours"] == hours and live["latitude"] == 15.6281
    assert client.get("/api/map-places/osm-1", headers=ADONI).json()["slug"] == me["slug"]


def test_photos_wait_for_an_editor(client, editor, db):
    spot(db, "osm-2")
    owner = approved(client, editor, "osm-2")

    def send(share="true", data=None):
        return client.post("/api/owner/photos", files={"file": ("a.jpg", data or picture(), "image/jpeg")}, data={"may_share": share}, headers=owner)

    assert send("false").status_code == 422
    assert send(data=b"not a photo").status_code == 422
    assert client.post("/api/owner/photos", files={"file": ("a.jpg", picture(), "image/jpeg")}, data={"may_share": "true"}, headers=ADONI).status_code == 401
    ids = [send().json()["id"] for _ in range(5)]
    assert send().status_code == 409  # five at most
    slug = client.get("/api/owner/me", headers=owner).json()["slug"]
    assert client.delete(f"/api/owner/photos/{ids[4]}", headers=owner).status_code == 204
    w = client.get("/api/admin/owner-updates", headers={**editor, **ADONI}).json()[0]
    assert [p["id"] for p in w["photos"]] == ids[:4] and w["pending"] == {}
    act = lambda body: client.post(f"/api/admin/owner-updates/{slug}", json=body, headers={**editor, **ADONI})  # noqa: E731
    assert act({"approve": True, "photos": ids[:2]}).json() == {"applied": [], "photos": 2, "status": "published"}
    assert [p["id"] for p in client.get(f"/api/places/{slug}", headers=ADONI).json()["photos"]] == ids[:2]
    assert act({"approve": False}).status_code == 200  # the two others are refused and removed
    assert act({"approve": False}).status_code == 404
    with locations.using("adoni"):
        assert db.scalars(select(Photo.id).where(Photo.id.in_(ids)).order_by(Photo.id)).all() == ids[:2]


def test_an_owner_cannot_touch_another_shops_photo(client, editor, db):
    spot(db, "osm-3")
    spot(db, "osm-4", "Lakshmi Medicals", "pharmacies")
    a = approved(client, editor, "osm-3")
    b = approved(client, editor, "osm-4")
    pid = client.post("/api/owner/photos", files={"file": ("a.jpg", picture(), "image/jpeg")}, data={"may_share": "true"}, headers=a).json()["id"]
    assert client.delete(f"/api/owner/photos/{pid}", headers=b).status_code == 404


def test_public_and_hidden_places_are_refused(client, db):
    spot(db, "osm-5", "State Bank of India", "banks-atms")
    spot(db, "osm-6", "Govt High School", "schools")
    spot(db, "osm-7", "Old Shop", gone_on=locations_today())
    for ref, status in (("osm-5", 422), ("osm-6", 422), ("osm-7", 404), ("nope", 404)):
        assert client.post(f"/api/map-places/{ref}/claim", json=BODY, headers=ADONI).status_code == status, ref
    assert client.post("/api/map-places/osm-5/claim", json=BODY, headers={"X-Location": "gooty"}).status_code == 404  # another town
    assert client.get("/api/map-places/osm-6", headers=ADONI).json()["claimable"] is False
    with locations.using("adoni"):
        assert db.query(PlaceClaim).count() == 0


def locations_today():
    from app import services as svc

    return svc.local_today()


@pytest.mark.parametrize("name,ok", [("Zphs Girls High School", False), ("Government General Hospital", False), ("MPP School", False),
                                     ("Govinda Stores", True), ("Phoenix Mobiles", True), ("St Marys School", True)])
def test_public_names(name, ok):
    assert map_claims.claimable(AreaPlace(name=name, category="schools")) is ok


def test_every_map_category_has_a_listing_category(client, db):
    from app.models import Category

    have = set(db.scalars(select(Category.slug)))
    assert {c for cats in area_places.TOWN_SECTIONS.values() for c in cats} <= have


def test_a_claimed_place_keeps_one_listing(client, editor, db):
    spot(db, "osm-8")
    approved(client, editor, "osm-8")
    approved(client, editor, "osm-8")  # a second approved claim (a new link) reuses the listing
    with locations.using("adoni"):
        assert len(db.scalars(select(Place).where(Place.name_en == "Sri Balaji Kirana")).all()) == 1


def test_invites_list_only_owners_who_can_still_be_asked(client, editor, db):
    head = {**editor, **ADONI}
    get = lambda **q: client.get("/api/admin/owner-invites", params=q, headers=head).json()  # noqa: E731
    spot(db, "far", "Far Kirana", lat=15.70)
    spot(db, "near", "Near Medicals", category="pharmacies")
    spot(db, "other", "Other Kirana", locality="Market Road")
    spot(db, "asked", "Asked Kirana")
    spot(db, "bank", "Canara Bank", category="banks-atms")
    spot(db, "gone", "Gone Kirana", active=False)
    assert client.get("/api/admin/owner-invites", headers=ADONI).status_code == 401
    assert client.post("/api/map-places/asked/claim", json=BODY, headers=ADONI).status_code == 201
    d = get()
    assert {i["id"] for i in d["items"]} == {"far", "near", "other"} and d["total"] == 3  # no bank, closed or already asked place
    assert d["items"][-1]["id"] == "far"  # nearest first
    assert {a["name"]: a["count"] for a in d["areas"]} == {"Bus Stand Road": 2, "Market Road": 1}
    near = next(i for i in d["items"] if i["id"] == "near")
    assert near["url"].endswith("/adoni/your-shop/near") and "phone" not in near
    assert [i["id"] for i in get(area="Market Road")["items"]] == ["other"]
    only = get(area="Bus Stand Road", category="pharmacies")
    assert [i["id"] for i in only["items"]] == ["near"]
    assert {k["slug"] for k in only["kinds"]} == {"kirana", "pharmacies"}  # the other kinds of that area stay to choose from
    assert get(area="No such road") == {**get(area="No such road"), "total": 0, "items": []}


def test_a_turned_down_claim_can_be_invited_again(client, editor, db):
    head = {**editor, **ADONI}
    spot(db, "osm-9")
    client.post("/api/map-places/osm-9/claim", json=BODY, headers=ADONI)
    ids = lambda: [i["id"] for i in client.get("/api/admin/owner-invites", headers=head).json()["items"]]  # noqa: E731
    assert ids() == []
    c = client.get("/api/admin/claims", headers=head).json()[0]
    client.post(f"/api/admin/claims/{c['id']}", json={"approve": False}, headers=head)
    assert ids() == ["osm-9"]


def test_marks_take_places_off_the_invite_list_and_can_be_undone(client, editor, db):
    head = {**editor, **ADONI}
    spot(db, "a", "A Kirana")
    spot(db, "b", "B Kirana")
    spot(db, "bank", "Canara Bank", category="banks-atms")
    see = lambda show="new": client.get("/api/admin/owner-invites", params={"show": show}, headers=head).json()  # noqa: E731
    ids = lambda show="new": sorted(i["id"] for i in see(show)["items"])  # noqa: E731
    mark = lambda refs, m, h=head: client.post("/api/admin/owner-invites", json={"ids": refs, "mark": m}, headers=h)  # noqa: E731
    assert mark(["a"], "invited", ADONI).status_code == 401
    assert mark(["a", "b", "bank", "nothing"], "invited").json() == {"marked": 2}
    assert ids() == [] and ids("invited") == ["a", "b"] and see()["marks"] == {"invited": 2, "refused": 0, "closed": 0}
    assert mark(["a", "b"], "closed").status_code == 422  # one at a time: it takes a shop off the site
    assert mark(["a"], "closed").status_code == 200
    assert ids("invited") == ["b"] and ids("closed") == ["a"]
    assert client.get("/api/map-places/a", headers=ADONI).status_code == 404
    assert mark(["a"], None).json() == {"marked": 1}
    assert ids() == ["a"] and client.get("/api/map-places/a", headers=ADONI).status_code == 200
    mark(["b"], "refused")
    assert ids("refused") == ["b"] and ids() == ["a"]
    # Another town neither sees the marks nor can change these places.
    assert client.post("/api/admin/owner-invites", json={"ids": ["a"], "mark": "closed"}, headers={**editor, "X-Location": "gooty"}).json() == {"marked": 0}
    with locations.using("adoni"):
        assert {m.ref_id for m in db.scalars(select(OwnerInvite))} == {"b"}


def test_a_place_residents_reported_gone_is_not_brought_back_by_a_mark(client, editor, db):
    spot(db, "c", "C Kirana")
    head = {**editor, **ADONI}
    client.post("/api/admin/owner-invites", json={"ids": ["c"], "mark": "invited"}, headers=head)
    with locations.using("adoni"):
        r = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == "c"))
        r.gone_on, r.gone_by = r.decided_on or svc.local_today(), "residents"
        db.commit()
    for m in ("closed", None):
        client.post("/api/admin/owner-invites", json={"ids": ["c"], "mark": m}, headers=head)
    assert client.get("/api/map-places/c", headers=ADONI).status_code == 404


def test_visits_from_invitations_are_counted_as_totals(client, editor, db):
    spot(db, "d", "D Kirana")
    for how in ("card", "card", "whatsapp"):
        assert client.post("/api/map-places/d/invited", json={"how": how}, headers=ADONI).status_code == 204
    assert client.post("/api/map-places/d/invited", json={"how": "else"}, headers=ADONI).status_code == 422
    assert client.post("/api/map-places/none/invited", json={"how": "card"}, headers=ADONI).status_code == 404
    client.post("/api/map-places/d/claim", json=BODY, headers=ADONI)
    d = client.get("/api/admin/owner-invites", headers={**editor, **ADONI}).json()
    assert d["opened"] == {"card": 2, "whatsapp": 1} and d["asked"] == 1
    client.post("/api/admin/owner-invites", json={"ids": ["d"], "mark": "invited"}, headers={**editor, **ADONI})
    assert client.get("/api/admin/owner-invites", params={"show": "invited"}, headers={**editor, **ADONI}).json()["items"][0]["asked"] is True


def _claim_id(client, editor) -> int:
    [c] = client.get("/api/admin/claims", headers={**editor, **ADONI}).json()
    return c["id"]


def test_what_the_owner_says_on_the_call_puts_the_page_on_the_site(client, editor, db):
    spot(db, "osm-c1")
    client.post("/api/map-places/osm-c1/claim", json=BODY, headers=ADONI)
    act = lambda body: client.post(f"/api/admin/claims/{_claim_id(client, editor)}", json={"approve": True, **body}, headers={**editor, **ADONI})  # noqa: E731
    assert act({"phone": "call me"}).status_code == 422 and act({"opening_hours": "whenever"}).status_code == 422
    r = act({"phone": "98450 12345", "opening_hours": "Mon,Tue,Wed,Thu,Fri,Sat 09:00-21:00"}).json()
    assert r["live"] is True
    owner = {**ADONI, "X-Owner-Key": r["owner_url"].split("#", 1)[1]}
    me = client.get("/api/owner/me", headers=owner).json()
    assert me["status"] == "published" and me["current"]["hours"] == [{"label": "Mon-Sat", "value": "09:00-21:00"}]
    page = client.get(f"/api/places/{me['slug']}", headers=ADONI).json()
    assert page["phone"] == "98450 12345" and page["open_status"] is not None and not page["verified"]
    # Sending the same hours back is no change; other hours replace them, and the "open now" that came from them.
    assert client.post("/api/owner/me", json={"hours": me["current"]["hours"]}, headers=owner).status_code == 422
    own = [{"label": "Every day", "value": "8 am to 9 pm"}]
    assert client.post("/api/owner/me", json={"hours": own}, headers=owner).status_code == 200
    assert client.post(f"/api/admin/owner-updates/{me['slug']}", json={"approve": True}, headers={**editor, **ADONI}).status_code == 200
    page = client.get(f"/api/places/{me['slug']}", headers=ADONI).json()
    assert page["hours"] == own and page["open_status"] is None


def test_the_claimants_own_number_is_not_shown_unless_the_editor_writes_it(client, editor, db):
    spot(db, "osm-c2")
    client.post("/api/map-places/osm-c2/claim", json=BODY, headers=ADONI)
    r = client.post(f"/api/admin/claims/{_claim_id(client, editor)}", json={"approve": True, "opening_hours": "Daily 08:00-20:00"},
                    headers={**editor, **ADONI}).json()
    slug = client.get("/api/owner/me", headers={**ADONI, "X-Owner-Key": r["owner_url"].split("#", 1)[1]}).json()["slug"]
    page = client.get(f"/api/places/{slug}", headers=ADONI)
    assert page.json()["phone"] is None and "12345" not in page.text


def test_nothing_told_or_refused_stays_off_the_site(client, editor, db):
    spot(db, "osm-c3")
    client.post("/api/map-places/osm-c3/claim", json=BODY, headers=ADONI)
    cid = _claim_id(client, editor)
    r = client.post(f"/api/admin/claims/{cid}", json={"approve": False, "phone": "98450 12345"}, headers={**editor, **ADONI})
    assert r.json() == {"status": "rejected"} and client.get("/api/map-places/osm-c3", headers=ADONI).json()["slug"] is None
    client.post("/api/map-places/osm-c3/claim", json=BODY, headers=ADONI)
    r = client.post(f"/api/admin/claims/{_claim_id(client, editor)}", json={"approve": True}, headers={**editor, **ADONI}).json()
    assert r["live"] is False and client.get("/api/map-places/osm-c3", headers=ADONI).json()["slug"] is None


def _owned(client, editor, db, ref, **told) -> tuple[dict, str]:
    spot(db, ref)
    client.post(f"/api/map-places/{ref}/claim", json=BODY, headers=ADONI)
    r = client.post(f"/api/admin/claims/{_claim_id(client, editor)}", json={"approve": True, **told}, headers={**editor, **ADONI}).json()
    owner = {**ADONI, "X-Owner-Key": r["owner_url"].split("#", 1)[1]}
    return owner, client.get("/api/owner/me", headers=owner).json()["slug"]


def test_owner_picks_hours_by_buttons(client, editor, db):
    owner, slug = _owned(client, editor, db, "osm-h1")
    send = lambda spec: client.post("/api/owner/me", json={"phone": "98450 12345", "opening_hours": spec}, headers=owner)  # noqa: E731
    assert send("Mon,Tue 09:00-13:00, 12:00-20:00").status_code == 422  # two openings at once
    assert send("Mon 18:00-02:00; Tue 01:00-05:00").status_code == 422 and send("soon").status_code == 422
    assert send("Mon,Tue,Wed,Thu,Fri,Sat 09:00-13:00, 16:00-20:30; Sun 10:00-14:00").status_code == 200
    [u] = [x for x in client.get("/api/admin/owner-updates", headers={**editor, **ADONI}).json() if x["slug"] == slug]
    rows = [{"label": "Mon-Sat", "value": "09:00-13:00, 16:00-20:30"}, {"label": "Sun", "value": "10:00-14:00"}]
    assert u["pending"]["hours"] == rows and u["goes_live"]
    assert client.post(f"/api/admin/owner-updates/{slug}", json={"approve": True}, headers={**editor, **ADONI}).json()["status"] == "published"
    page = client.get(f"/api/places/{slug}", headers=ADONI).json()
    assert page["hours"] == rows and page["open_status"] is not None
    assert send("Mon,Tue,Wed,Thu,Fri,Sat 09:00-13:00, 16:00-20:30; Sun 10:00-14:00").status_code == 422  # nothing new
    assert client.post("/api/owner/me", json={"hours": []}, headers=owner).status_code == 200  # takes the hours away
    client.post(f"/api/admin/owner-updates/{slug}", json={"approve": True}, headers={**editor, **ADONI})
    assert client.get(f"/api/places/{slug}", headers=ADONI).json()["hours"] == []


def test_progress_says_what_to_do_next(client, editor, db):
    look = lambda: client.get("/api/admin/owner-progress", headers={**editor, **ADONI}).json()  # noqa: E731
    before = look()["totals"]
    spot(db, "osm-p1")
    client.post("/api/map-places/osm-p1/claim", json=BODY, headers=ADONI)
    [row] = [s for s in look()["shops"] if s["next"] == "call"]
    assert row["slug"] is None and not row["live"] and "12345" not in str(look())
    r = client.post(f"/api/admin/claims/{_claim_id(client, editor)}", json={"approve": True}, headers={**editor, **ADONI}).json()
    owner = {**ADONI, "X-Owner-Key": r["owner_url"].split("#", 1)[1]}
    slug = client.get("/api/owner/me", headers=owner).json()["slug"]
    mine = lambda: next(s for s in look()["shops"] if s["slug"] == slug)  # noqa: E731
    assert mine()["next"] == "details"
    client.post("/api/owner/me", json={"phone": "98450 12345", "opening_hours": "Daily 09:00-21:00"}, headers=owner)
    assert mine()["next"] == "check"
    client.post(f"/api/admin/owner-updates/{slug}", json={"approve": True}, headers={**editor, **ADONI})
    assert mine()["next"] == "missing" and mine()["missing"] == ["photo"] and mine()["live"]
    with locations.using("adoni"):
        p = db.scalar(select(Place).where(Place.slug == slug))
        db.add(Photo(place_id=p.id, kind="storefront", storage_key="t/p1", variants=[], width=10, height=10, alt_text="x", credit="x", status="published", permission_recorded=True))
        db.commit()
    assert mine()["next"] == "enquiries" and client.get("/api/owner/tools", headers=owner).json()["enquiries"]["asked"] is False
    client.put("/api/owner/enquiries", json={"on": False}, headers=owner)
    assert mine()["next"] == "done" and client.get("/api/owner/tools", headers=owner).json()["enquiries"]["asked"] is True
    client.put("/api/owner/enquiries", json={"on": True}, headers=owner)
    assert mine()["next"] == "alerts"
    assert client.post(f"/api/places/{slug}/enquiry", json={"name": "Customer", "phone": "9845012399", "message": "Rice?"}, headers=ADONI).status_code == 201
    [e] = client.get("/api/owner/enquiries", headers=owner).json()["enquiries"]
    assert client.delete(f"/api/owner/enquiries/{e['id']}", headers=owner).status_code == 204
    client.put("/api/owner/price-answer", json={"rupees": 199}, headers=owner)
    after = look()
    assert mine()["first_enquiry_on"] and "199" not in str(mine())
    assert [after["totals"][k] - before[k] for k in ("asked", "live", "enquiry", "price")] == [1, 1, 1, 1]
