"""What the server writes into a page itself, and which pages wait outside the sitemap (app/page_facts.py)."""

import html
import re
from datetime import time, timedelta

from sqlalchemy import select

from app import locations, page_facts
from app import services as svc
from app.models import BankBranch, BusDeparture, BusRoute, Deadline, Guide, Train, TripPlan
from tests.sitemaps import whole_sitemap
from tests.test_seo import site  # noqa: F401


def _text(client, path):
    main = re.search(r"<main>(.*?)</main>", client.get(path).text, re.S).group(1)
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", main)))


def _listed(client):
    return {html.unescape(u).replace("https://pattikonda.example", "") for u in re.findall(r"<loc>(.*?)</loc>", whole_sitemap(client))}


def test_rahu_kalam_page_has_the_times(client, site):  # noqa: F811
    first = client.get("/api/timings").json()["days"][0]
    for path, word in (("/timings", "Rahu kalam"), ("/timings?lang=te", "రాహుకాలం")):
        text = _text(client, path)
        assert word in text and f"{first['rahu']['start']}–{first['rahu']['end']}" in text and first["sunset"] in text


def test_trains_and_last_dates_are_listed_once_there_are_some(client, site, db):  # noqa: F811
    assert not {"/trains", "/deadlines"} & _listed(client)
    assert 'content="noindex' not in client.get("/trains").text  # it still opens, and can be found again later
    db.add(Train(number="12345", name="Sample Express", name_te="నమూనా ఎక్స్‌ప్రెస్", origin="Guntakal", destination="Kurnool", departs=time(6, 5), days=[0],
                 source="test", status="published"))
    db.add(Deadline(kind="exam", title_en="Sample exam", body_en="Bring a photo.", last_day=svc.local_today() + timedelta(days=9),
                    source_url="https://example.gov.in", status="published"))
    db.commit()
    assert {"/trains", "/deadlines"} <= _listed(client)
    assert "06:05 · 12345 Sample Express · Guntakal → Kurnool · Monday" in _text(client, "/trains")
    assert "సోమవారం" in _text(client, "/trains?lang=te")
    assert "Sample exam" in _text(client, "/deadlines") and "Bring a photo." in _text(client, "/deadlines")


def test_a_bus_route_is_listed_once_it_has_times(client, site, db):  # noqa: F811
    r = db.scalar(select(BusRoute).where(BusRoute.status == "published"))
    r.departures.clear()
    db.commit()
    assert f"/buses/{r.slug}" not in _listed(client)
    r.departures.append(BusDeparture(departs=time(7, 30), bus_type="other"))
    db.commit()
    assert f"/buses/{r.slug}" in _listed(client) and "07:30" in _text(client, f"/buses/{r.slug}")


def test_forms_and_empty_boards_stay_out_and_the_home_page_still_leads_to_them(client, site):  # noqa: F811
    listed = _listed(client)
    assert not {"/" + p for p in page_facts.TOOLS} & listed
    assert "/contact" in listed and not [u for u in listed if u.endswith("/contact") and u != "/contact"]
    assert 'href="/share-photos"' in client.get("/").text


def test_a_guide_has_its_steps(client, site, db):  # noqa: F811
    g = Guide(slug="sample-paper", title_en="Sample paper", title_te="నమూనా పత్రం", summary_en="A paper.", where_en="At the office.", where_te="కార్యాలయంలో.",
              documents=[{"en": "A photo", "te": "ఫోటో"}], steps=[{"en": "Fill the form.", "te": "ఫారం నింపండి."}], tips_en="Go early.", status="published")
    db.add(g)
    db.commit()
    en, te = _text(client, f"/guides/{g.slug}"), _text(client, f"/guides/{g.slug}?lang=te")
    assert "Steps" in en and "Go early." in en and g.steps[0]["en"] in en and g.documents[0]["en"] in en
    assert "దశలు" in te and (g.steps[0].get("te") or g.steps[0]["en"]) in te


def test_a_trip_says_what_each_stop_is_and_how_far(client, site, db):  # noqa: F811
    slug = db.scalar(select(TripPlan.slug).where(TripPlan.status == "published"))
    stop = next((s for s in client.get(f"/api/trips/{slug}").json()["stops"] if s["km_from_previous"]), None)
    text = _text(client, f"/visit/trips/{slug}")
    assert stop and stop["place"]["name_en"] in text and f"{stop['road_km'] or stop['km_from_previous']:g} km from" in text
    if stop["place"]["summary"]:
        assert stop["place"]["summary"] in text
        assert stop["place"]["summary"] not in _text(client, f"/visit/trips/{slug}?lang=te")


