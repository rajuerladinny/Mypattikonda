import html
import json
import re

import pytest
from sqlalchemy import select

from app import services as svc
from app.models import Category, Place
from tests.sitemaps import whole_sitemap

INDEX = ('<!doctype html><html lang="en"><head><meta name="description" content="x" /><title>Pattikonda</title></head>'
         '<body><div id="root"></div></body></html>')


@pytest.fixture
def site(tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text(INDEX)
    settings = svc.get_settings()
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    monkeypatch.setattr(settings, "site_url", "https://pattikonda.example")


def _jsonld(page):
    return [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page)]


def test_home_has_keyword_title_town_data_and_content(client, site):
    page = client.get("/").text
    assert re.search(r"<title>Pattikonda \(పత్తికొండ\).*tomato prices.*</title>", page)
    types = [d["@type"] for d in _jsonld(page)]
    assert "WebSite" in types and "City" in types
    root = re.search(r'<div id="root">(.*?)</div>(?:<script type="application/json" id="page-data">.*?</script>)?</body>', page, re.S).group(1)
    assert "<h1>" in root and 'href="/market-prices"' in root and "Mantralayam" in root  # crawlable text and links
    assert '<html lang="en"' in page


def test_telugu_version_and_hreflang(client, site):
    en = client.get("/temples").text
    assert '<link rel="alternate" hreflang="te-IN" href="https://pattikonda.example/temples?lang=te" />' in en
    assert '<link rel="canonical" href="https://pattikonda.example/temples" />' in en
    te = client.get("/temples?lang=te").text
    assert '<html lang="te"' in te and "<title>పత్తికొండ దేవాలయాలు" in te
    assert '<link rel="canonical" href="https://pattikonda.example/temples?lang=te" />' in te
    assert 'og:locale" content="te_IN"' in te
    assert 'href="/visit?lang=te"' in te  # Telugu pages link to Telugu pages


def test_unknown_pages_are_real_404s(client, site):
    for path in ("/nonsense", "/temples/a/b", "/news/football", "/visit/trips/nope", "/learn/nope"):
        r = client.get(path)
        assert r.status_code == 404, path
        assert 'content="noindex' in r.text
    assert client.get("/search?q=x").status_code == 200
    assert 'content="noindex' in client.get("/search?q=x").text


def test_every_app_page_is_known_to_the_server():
    """A page the app shows but the server doesn't know gets a 404 status, and Google reports it as Not found."""
    from pathlib import Path

    from app import locations, seo

    app_tsx = Path(__file__).resolve().parents[2] / "frontend" / "src" / "App.tsx"
    if not app_tsx.exists():
        pytest.skip("frontend not checked out")
    for route in re.findall(r'path="([^"]+)"', app_tsx.read_text()):
        if route == "*":
            continue
        parts = [p for p in route.strip("/").split("/") if p]
        head = parts[0] if parts else ""
        assert head in seo.ROUTES, route
        assert max(len(parts) - 1, 0) in seo.ROUTES[head], route
        assert not head or head in locations.RESERVED, route


def test_owner_pin_link_opens_and_stays_out_of_search(client, site):
    r = client.get("/pin")
    assert r.status_code == 200
    assert 'content="noindex' in r.text


def test_place_page_content_and_breadcrumbs(client, site):
    page = client.get("/visit/mantralayam").text
    data = _jsonld(page)
    assert data[0]["@type"] == "HinduTemple"
    crumbs = next(d for d in data if d["@type"] == "BreadcrumbList")
    assert [i["name"] for i in crumbs["itemListElement"]][-1] == "Mantralayam"
    assert "Raghavendra" in re.search(r'<div id="root">(.*)</div>', page, re.S).group(1)


def test_empty_rentals_wait_but_the_price_page_stays_in_search(client, site):
    assert 'content="noindex, follow"' in client.get("/rentals").text
    prices = client.get("/market-prices").text  # no price yet: still offered, with its own title, and it says so
    assert 'content="noindex' not in prices and "Tomato rates are unavailable for Pattikonda" in prices
    assert re.search(r"<title>(.*?)</title>", prices)[1].startswith("Tomato price today at Pattikonda market")


def test_tomato_price_in_title_snippet(client, site, editor):
    today = svc.local_today().isoformat()
    client.put(f"/api/admin/market-prices/{today}", headers=editor,
               json={"min_rupees": 12, "max_rupees": 20, "modal_rupees": 16, "commodity": "tomato"})
    page = client.get("/market-prices").text
    desc = re.search(r'<meta name="description" content="([^"]*)"', page).group(1)
    assert desc.startswith("Tomato price at Pattikonda market on") and "₹16 per kg" in desc
    te = client.get("/market-prices?lang=te").text
    assert "కిలోకు ₹16" in te


