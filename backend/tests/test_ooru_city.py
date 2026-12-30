"""Bengaluru: a city with areas, Kannada as its second language, and Karnataka's own schemes and guides."""

import json

from sqlalchemy import update

from app import locations, mandi, push
from app import services as svc
from app.guides_content import GUIDES
from app.models import Guide, Location
from app.services import local_today
from tests.sitemaps import whole_sitemap

BLR = {"X-Location": "bengaluru"}


def _publish(db, slug="bengaluru"):
    db.execute(update(Location).where(Location.slug == slug).values(status="published"))
    db.commit()
    locations.refresh(db)


def test_bengaluru_is_a_kannada_city_draft(client):
    b = client.get("/api/location", headers=BLR).json()
    assert (b["kind"], b["second_lang"], b["name_te"], b["state"], b["status"]) == ("city", "kn", "ಬೆಂಗಳೂರು", "Karnataka", "draft")
    # Town centres are public so the phone can suggest the nearest town.
    p = client.get("/api/locations").json()[0]
    assert p["latitude"] == 15.39542 and p["second_lang"] == "te"


def test_state_schemes_and_guides_stay_in_their_state(client, editor, db):
    for g in GUIDES:
        db.add(Guide(**g, status="published"))
    db.commit()
    assert len(client.get("/api/guides").json()) == len(GUIDES)
    assert client.get("/api/guides", headers=BLR).json() == []  # Andhra Pradesh's MeeSeva guides
    ap = client.get("/api/schemes").json()
    blr = client.get("/api/schemes", headers=BLR).json()
    assert {s["level"] for s in blr} <= {"central"} and len(blr) < len(ap)
    # A state scheme added while working on Bengaluru is Karnataka's.
    body = {"slug": "gruha-jyothi", "level": "state", "topic": "housing", "name_en": "Gruha Jyothi",
            "benefit_en": "Free electricity up to a monthly limit.", "who_en": "Households in Karnataka.",
            "how_en": "Apply on the Seva Sindhu portal.", "official_url": "https://sevasindhu.karnataka.gov.in",
            "checked_on": str(local_today())}
    sid = client.post("/api/admin/schemes", headers={**editor, **BLR}, json=body).json()["id"]
    client.post(f"/api/admin/schemes/{sid}/status/published", headers={**editor, **BLR})
    assert "gruha-jyothi" in [s["slug"] for s in client.get("/api/schemes", headers=BLR).json()]
    assert "gruha-jyothi" not in [s["slug"] for s in client.get("/api/schemes").json()]
    # Slugs are still unique across states.
    assert client.post("/api/admin/schemes", headers=editor, json=body).status_code == 409


def test_facts_in_kannada(client):
    facts = client.get("/api/directory", headers=BLR).json()["facts"]
    assert [(f["label_te"], f["value_te"]) for f in facts][:2] == [("ಜಿಲ್ಲೆ", "ಬೆಂಗಳೂರು ನಗರ"), ("ರಾಜ್ಯ", "ಕರ್ನಾಟಕ")]
    assert [f["key"] for f in facts[2:]] == ["std", "population", "station"]
    assert all(any("\u0c80" <= c <= "\u0cff" for c in f["label_te"]) for f in facts)  # every label is Kannada