def test_a_bank_branch_leads_to_the_others(client, site, db):  # noqa: F811
    for code, bank in (("AAAA0000001", "Sample Bank"), ("AAAA0000002", "Sample Bank"), ("BBBB0000001", "Other Bank")):
        db.add(BankBranch(ifsc=code, bank=bank, branch="Main", area="Pattikonda", rtgs=False, status="published"))
    db.commit()
    page = client.get("/banks/AAAA0000001").text
    assert "/banks/AAAA0000002" in page and "/banks/BBBB0000001" in page
    assert "by NEFT, IMPS, UPI." in page


def test_the_way_to_mantralayam_is_only_offered_in_pattikonda(client, site):  # noqa: F811
    assert client.get("/api/sections", headers={"X-Location": "adoni"}).json()["mantralayam_route"] == 0
    assert 'content="noindex' in client.get("/adoni/mantralayam-route").text


def test_every_section_can_be_written_in_each_language(client, db):
    for town in ("pattikonda", "adoni", "bengaluru"):
        with locations.using(locations.get(town)):
            for head in page_facts.SECTIONS:
                for lang in ("en", "te", "kn"):
                    assert isinstance(page_facts.section(head, db, lang), str)


def _description(client, path):
    return html.unescape(re.search(r'<meta name="description" content="([^"]*)"', client.get(path).text).group(1))


def test_weather_page_holds_the_forecast(client, site, db, monkeypatch):  # noqa: F811
    from app import weather

    today = svc.local_today()
    days = [{"date": (today + timedelta(days=n)).isoformat(), "min_c": 19, "max_c": 26 if n == 0 else 31, "rain_mm": 0.0, "rain_prob": None, "symbol": None} for n in range(-1, 6)]
    kept = {"current": {}, "days": days, "rain_alert": None, "attribution": "MET Norway", "stale": False}
    for hour, today_shown in ((7, True), (20, False)):  # in the evening today's high is only that of the hours left
        at = svc.local_now().replace(hour=hour, minute=0)
        now = [{**d, **({"rest": True} if hour > 15 and d["date"] == today.isoformat() else {})} for d in days]
        monkeypatch.setattr(weather, "get_forecast", lambda db, at=at, now=now: {**kept, "days": now, "fetched_at": at.isoformat()})
        text = _text(client, "/weather")
        assert "No rain expected in Pattikonda for the next 5 days. Days 31°C, nights 19°C." in text
        assert ("26°C" in text) is today_shown and f"{today - timedelta(days=1):%d-%m-%Y}" not in text
    assert f"{today:%d-%m-%Y}: No rain expected in Pattikonda" in _description(client, "/weather")
    assert "వర్షం సూచన లేదు" in _description(client, "/weather?lang=te")
    monkeypatch.setattr(weather, "get_forecast", lambda db: None)
    assert "7-day" in _description(client, "/weather")  # no forecast: the usual words, and the page still opens


def test_timings_description_has_the_date_and_times(client, site):  # noqa: F811
    d = client.get("/api/timings").json()["days"][0]
    said = _description(client, "/timings")
    assert f"{svc.local_today():%d-%m-%Y}: Rahu kalam {d['rahu']['start']}–{d['rahu']['end']}" in said and len(said) <= 160


def test_emergency_page_lists_the_towns_own_stations(client, site, db):  # noqa: F811
    from app.models import Category, Place

    police = db.scalar(select(Category).where(Category.slug == "police"))
    common = {"category_id": police.id, "address": "Main Road"}
    db.add_all([Place(slug="sample-station", name_en="Sample Station", name_te="నమూనా స్టేషన్", status="published", **common),
                Place(slug="hidden-station", name_en="Hidden Station", status="draft", **common)])
    db.commit()
    page = client.get("/emergency").text
    text = _text(client, "/emergency")
    assert "Police stations in Pattikonda" in text and "Sample Station : Main Road" in text and "Hidden Station" not in page
    assert '"category":["hospitals","police"]' in page  # the list travels with the page
    assert "నమూనా స్టేషన్" in _text(client, "/emergency?lang=te")