def test_sitemap_pairs_languages(client):
    xml = whole_sitemap(client)
    assert 'xmlns:xhtml="http://www.w3.org/1999/xhtml"' in xml
    assert "<loc>http://localhost:8000/visit/srisailam?lang=te</loc>" in xml
    assert 'hreflang="te-IN" href="http://localhost:8000/visit/srisailam?lang=te"' in xml
    assert "/stories</loc>" in xml and "/weather</loc>" in xml
    robots = client.get("/robots.txt").text
    assert "Disallow: /search" in robots
    # Google must read the page data to see pages as people do; the data itself is never indexed.
    assert "Disallow: /api/\n" not in robots and "Disallow: /api/admin" in robots
    r = client.get("/api/guides")
    assert r.headers["x-robots-tag"] == "noindex"


def test_events_have_event_structured_data(client, site, editor):
    from datetime import timedelta
    start = svc.local_now() + timedelta(days=3)
    r = client.post("/api/admin/events", headers=editor, json={
        "kind": "festival", "title_en": "Sri Rama Navami utsavam", "title_te": "శ్రీరామ నవమి ఉత్సవం", "venue": "Sri Rama temple",
        "starts_at": start.isoformat()})
    assert r.status_code == 201, r.text
    client.post(f"/api/admin/events/{r.json()['id']}/status/published", headers=editor)
    page = client.get("/events").text
    ev = next(d for d in _jsonld(page) if d["@type"] == "Event")
    assert ev["name"] == "Sri Rama Navami utsavam" and ev["location"]["name"] == "Sri Rama temple"
    assert "Sri Rama Navami utsavam" in re.search(r'<div id="root">(.*)</div>', page, re.S).group(1)


def test_home_preloads_its_top_photo_only_on_the_home_page(client, site):
    preload = '<link rel="preload" as="image" href="/assets/pattikonda-market.webp" fetchpriority="high" />'
    assert preload in client.get("/").text
    assert preload not in client.get("/buses").text


def test_empty_sections_stay_out_of_search_until_they_have_content(client, site, editor):
    assert "/doctors</loc>" not in whole_sitemap(client)
    assert re.search(r'<meta name="robots" content="noindex', client.get("/doctors").text)
    assert re.search(r'<meta name="robots" content="noindex', client.get("/news/cricket").text)
    d = client.post("/api/admin/doctors", headers=editor, json={"name": "Dr Test", "clinic_text": "Test clinic"}).json()
    client.post(f"/api/admin/doctors/{d['id']}/status/published", headers=editor)
    assert "<loc>https://pattikonda.example/doctors</loc>" in whole_sitemap(client)
    assert 'name="robots"' not in client.get("/doctors").text
    # Pages that always have something stay listed.
    xml = whole_sitemap(client)
    assert "/weather</loc>" in xml and "/emergency</loc>" in xml and "/market-prices</loc>" in xml


def test_head_requests_answer_like_get_without_a_body(client, site):
    for path in ("/", "/robots.txt", "/sitemap.xml", "/weather"):
        r = client.head(path)
        assert r.status_code == 200 and r.content == b"", path
    assert client.head("/no-such-page-here").status_code == 404
    assert client.head("/sitemap.xml").headers["content-type"].startswith("application/xml")


def test_site_name_tells_this_site_apart(client, site):
    """"Mana Ooru" is another app's whole name; the domain is named by its web address, never plain "Mana Ooru"."""
    import json
    page = client.get("/").text
    sites = [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page)]
    site = next(x for x in sites if x.get("@type") == "WebSite")
    assert site["name"] == "mana-ooru.com"
    assert {"Mana Ooru Pattikonda", "మన ఊరు పత్తికొండ"} <= set(site["alternateName"])
    assert "Mana Ooru" not in site["alternateName"]
    assert 'property="og:site_name" content="Mana Ooru Pattikonda · mana-ooru.com"' in page
    assert re.search("<title>పత్తికొండ[^<]*మన ఊరు</title>", client.get("/?lang=te").text)


def test_short_price_address_goes_to_the_prices_page(client, tmp_path, monkeypatch):
    from app import services as svc
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    r = client.get("/prices?lang=te", follow_redirects=False)
    assert r.status_code == 301 and r.headers["location"] == "/market-prices?lang=te"
    assert client.get("/adoni/prices", follow_redirects=False).headers["location"] == "/adoni/market-prices"


