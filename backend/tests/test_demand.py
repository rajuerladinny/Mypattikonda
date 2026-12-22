"""M12: how a town is doing. Searches counted once and answered by any list, small numbers hidden, guesses tested."""

from datetime import timedelta

from app import demand, locations
from app.models import BusRoute, Category, PageStat, Place, SearchStat, VisitStat
from app.services import local_today


def _row(db, query):
    db.expire_all()
    with locations.using("pattikonda"):
        r = db.query(SearchStat).filter_by(query=query).one_or_none()
        return r and (r.searches, r.results)


def test_a_search_answered_by_another_list_is_not_missed(client, db):
    from app.routers.community import record_search

    with locations.using("pattikonda"):
        db.add(BusRoute(slug="to-samplepur", origin="Pattikonda", destination="Samplepur", boarding_point="Bus stand", operator="Sample", status="published"))
        db.commit()
        record_search(db, "Early Answer", 7, count=0)  # the city's list answers before the directory
    client.get("/api/bus-routes?q=samplepur")
    client.get("/api/places?q=Samplepur")
    assert _row(db, "samplepur") == (1, 1)  # one search, found in the bus list, in either order
    client.get("/api/places?q=early answer")
    assert _row(db, "early answer") == (1, 7)
    client.get("/api/places?q=nothingsuch")
    client.get("/api/bus-routes?q=nothingsuch")
    client.get("/api/places?q=nothingsuch&open_now=true")  # asked again every minute by the page
    assert _row(db, "nothingsuch") == (1, 0)
    for private in ("98480 22338", "someone@example.com"):
        client.get("/api/places", params={"q": private})
        assert _row(db, private) is None


def test_the_city_list_answers_the_search_too(client, db, monkeypatch):
    from app import city_search

    monkeypatch.setattr(city_search, "search", lambda db, q: [{"id": 1}] * 3)
    h = {"X-Location": "bengaluru"}
    client.get("/api/places?q=zumba class", headers=h)
    client.post("/api/city-search", headers=h, json={"q": "Zumba class"})
    with locations.using("bengaluru"):
        r = db.query(SearchStat).filter_by(query="zumba class").one()
        assert (r.searches, r.results) == (1, 3)


def test_report_hides_small_numbers_and_looks_again(client, db, editor):
    t = local_today()
    add = lambda q, n, ago, found=0: db.add(SearchStat(day=t - timedelta(days=ago), query=q, searches=n, results=found))  # noqa: E731
    with locations.using("pattikonda"):
        for ago in (1, 3):
            add("bike repair", 4, ago)
            add("sample hall", 3, ago)
            add("hospital", 10, ago, 2)
            add("kodigehalli map · schools · 1 km · no match", 9, ago)
        add("bike repair", 5, 30)
        add("one busy day", 40, 2)    # one day only: could be one person
        add("rare thing", 1, 1)
        add("today only", 30, 0)      # today isn't over
        cat = db.query(Category).filter_by(slug="pharmacies").one()
        db.add(Place(slug="sample-hall", name_en="Sample Hall", category=cat, status="published"))
        db.commit()
    assert client.get("/api/admin/demand").status_code == 401
    d = client.get("/api/admin/demand", headers=editor).json()
    assert [(m["query"], m["searches"], m["change_pct"], m["found_now"]) for m in d["missed"]] == [
        ("bike repair", 8, 60, False), ("sample hall", 6, None, True)]
    assert [m["query"] for m in d["top"]] == ["hospital"]
    assert (d["searches"], d["missed_searches"], d["hidden_searches"]) == (75, 55, 41)
    assert next(k for k in d["kinds"] if k["category"] == "hospitals")["searches"] == 20
    assert d["next_week"] is None and d["areas"] == [] and not d["city"]
    other = client.get("/api/admin/demand", headers={**editor, "X-Location": "gooty"}).json()
    assert other["searches"] == 0 and other["weeks"] == [] and other["missed"] == []


def test_weeks_and_area_pages(client, db, editor):
    t = local_today()
    with locations.using("pattikonda"):
        for ago in range(0, 25):  # three whole weeks and a part of one
            db.add(VisitStat(day=t - timedelta(days=ago), visitors=10 if ago <= 7 else 5, returning=0))
        db.commit()
    d = client.get("/api/admin/demand", headers=editor).json()
    assert [w["visitors"] for w in d["weeks"]] == [35, 35, 70] and d["change_pct"]["visitors"] == 100
    ua = {"User-Agent": "Mozilla/5.0"}
    for path in ("/near/madhapur", "/near/madhapur/pharmacies"):
        client.post("/api/stats/view", json={"path": path}, headers=ua)
    with locations.using("pattikonda"):
        assert db.query(PageStat).filter_by(path="/near/madhapur").one().views == 2


def test_a_guess_must_beat_the_same_as_last_week():
    assert demand.guess([100] * 5) is None                      # too few weeks to test
    assert demand.guess([100, 90, 100, 90, 100, 20]) is None    # too few visitors
    grows = demand.guess([100, 150, 200, 250, 300, 350, 400])
    assert (grows["method"], grows["value"], grows["miss"], grows["baseline_miss"]) == ("trend", 450, 0, 50)
    zigzag = demand.guess([100, 200, 100, 200, 100, 200, 100, 200])
    assert zigzag["method"] == "average" and zigzag["miss"] < zigzag["baseline_miss"]
    steps = demand.guess([100, 100, 100, 200, 200, 200, 200, 200])
    assert steps["method"] == "same" and steps["value"] == 200  # nothing clearly better: say it stays the same
    assert steps["low"] <= steps["value"] <= steps["high"]