def test_city_pages_for_search_engines_in_english_and_kannada(client, db, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    _publish(db)
    dashboard = client.get("/bengaluru/neighbourhood?source=android-shortcut")
    assert dashboard.status_code == 200 and "My apartment" in dashboard.text and "noindex" in dashboard.text
    assert client.get("/neighbourhood").status_code == 404
    assert client.get("/bengaluru/neighbourhood/unknown").status_code == 404
    page = client.get("/bengaluru/buses?lang=te").text
    assert '<html lang="en"' in page and 'hreflang="te-IN"' not in page and "తెలుగు" not in page
    assert "Mana Ooru Bengaluru · mana-ooru.com" in page
    # Section pages with Kannada text have a Kannada address too, linked both ways.
    assert 'hreflang="kn-IN" href="http://localhost:8000/bengaluru/buses?lang=kn"' in page
    kn = client.get("/bengaluru/buses?lang=kn").text
    assert '<html lang="kn"' in kn and "<title>ಬೆಂಗಳೂರು ಬಸ್‌ಗಳು ಮತ್ತು ವಿಮಾನ ನಿಲ್ದಾಣ ಪ್ರಯಾಣ</title>" in kn
    assert '<link rel="canonical" href="http://localhost:8000/bengaluru/buses?lang=kn" />' in kn
    assert 'content="kn_IN"' in kn and 'href="/bengaluru/temples?lang=kn">ದೇವಾಲಯಗಳು<' in kn
    # Pages without Kannada text stay English, with no Kannada address.
    detail = client.get("/bengaluru/places/lalbagh?lang=kn").text
    assert '<html lang="en"' in detail and "kn-IN" not in detail
    xml = whole_sitemap(client)
    assert "/bengaluru/buses</loc>" in xml and "/bengaluru/buses?lang=te" not in xml
    assert "<loc>http://localhost:8000/bengaluru/buses?lang=kn</loc>" in xml
    assert 'hreflang="kn-IN" href="http://localhost:8000/bengaluru/buses?lang=kn"' in xml
    assert "/bengaluru/guides/autopay?lang=kn" not in xml
    # Telugu towns are unchanged.
    assert "?lang=kn" not in client.get("/temples").text


def test_prices_are_imported_for_every_towns_district():
    towns = ["Anantapur", "Bangalore", "Hyderabad", "Kurnool", "NTR", "Visakhapatnam"]
    asked = mandi.districts()
    assert asked[:6] == towns and asked[6:] == mandi.MARKET_DATA["districts"]  # then those of the markets around them
    assert mandi.market_name("Gooty") == "Gooty" and mandi.market_name("Anantapur") == "Anantapur"
    assert mandi.market_name("Bangalore") == "Bangalore"
    assert mandi.market_name("Bowenpally") == "Bowenpally"


def test_alerts_in_english_for_kannada_towns(db, monkeypatch):
    got = []
    monkeypatch.setattr(push, "_deliver", lambda sub, vapid, subject, payload, ttl=0: got.append(payload["title"]) or "sent")
    with locations.using("bengaluru"):
        db.add(push.PushSubscription(endpoint="https://fcm.googleapis.com/b", p256dh="k", auth="a", topics=["notices"], lang="te"))
        db.commit()
        push.send_topic(db, "notices", {"en": "Water cut", "te": "నీటి సరఫరా"}, {"en": "x"}, url="/notices")
    assert got == ["Water cut"]


def test_admins_can_add_a_city(client, editor):
    r = client.post("/api/admin/locations", headers=editor, json={
        "slug": "mysuru", "name_en": "Mysuru", "name_te": "ಮೈಸೂರು", "district": "Mysuru", "state": "Karnataka",
        "latitude": 12.30, "longitude": 76.64, "mandi_market": "Mysore", "mandi_district": "Mysore", "kind": "city", "second_lang": "kn"})
    assert r.status_code == 201 and (r.json()["kind"], r.json()["second_lang"]) == ("city", "kn")
    bad = client.post("/api/admin/locations", headers=editor, json={**r.json(), "slug": "x2", "second_lang": "ta"})
    assert bad.status_code == 422



def test_each_town_has_only_its_own_slides(tmp_path, client, db):
    """Bengaluru's slider shows Bengaluru's landmarks; Pattikonda's slider never shows them, and back."""
    import json

    from PIL import Image

    from app import repo_photos
    from app.db import current_location

    root = tmp_path / "photos"
    (root / "bengaluru").mkdir(parents=True)
    (root / "srisailam").mkdir()
    Image.new("RGB", (1600, 1000), "teal").save(root / "bengaluru" / "vidhana-soudha.jpg")
    Image.new("RGB", (1600, 1000), "gray").save(root / "srisailam" / "gopuram.jpg")
    ok = {"permission": "Free licence: CC BY-SA 4.0, via Wikimedia Commons", "credit": "A. Photographer", "kind": "landmark"}
    (root / "photos.json").write_text(json.dumps({"photos": [
        {**ok, "file": "bengaluru/vidhana-soudha.jpg", "town": "bengaluru", "place": "vidhana-soudha",
         "slide": {"title_en": "Vidhana Soudha", "title_te": "ವಿಧಾನ ಸೌಧ", "order": 1}},
        {**ok, "file": "srisailam/gopuram.jpg", "place": "srisailam", "slide": {"title_en": "Srisailam", "order": 1}},
        {**ok, "file": "srisailam/gopuram.jpg", "town": "nowhere", "place": "srisailam"},
    ]}))
    token = current_location.set(None)  # as on server start: no town chosen
    try:
        out = repo_photos.sync(db, root)
    finally:
        current_location.reset(token)
    assert "bengaluru/vidhana-soudha.jpg: shown" in out and any("unknown town 'nowhere'" in line for line in out)
    blr = client.get("/api/slides", headers=BLR).json()
    home = client.get("/api/slides").json()
    assert [s["title_en"] for s in blr] == ["Vidhana Soudha"]
    assert "Vidhana Soudha" not in [s["title_en"] for s in home] and "Srisailam" in [s["title_en"] for s in home]
    # Bengaluru's landmarks are its own listings, with their source.
    place = client.get("/api/places/vidhana-soudha", headers=BLR).json()
    assert place["name_te"] == "ವಿಧಾನ ಸೌಧ"
    assert client.get("/api/places/vidhana-soudha").status_code == 404


def test_new_rayalaseema_towns_are_drafts_with_their_own_landmarks(client):
    for slug, te in (("kurnool", "కర్నూలు"), ("guntakal", "గుంతకల్లు"), ("gooty", "గుత్తి"), ("anantapur", "అనంతపురం")):
        t = client.get("/api/location", headers={"X-Location": slug}).json()
        assert (t["name_te"], t["status"], t["second_lang"]) == (te, "draft", "te")
    gooty = client.get("/api/places?group=visit", headers={"X-Location": "gooty"}).json()["items"]
    # Gooty's own landmark, plus only temples from the circuits (app/temple_circuits.py), never another town's landmarks.
    assert "gooty-fort" in [p["slug"] for p in gooty]
    assert all(p["category"]["slug"] == "temples" for p in gooty if p["slug"] != "gooty-fort")
    # Adoni's landmarks wait for its editors (no details yet), so nothing half-checked is shown.
    assert [p for p in client.get("/api/places?limit=50", headers={"X-Location": "adoni"}).json()["items"] if p["category"]["group"] != "visit"] == []


def test_city_areas_filter_listings(client, editor):
    areas = client.get("/api/towns", headers=BLR).json()
    by = {a["slug"]: a for a in areas}
    assert by["whitefield"]["kind"] == "area" and by["whitefield"]["name_te"] == "ವೈಟ್‌ಫೀಲ್ಡ್"
    assert by["whitefield"]["latitude"] == 12.97 and by["jayanagar"]["latitude"] == 12.925
    assert {"indiranagar", "sarjapur-road"} <= by.keys()
    anchor = by["kodigehalli-kr-puram"]
    assert (anchor["latitude"], anchor["longitude"]) == (13.004874, 77.730565)
    assert all(a["latitude"] and a["longitude"] for a in areas if a["kind"] == "area")
    assert "whitefield" not in [t["slug"] for t in client.get("/api/towns").json()]  # Pattikonda's villages only
    # A shop placed in Whitefield shows under that area, with its area on the card.
    hdr = {**editor, **BLR}
    body = {"slug": "itpl-medicals", "category_slug": "pharmacies", "name_en": "ITPL Medicals", "town_slug": "whitefield"}
    r = client.post("/api/admin/places", headers=hdr, json=body)
    assert r.status_code == 201 and r.json()["town_slug"] == "whitefield"
    client.post("/api/admin/places/itpl-medicals/status/published", headers=hdr)
    wf = client.get("/api/places?area=whitefield", headers=BLR).json()["items"]
    assert [p["slug"] for p in wf] == ["itpl-medicals"] and wf[0]["area"]["name_en"] == "Whitefield"
    assert client.get("/api/places?area=koramangala", headers=BLR).json()["items"] == []
    # An area of another town is unknown here.
    bad = client.post("/api/admin/places", headers=editor, json={**body, "slug": "x-shop"})
    assert bad.status_code == 422


def test_bengaluru_launch_checks_and_regional_bus_types(client, editor):
    here = client.get("/api/buses/board", headers=BLR).json()["types"]
    assert "pv" not in here and all(v["women_free"] is None for v in here.values())
    assert client.get("/api/buses/board").json()["types"]["pv"]["women_free"]
    rows = client.get("/api/admin/locations", headers=editor).json()
    checks = {c["key"]: c for r in rows if r["slug"] == "bengaluru" for c in r["readiness"]}
    assert checks["areas"]["ok"] and checks["areas"]["have"] >= 18
    assert not checks["metro"]["ok"] and not checks["places"]["ok"]
    assert all(c["key"] != "metro" for r in rows if r["slug"] == "pattikonda" for c in r["readiness"])

def test_kodigehalli_upgrades_original_lake_seed_once(db):
    from app.models import Town
    from app.pilot import PILOT
    from app.town_landmarks import seed_areas

    with locations.using("bengaluru"):
        area = db.query(Town).filter_by(slug=PILOT["area"]).one()
        area.latitude, area.longitude = 13.00308333, 77.72952778
        area.source = "https://data.opencity.in/download/1319334b-2855-4afa-bc40-3854347d4e9c.pdf#page=224"
        db.commit()
        seed_areas(db)
        db.refresh(area)
        assert (area.latitude, area.longitude) == (PILOT["lat"], PILOT["lng"])
        assert "sowmya-sankalp" in area.source
        area.latitude, area.longitude = 13.005, 77.731
        db.commit()
        seed_areas(db)
        db.refresh(area)
        assert (area.latitude, area.longitude) == (13.005, 77.731)


def test_city_pages_have_no_pattikonda_or_andhra_text(client, db, tmp_path, monkeypatch):
    """Bengaluru's pages for search engines speak of Bengaluru and Karnataka, not the Andhra Pradesh
    market town the page text was first written for."""
    import re
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    _publish(db)
    for path in ("", "market-prices", "schemes", "guides", "journey", "alerts", "holidays", "contact", "today", "places/lalbagh"):
        page = client.get(f"/bengaluru/{path}").text
        if not path:  # the home page's list of the other open towns names Pattikonda, once, as a link
            page, lists = re.subn(r'<h2>Other towns and cities</h2><ul><li><a href="/">Pattikonda</a></li></ul>', "", page)
            assert lists == 1
        # The town menu's list in every page's data names the other towns too (it isn't text on the page); the rest of the data is checked.
        block = re.search(r'<script type="application/json" id="page-data">(.*?)</script>', page, re.S)
        data = json.loads(block.group(1))["data"]
        rest = [item for item in data if item[0] != ["ooru-list"]]
        assert len(rest) == len(data) - 1
        page = page.replace(block.group(0), json.dumps(rest, ensure_ascii=False))
        hits = re.findall(r"Pattikonda|పత్తికొండ|Andhra|Kurnool|Annadata|Talliki|NTR Bharosa|Tomato price|in English and Telugu", page)
        assert not hits, (path, hits)
    assert "Karnataka government holidays" in client.get("/bengaluru/holidays").text
    assert '"addressRegion": "Karnataka"' in client.get("/bengaluru/places/lalbagh").text
    # Pattikonda keeps its own text.
    assert "About Pattikonda" in client.get("/").text and "Tomato price" in client.get("/").text


def test_show_only_one_area_hides_the_others_and_brings_them_back(client, editor, writer, db):
    from app.models import Town

    def public():
        return {a["slug"] for a in client.get("/api/towns", headers=BLR).json() if a["kind"] == "area"}

    before, villages = public(), client.get("/api/towns").json()
    assert {"kodigehalli-kr-puram", "whitefield", "koramangala"} <= before
    # An area an editor had already taken down by hand stays down after "bring back".
    with locations.using("bengaluru"):
        db.query(Town).filter_by(slug="jayanagar").one().status = "draft"
        db.commit()
    assert client.post("/api/admin/towns/only/kodigehalli-kr-puram", headers={**writer, **BLR}).status_code == 403
    r = client.post("/api/admin/towns/only/kodigehalli-kr-puram", headers={**editor, **BLR})
    assert r.status_code == 200 and r.json()["kept"] == "kodigehalli-kr-puram"
    assert public() == {"kodigehalli-kr-puram"}
    assert "jayanagar" not in r.json()["hidden"] and "whitefield" in r.json()["hidden"]
    assert client.get("/api/admin/towns/hidden-areas", headers={**editor, **BLR}).json()["slugs"] == r.json()["hidden"]
    # Nothing is deleted, and Pattikonda's villages are untouched.
    with locations.using("bengaluru"):
        assert db.query(Town).filter_by(slug="whitefield").one().status == "draft"
    assert client.get("/api/towns").json() == villages
    assert client.post("/api/admin/towns/only/nowhere", headers={**editor, **BLR}).status_code == 404
    back = client.post("/api/admin/towns/hidden-areas/restore", headers={**editor, **BLR}).json()["restored"]
    assert "whitefield" in back
    assert public() == before - {"jayanagar"}
    assert client.get("/api/admin/towns/hidden-areas", headers={**editor, **BLR}).json()["slugs"] == []


def test_every_town_with_a_list_sends_the_app_its_centre_and_well_known_areas(client):
    from app import area_places

    for city in area_places._city_meta():
        h = {"X-Location": city["town"]}
        here = client.get("/api/location", headers=h).json()
        assert here["centre"] == {"lat": city["anchor"]["lat"], "lon": city["anchor"]["lon"]}
        r = client.get("/api/localities", headers=h).json()
        names = {x["name"].lower() for x in r["localities"]}
        chosen = area_places.NEAR_PREFER.get(city["town"]) or area_places._POPULAR_MORE.get(city["town"]) or ()
        assert r["popular"][:len(chosen)] == list(chosen)
        assert sum(n.lower() in names for n in r["popular"]) >= min(4, len(chosen)), city["town"]


def test_a_new_town_needs_nothing_in_the_app(client, db, monkeypatch):
    """Its row and its list of places are enough: centre, areas and well-known areas follow from them."""
    from app import area_places

    db.add(Location(slug="newtown", name_en="Newtown", name_te="న్యూటౌన్", district="Kurnool", state="Andhra Pradesh",
                    latitude=15.5, longitude=77.9, mandi_market="Newtown", status="published", sort_order=99))
    db.commit()
    locations.refresh(db)
    area = {"name": "Fort Road", "name_local": "ఫోర్ట్ రోడ్", "lat": 15.51, "lon": 77.91}
    city = {"town": "newtown", "area": "newtown", "lang": "te", "anchor": {"name": "Newtown", "lat": 15.5012, "lon": 77.9034}, "localities": [area]}
    monkeypatch.setattr(area_places, "_city_meta", lambda: (city,))
    monkeypatch.setattr(area_places, "near_pages", lambda _db: [area | {"slug": "fort-road", "map_name": "Fort Road"}])
    h = {"X-Location": "newtown"}
    here = client.get("/api/location", headers=h).json()
    assert here["city_list"] and here["centre"] == {"lat": 15.5012, "lon": 77.9034} and here["metro"] is False
    assert client.get("/api/localities", headers=h).json()["popular"] == ["Fort Road"]