def test_telugu_section_pages_carry_telugu_text():
    """?lang=te section pages explain themselves in Telugu, not only a title, so they aren't near-copies of English."""
    from app import seo
    from app.db import SessionLocal

    with SessionLocal() as db:
        for path in ("/market-prices", "/buses", "/weather", "/emergency", "/temples"):
            te = seo.build(path, db, "te").body
            telugu = [w for w in re.sub(r"<[^>]+>", " ", te).split() if re.search("[\u0c00-\u0c7f]", w)]
            assert len(telugu) >= 40, (path, len(telugu))
            assert "ఈ పేజీ గురించి" in te and "ఎలా ఉపయోగించాలి" in te
            en = seo.build(path, db, "en").body
            assert "About this page" in en and "ఈ పేజీ గురించి" not in en


def test_independent_note_in_page_text_and_site_data():
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as db:
        for path in ("/", "/about", "/contact"):
            assert "mana-ooru.com is an independent site" in seo.build(path, db, "en").body, path
            assert "స్వతంత్ర సైట్" in seo.build(path, db, "te").body, path
        site = next(j for j in seo.build("/", db, "en").jsonld if j.get("@type") == "WebSite")
        assert "independent" in site["description"] and "disambiguatingDescription" in site
        assert "independent site" not in seo.build("/buses", db, "en").body


def test_area_lists_fill_bengaluru_shops_schools_and_doctors_for_search(client, site, db):
    """The Kodigehalli lists live in area_places, not places: the pages must not look empty to search engines."""
    from sqlalchemy import update

    from app import area_places, locations
    from app.models import Location

    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    db.commit()
    locations.refresh(db)
    xml = whole_sitemap(client)
    assert "/bengaluru/shops</loc>" not in xml  # nothing loaded yet
    area_places.sync(db)
    xml = whole_sitemap(client)
    for head in ("shops", "education", "doctors"):
        assert f"<loc>https://pattikonda.example/bengaluru/{head}</loc>" in xml, head
        assert f"<loc>https://pattikonda.example/bengaluru/{head}?lang=kn</loc>" in xml, head
        page = client.get(f"/bengaluru/{head}").text
        assert 'name="robots"' not in page, head
        assert "Kodigehalli" in re.search(r"<title>(.*?)</title>", page).group(1), head
        root = re.search(r'<div id="root">(.*)</div>', page, re.S).group(1)
        assert "near Kodigehalli, KR Puram</h2>" in root and "OpenStreetMap" in root, head
        lists = [d for d in _jsonld(page) if d["@type"] == "ItemList"]
        assert lists and lists[0]["itemListElement"], head
    shops = client.get("/bengaluru/shops").text
    assert "Restaurants and tiffin centres near Kodigehalli" in shops and "Hospitals and clinics near" not in shops
    assert '"@type": "Restaurant"' in shops or '"@type":"Restaurant"' in shops
    schools = client.get("/bengaluru/education").text
    assert "<h2>Schools near Kodigehalli" in schools
    assert "Pharmacies and medical stores near Kodigehalli" in client.get("/bengaluru/doctors").text
    kn = client.get("/bengaluru/shops?lang=kn").text
    assert "ಕೊಡಿಗೇಹಳ್ಳಿ" in re.search(r"<title>(.*?)</title>", kn).group(1)
    # A place residents marked closed leaves the page.
    with locations.using(locations.get("bengaluru")):
        from app.models import AreaPlace
        from sqlalchemy import select
        first = db.scalars(select(AreaPlace).where(AreaPlace.category == "restaurants").order_by(AreaPlace.band, AreaPlace.name)).first()
        name = first.name
        first.gone_on = svc.local_today()
        db.commit()
    assert f"<li>{name} " not in client.get("/bengaluru/shops").text.replace("&amp;", "&")
    # Pattikonda pages are unchanged.
    assert "Kodigehalli" not in client.get("/shops").text


def test_area_pages_for_bengaluru_neighbourhoods(client, site, db, monkeypatch):
    """B3: "Pharmacies near Hoodi" pages, only where the open map data has enough real places."""
    from sqlalchemy import update

    from app import area_places, locations
    from app.models import Location
    from tests.test_city import HOODI, _place

    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    db.commit()
    locations.refresh(db)
    site_dir = svc.get_settings().frontend_dist
    import gzip
    import json as _json
    places = ([_place(f"ovt-p{i}", f"Test Medicals {i}", "pharmacies", HOODI[0] + i * 0.0005, HOODI[1]) for i in range(12)]
              + [_place(f"ovt-r{i}", f"Test Darshini {i}", "restaurants", HOODI[0], HOODI[1] + i * 0.0002) for i in range(95)]
              + [_place(f"ovt-s{i}", f"Test School {i}", "schools", HOODI[0] - 0.001, HOODI[1]) for i in range(3)])
    localities = [{"name": "Hoodi", "name_kn": "ಹೂಡಿ", "lat": HOODI[0], "lon": HOODI[1]},
                  {"name": "Quiet Village", "name_kn": "ಶಾಂತ ಗ್ರಾಮ", "lat": 12.80, "lon": 77.40},  # nothing around: no page
                  {"name": "Hoodi 2nd Stage", "name_kn": "ಹೂಡಿ ೨", "lat": HOODI[0], "lon": HOODI[1] + 0.01},  # not an area name
                  {"name": "Hudi", "name_kn": "ಹೂಡಿ", "lat": HOODI[0], "lon": HOODI[1] + 0.006}]  # another spelling, 650 m on
    cdir = site_dir / "city"
    cdir.mkdir()
    (cdir / "bengaluru.json.gz").write_bytes(gzip.compress(_json.dumps({
        "area": "bengaluru-city", "town": "bengaluru", "kind": "city", "anchor": {"name": "Bengaluru", "lat": 12.9716, "lon": 77.5946},
        "localities": localities, "places": places}).encode()))
    monkeypatch.setattr(area_places, "CITY", cdir)
    for f in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
        f.cache_clear()
    area_places._near_cache.clear()
    try:
        area_places.sync_city(db)
        with locations.using(locations.get("bengaluru")):
            assert [p["slug"] for p in area_places.near_pages(db)] == ["hoodi"]
            assert area_places.near_page(db, "hoodi")["counts"] == {"pharmacies": 12, "restaurants": 95}  # schools: too few
        xml = whole_sitemap(client)
        assert "<loc>https://pattikonda.example/bengaluru/near/hoodi</loc>" in xml
        assert "<loc>https://pattikonda.example/bengaluru/near/hoodi/pharmacies?lang=kn</loc>" in xml
        assert "/near/hoodi/schools" not in xml and "quiet-village" not in xml and "2nd-stage" not in xml
        page = client.get("/bengaluru/near/hoodi/pharmacies").text
        assert 'name="robots"' not in page
        assert re.search(r"<title>(.*?)</title>", page).group(1).startswith("Pharmacies and medical stores near Hoodi, Bengaluru")
        root = re.search(r'<div id="root">(.*)</div>', page, re.S).group(1)
        assert "Test Medicals 0" in root and "OpenStreetMap" in root and "/bengaluru/near/hoodi/restaurants" in root
        assert [d for d in _jsonld(page) if d["@type"] == "ItemList"][0]["itemListElement"][0]["item"]["@type"] == "Pharmacy"
        kn = client.get("/bengaluru/near/hoodi/pharmacies?lang=kn").text
        assert "ಹೂಡಿ ಬಳಿಯ ಔಷಧಾಲಯಗಳು" in kn
        overview = client.get("/bengaluru/near/hoodi").text
        assert "95 restaurants" in overview and "12 pharmacies" in overview
        assert client.get("/bengaluru/near/hoodi/schools").status_code == 404
        assert client.get("/bengaluru/near/quiet-village").status_code == 404
        assert client.get("/near/hoodi").status_code == 404  # Pattikonda has no city list
        api = client.get("/api/near/hoodi", headers={"X-Location": "bengaluru"}).json()
        assert api["name_local"] == "ಹೂಡಿ" and api["counts"] == {"pharmacies": 12, "restaurants": 95} and api["radius"] == 3000
        assert client.get("/api/near/nowhere", headers={"X-Location": "bengaluru"}).status_code == 404
        # another spelling of an area with a page is sent to that page
        r = client.get("/bengaluru/near/hudi/pharmacies?lang=kn", follow_redirects=False)
        assert r.status_code == 301 and r.headers["location"] == "/bengaluru/near/hoodi/pharmacies?lang=kn"
        assert client.get("/api/near/hudi", headers={"X-Location": "bengaluru"}).json()["slug"] == "hoodi"
        assert "/near/hudi" not in whole_sitemap(client)
        area_places.AREA_FIXES["Hoody"] = "Hoodi"  # an owner's correction of a wrong area name redirects too
        try:
            r = client.get("/bengaluru/near/hoody", follow_redirects=False)
            assert r.status_code == 301 and r.headers["location"] == "/bengaluru/near/hoodi"
        finally:
            area_places.AREA_FIXES.pop("Hoody")
        # the city's home page leads to its best-known areas and to all of them, in both languages; other towns have none
        for q in ("", "?lang=kn"):
            home = client.get("/bengaluru/" + q).text
            assert f'href="/bengaluru/near/hoodi{q}"' in home and f'href="/bengaluru/near{q}"' in home
        assert "/near" not in re.search(r'<div id="root">(.*)</div>', client.get("/").text, re.S).group(1)
        assert client.get("/api/near-top", headers={"X-Location": "bengaluru"}).json() == {
            "areas": [{"slug": "hoodi", "name": "Hoodi", "name_local": "ಹೂಡಿ"}]}
        assert client.get("/api/near-top").json() == {"areas": []}
        # lists and places lead to the area pages too: only to pages that exist, and not in towns without any
        blr = {"X-Location": "bengaluru"}
        assert client.get("/api/near-kinds/pharmacies", headers=blr).json()["areas"] == [
            {"slug": "hoodi", "name": "Hoodi", "name_local": "ಹೂಡಿ", "count": 12}]
        assert client.get("/api/near-kinds/hospitals", headers=blr).json()["areas"] == []  # Hoodi has no hospitals page here
        assert client.get("/api/near-kinds/nonsense", headers=blr).status_code == 404
        assert client.get("/api/near-place/nowhere", headers=blr).json() == {"areas": [], "temple": False}
        for path in ("shops", "metro", "about", "visit"):
            assert 'href="/bengaluru/near/hoodi"' in client.get("/bengaluru/" + path).text, path
        assert "/near/" not in re.search(r'<div id="root">(.*)</div>', client.get("/bengaluru/doctors").text, re.S).group(1)
        assert "/near/" not in re.search(r'<div id="root">(.*)</div>', client.get("/shops").text, re.S).group(1)
        with locations.using("bengaluru"):
            hoodi = area_places.near_page(db, "hoodi")
            assert [a["slug"] for a in area_places.near_point(db, hoodi["lat"] + .01, hoodi["lon"])] == ["hoodi"]
            assert area_places.near_point(db, hoodi["lat"] + .05, hoodi["lon"]) == []  # over 3 km away
        kept = area_places._near_cache.pop("bengaluru")  # while the list is first being made, the home page doesn't wait for it
        with area_places._near_building:
            assert client.get("/api/near-top", headers={"X-Location": "bengaluru"}).json() == {"areas": []}
        area_places._near_cache["bengaluru"] = kept
        # the "All areas" page: A to Z, linked from each area page and the sitemap
        index = client.get("/bengaluru/near").text
        assert "<title>All areas of Bengaluru" in index and "/bengaluru/near/hoodi" in index and "ಹೂಡಿ" in index
        assert "/bengaluru/near\"" in overview or "/bengaluru/near<" in overview or 'href="/bengaluru/near"' in overview
        assert "ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು" in client.get("/bengaluru/near?lang=kn").text
        assert client.get("/near").status_code == 404
        assert client.get("/api/near", headers={"X-Location": "bengaluru"}).json() == {
            "groups": [{"letter": "H", "areas": [{"slug": "hoodi", "name": "Hoodi", "name_local": "ಹೂಡಿ"}]}], "popular": ["Hoodi"]}
    finally:
        for f in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
            f.cache_clear()
        area_places._near_cache.clear()


def test_area_pages_for_hyderabad_in_telugu(client, site, db, monkeypatch):
    """The second city: Hyderabad's area pages work like Bengaluru's, in Telugu and English, with its own areas only."""
    from sqlalchemy import update

    from app import area_places, locations
    from app.models import Location
    from tests.test_city import _place

    madhapur = (17.4483, 78.3915)
    db.execute(update(Location).where(Location.slug == "hyderabad").values(status="published"))
    db.commit()
    locations.refresh(db)
    import gzip
    import json as _json
    places = ([_place(f"ovt-hp{i}", f"Hitec Medicals {i}", "pharmacies", madhapur[0] + i * 0.0005, madhapur[1]) for i in range(12)]
              + [_place(f"ovt-hr{i}", f"Biryani House {i}", "restaurants", madhapur[0], madhapur[1] + i * 0.0002) for i in range(95)])
    cdir = svc.get_settings().frontend_dist / "city"
    cdir.mkdir()
    (cdir / "hyderabad.json.gz").write_bytes(gzip.compress(_json.dumps({
        "area": "hyderabad-city", "town": "hyderabad", "kind": "city", "lang": "te",
        "anchor": {"name": "Hyderabad", "lat": 17.385, "lon": 78.4867},
        "localities": [{"name": "Madhapur", "name_te": "మాదాపూర్", "lat": madhapur[0], "lon": madhapur[1]}],
        "places": places}).encode()))
    monkeypatch.setattr(area_places, "CITY", cdir)
    for f in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
        f.cache_clear()
    area_places._near_cache.clear()
    try:
        area_places.sync_city(db)
        hyd = {"X-Location": "hyderabad"}
        assert client.get("/api/localities", headers=hyd).json()["localities"][0]["name_local"] == "మాదాపూర్"
        api = client.get("/api/near/madhapur", headers=hyd).json()
        assert api["name_local"] == "మాదాపూర్" and api["counts"] == {"pharmacies": 12, "restaurants": 95}
        assert client.get("/api/near/madhapur", headers={"X-Location": "bengaluru"}).status_code == 404  # each city its own
        page = client.get("/hyderabad/near/madhapur/pharmacies").text
        assert re.search(r"<title>(.*?)</title>", page).group(1).startswith("Pharmacies and medical stores near Madhapur, Hyderabad")
        assert "Hitec Medicals 0" in page and "Telugu and English" in client.get("/hyderabad/near/madhapur").text
        description = re.search(r'<meta name="description" content="(.*?)"', page).group(1)
        assert description.startswith("12 pharmacies and medical stores within 3 km of Madhapur. Close by: Hitec Medicals 0 (") and len(description) <= 160  # search results cut longer ones
        other = client.get("/hyderabad/near/madhapur/restaurants").text  # the counted words are tried on hospitals and pharmacies first
        assert "near Madhapur, nearest first: " in re.search(r'<meta name="description" content="(.*?)"', other).group(1)
        item = [d for d in _jsonld(page) if d["@type"] == "ItemList"][0]["itemListElement"][0]["item"]
        assert item["address"]["addressRegion"] == "Telangana"
        te = client.get("/hyderabad/near/madhapur/pharmacies?lang=te").text
        assert "మాదాపూర్ దగ్గరి మందుల షాపులు" in te and "ಬಳಿಯ" not in te
        assert re.search(r'name="description" content="మాదాపూర్ నుంచి 3 కి.మీ. లోపు 12 [^"]*దగ్గర్లో: Hitec Medicals 0 \(\d+ మీ\.\)[^"]*దారి', te)
        assert "మాదాపూర్ దగ్గరి దుకాణాలు" in client.get("/hyderabad/near/madhapur?lang=te").text
        index = client.get("/hyderabad/near").text
        assert "<title>All areas of Hyderabad" in index and "/hyderabad/near/madhapur" in index
        assert "హైదరాబాద్‌లోని అన్ని ప్రాంతాలు" in client.get("/hyderabad/near?lang=te").text
        xml = whole_sitemap(client)
        assert "<loc>https://pattikonda.example/hyderabad/near/madhapur/pharmacies?lang=te</loc>" in xml
    finally:
        for f in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
            f.cache_clear()
        area_places._near_cache.clear()


def test_area_spellings_share_a_key():
    from app.area_places import _alias_key

    assert _alias_key("Bellanduru") == _alias_key("Bellandur")
    assert _alias_key("J.P Nagar") == _alias_key("JP Nagar")
    assert _alias_key("Shanthinagar") == _alias_key("Shanti Nagar")
    assert _alias_key("Adugodi") != _alias_key("A Adugodi") != _alias_key("Kadugodi")


def test_owner_area_fixes():
    from app.area_places import fix_areas

    data = fix_areas({"localities": [{"name": "A Adugodi"}, {"name": "Adugodi"}],
                      "places": [{"area": "A Adugodi"}, {"area": "Koramangala"}]})
    assert [loc["name"] for loc in data["localities"]] == ["Adugodi"]
    assert [p["area"] for p in data["places"]] == ["Adugodi", "Koramangala"]


def test_home_pages_link_the_other_open_towns_and_keep_the_note_out_of_snippets(client, db, tmp_path, monkeypatch):
    from sqlalchemy import update

    from app import locations
    from app.config import get_settings
    from app.models import Location

    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", str(tmp_path))
    db.execute(update(Location).where(Location.slug == "adoni").values(status="published"))
    db.commit()
    locations.refresh(db)
    home, adoni = client.get("/").text, client.get("/adoni/").text
    assert '<a href="/adoni/">Adoni</a>' in home and '<a href="/">Pattikonda</a>' in adoni
    assert "/kurnool/" not in home  # a draft stays unlisted
    assert "<div data-nosnippet><p>mana-ooru.com is an independent site" in client.get("/about").text + home


@pytest.mark.parametrize("lang", ["", "?lang=te"])
def test_every_page_can_be_reached_by_links_from_the_home_page(client, site, db, lang):
    """No public page may be known only from the sitemap: following plain links from the home page reaches all of them."""
    from app import seo

    seo._sections_kept.clear()
    place = db.scalar(select(Place).join(Category).where(Place.status == "published", Category.group_key == "visit"))
    place.category = Category(slug="stations-x", name_en="Stations", group_key="landmarks", status="published")  # a kind of place without its own section page
    db.commit()
    want = {html.unescape(u).replace("https://pattikonda.example", "") for u in re.findall(r"<loc>(.*?)</loc>", client.get("/sitemap-pattikonda.xml").text)}
    want = {u for u in want if u.endswith(lang) and (lang or "?" not in u)}
    seen, todo = {"/" + lang}, ["/" + lang]
    while todo:
        root = re.search(r'<div id="root">(.*)</div>', client.get(todo.pop()).text, re.S).group(1)
        for a in re.findall(r'<a [^>]*href="([^"]+)"', root):
            a = html.unescape(a)
            if a in want and a not in seen:
                seen.add(a)
                todo.append(a)
    assert any(u.startswith("/places/") for u in want)
    assert not want - seen, sorted(want - seen)


def test_every_section_has_a_name_for_the_home_page(client, site):
    from app import locations, seo
    from app.routers.pages import STATIC_SITEMAP

    for town in ("pattikonda", "adoni", "bengaluru"):
        with locations.using(locations.get(town)):
            for p in [*STATIC_SITEMAP, "metro", "play", "quiz", "photo-contest", "get-a-website"]:
                assert all(seo._section_name(p, lang) for lang in ("en", "te", "kn")), (town, p)


def test_hyderabad_trip_public_card_and_search_copy(client, site):
    import io
    from PIL import Image

    path = "/journey/hyderabad"
    assert path in client.get("/journey").text
    assert path in whole_sitemap(client)
    assert client.get("/journey/unknown").status_code == 404
    old = client.get("/journey?trip=hyderabad&day=2&lang=te", follow_redirects=False)
    assert old.status_code == 302
    assert old.headers["location"] == path + "?trip=hyderabad&day=2&lang=te"
    r = client.get(path + "?day=3&start=2030-11-08&plan=private")
    assert r.status_code == 200
    assert "Yadadri" in r.text and "Ramoji Film City" in r.text
    assert "2030-11-08" not in r.text and "plan=private" not in r.text
    assert 'rel="canonical" href="https://pattikonda.example/journey/hyderabad"' in r.text
    assert any(x["@type"] == "ItemList" and len(x["itemListElement"]) == 4 for x in _jsonld(r.text))
    assert "హైదరాబాద్" in client.get(path + "?lang=te").text
    card = html.unescape(re.search(r'property="og:image" content="([^"]+)"', r.text).group(1))
    assert "card=hyderabad" in card
    image = client.get(card.removeprefix("https://pattikonda.example"))
    assert image.status_code == 200
    assert Image.open(io.BytesIO(image.content)).size == (1200, 630)


def test_every_family_trip_has_its_own_page_card_and_languages(client, site):
    from app import logos, seo

    assert set(logos.TRIP_CARDS) == set(seo.TRIPS)
    listed, planner = whole_sitemap(client), client.get("/journey").text
    cards = set()
    for city, trip in seo.TRIPS.items():
        path = "/journey/" + city
        assert path in listed and path in planner
        for lang in ("en", "te"):
            r = client.get(f"{path}?lang={lang}")
            title, _, days = trip[lang]
            assert r.status_code == 200 and html.escape(title) in r.text and len(days) == (3 if city in logos.THREE_DAYS else 4)
            assert all(html.escape(day) in r.text for day in days)
        assert len(trip["kn"][2]) == len(days)
        cards.add(client.get(f"/api/brand/pattikonda/share.jpg?card={city}").content)
        assert client.get(f"/journey?trip={city}", follow_redirects=False).headers["location"].startswith(path + "?")
    assert len(cards) == len(seo.TRIPS)
    assert client.get("/journey/visakhapatnam/more").status_code == 404


def test_the_trips_page_lists_every_trip(client, site):
    from app import locations, seo, share_card
    from app.routers.community import COUNTED

    r = client.get("/trips")
    assert r.status_code == 200 and "Family trips" in r.text and "/trips<" in whole_sitemap(client)
    for city, trip in seo.TRIPS.items():
        assert f"/journey/{city}" in r.text and html.escape(trip["en"][0]) in r.text
        assert COUNTED.match(f"/journey/{city}")
    assert COUNTED.match("/trips") and not COUNTED.match("/journey/unknown")
    assert any(x["@type"] == "ItemList" and len(x["itemListElement"]) == len(seo.TRIPS) for x in _jsonld(r.text))
    assert "కుటుంబ యాత్రలు" in client.get("/trips?lang=te").text
    assert "card=trips" in html.unescape(r.text) and client.get("/trips/more").status_code == 404
    # The page where a family makes its own trip.
    assert 'href="/trips/my"' in r.text
    for path, title in (("/trips/my", "Make your own family trip plan"), ("/trips/my?lang=te", "మీ సొంత కుటుంబ యాత్ర"), ("/bengaluru/trips/my?lang=kn", "ನಿಮ್ಮ ಸ್ವಂತ ಕುಟುಂಬ ಪ್ರವಾಸ")):
        r = client.get(path)
        assert r.status_code == 200 and title in r.text and "card=trips" in html.unescape(r.text), path
    assert COUNTED.match("/trips/my") and not COUNTED.match("/trips/other")
    pictures = {client.get(f"/api/brand/pattikonda/share.jpg?card=trips&lang={lang}").content for lang in ("en", "te", "kn")}
    assert len(pictures) == 3 and share_card.trip("hyderabad", "en") not in pictures
    assert "trips" in locations.RESERVED


def test_search_engines_get_the_whole_trip_not_one_line_a_day(client, site):
    from app import seo, trip_text

    assert set(trip_text.trips()) == set(seo.TRIPS)
    for city in seo.TRIPS:
        for lang, i in (("en", 0), ("te", 1)):
            text = html.unescape(client.get(f"/journey/{city}?lang={lang}").text)
            for day in trip_text.trips()[city]["days"]:
                assert day["title"][i] in text and all(s["name"][i] in text for s in day["stops"])
    r = html.unescape(client.get("/journey/visakhapatnam").text)
    assert "Closed on Mondays" in r and "Adult ₹40 · child ₹20" in r and "Open 2:00 pm – 9:00 pm" in r
    trip = next(x for x in _jsonld(client.get("/journey/hyderabad").text) if x["@type"] == "TouristTrip")
    assert trip["itinerary"]["itemListElement"][0]["item"]["name"] == "Golconda Fort"
    assert "Golconda Fort" in client.get("/trips/my").text and "/trips/my<" in whole_sitemap(client)
    with_kn = client.get("/bengaluru/journey/bengaluru?lang=kn").text
    assert "ಮುಚ್ಚಿರುತ್ತದೆ" in with_kn


def test_the_sankranti_page_tells_search_engines_the_dates(client, site):
    r = client.get("/sankranti").text
    for line in ("Bhogi: Thursday, 14 January 2027", "Sankranti: Friday, 15 January 2027", "Kanuma: Saturday, 16 January 2027", "gobbemmalu", 'href="/photo-contest"'):
        assert line in r
    assert "గొబ్బెమ్మలు" in client.get("/sankranti?lang=te").text
    assert "Rangoli at the door" in client.get("/bengaluru/sankranti").text


def test_only_known_missing_links_move_to_live_cities(client, site, monkeypatch):
    from dataclasses import replace

    from app import locations, seo
    from app.routers.pages import _OLD_CITY_LINKS

    town = locations.get("bengaluru")
    original = seo.build
    def with_park(path, db, lang):
        if locations.here().slug == "bengaluru" and path == "places/cubbon-park":
            return seo.Page("Cubbon Park", "Bengaluru")
        return original(path, db, lang)
    monkeypatch.setattr(seo, "build", with_park)
    url = "/places/cubbon-park?lang=kn&area=private"
    assert len(_OLD_CITY_LINKS) == 9
    with monkeypatch.context() as live:
        live.setitem(locations._all(), "bengaluru", replace(town, status="published"))
        r = client.get(url, follow_redirects=False)
        assert r.status_code == 301 and r.headers["location"] == "/bengaluru/places/cubbon-park?lang=kn"
        assert client.get("/bengaluru/shops/demo-kirana", follow_redirects=False).status_code == 404
        assert client.get("/places/no-such-park", follow_redirects=False).status_code == 404
    monkeypatch.setitem(locations._all(), "bengaluru", replace(town, status="draft"))
    assert client.get(url, follow_redirects=False).status_code == 404


def test_an_area_that_gave_way_leads_to_its_neighbour(client, site, monkeypatch):
    from app import area_places

    live = [{"slug": "jayanagar"}]
    monkeypatch.setattr(area_places, "near_pages", lambda db: live)
    r = client.get("/bengaluru/near/byrasandra/hospitals?lang=kn", follow_redirects=False)
    assert r.status_code == 301 and r.headers["location"] == "/bengaluru/near/jayanagar/hospitals?lang=kn"
    from app import locations
    with locations.using(locations.get("bengaluru")):
        live.append({"slug": "byrasandra"})
        assert area_places.near_alias(None, "byrasandra") is None  # its own page is back
        live[:] = []
        assert area_places.near_alias(None, "byrasandra") is None  # nowhere to go
