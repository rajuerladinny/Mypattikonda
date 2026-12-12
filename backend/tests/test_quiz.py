"""The weekly town quiz: questions made only from published, checked information, the right answer always
true to that data, fixed for the week, hidden until an admin switches it on, anonymous scores."""

import random
from datetime import time, timedelta

from sqlalchemy import select

from app import locations
from app import services as svc
from app.models import BusDeparture, BusRoute, Holiday, MarketPrice
from app.routers import quiz


def _data(db):
    today = svc.local_today()
    with locations.using("pattikonda"):
        for i, (dest, first) in enumerate([("Gooty", time(5, 30)), ("Kurnool", time(6, 15)), ("Adoni", time(7, 0)), ("Dhone", time(8, 45))]):
            r = BusRoute(slug=f"quiz-{i}", origin="Pattikonda", destination=dest, boarding_point="Bus station",
                         operator="APSRTC", status="published")
            r.departures.append(BusDeparture(departs=first, bus_type="pv", days=[]))
            r.departures.append(BusDeparture(departs=time(first.hour + 4, 0), bus_type="pv", days=[]))
            r.departures.append(BusDeparture(departs=time(4, 0), bus_type="pv", days=[6]))  # Sundays only: not "first"
            db.add(r)
        for i, name in enumerate(["Sankranti", "Republic Day", "Ugadi", "Ambedkar Jayanti"]):
            db.add(Holiday(day=today + timedelta(days=10 + 30 * i), name_en=name, kind="public", source="test", status="published"))
        db.add(Holiday(day=today + timedelta(days=5), name_en="Draft day", kind="public", source="test", status="draft"))
        for crop, paise in (("tomato", 2000), ("onion", 3100), ("chillies", 15000), ("groundnut", 6000), ("cotton", 7000)):
            for d in (0, 2):
                db.add(MarketPrice(market=locations.here().mandi_market, commodity=crop, price_date=today - timedelta(days=d),
                                   min_paise=paise - 100, max_paise=paise + 100, modal_paise=paise, source="test"))
        db.commit()


def test_questions_are_true_to_the_site(client, db):
    _data(db)
    with locations.using("pattikonda"):
        qs = quiz.candidates(db, quiz.week_of(svc.local_today()))
    kinds = [q["kind"] for q in qs]
    assert {"bus-first", "holiday", "price-high"} <= set(kinds) and len(qs) >= quiz.QUESTIONS
    assert len(set(kinds[:4])) == 4  # one of each kind before any repeats
    first = {"Gooty": "5:30 am", "Kurnool": "6:15 am", "Adoni": "7:00 am", "Dhone": "8:45 am"}
    for q in qs:
        assert len(q["options"]) == 4 and len({o["en"] for o in q["options"]}) == 4
        right = q["options"][q["answer"]]["en"]
        if q["kind"] == "bus-first":
            dest = q["en"].split(" to ")[1].split(" leave")[0]
            assert right == first[dest]
            assert "4:00 am" != right
        if q["kind"] == "holiday":
            assert "Draft day" not in q["en"]
        if q["kind"] == "price-high":  # rupees per kg (stored as paise per kg for every crop)
            per_kg = {"Tomato": 20, "Onion": 31, "Dry chillies": 150, "Groundnut": 60, "Cotton": 70}
            assert right == max((o["en"] for o in q["options"]), key=lambda n: per_kg[n])


def test_hidden_until_switched_on_and_fixed_for_the_week(client, db, editor, writer):
    assert client.get("/api/games/quiz").json() == {"enabled": False}
    assert client.get("/api/sections").json()["quiz"] == 0
    assert client.put("/api/admin/quiz", json={"on": True}, headers=writer).status_code == 403
    preview = client.get("/api/admin/quiz", headers=writer).json()
    if preview["available"] < quiz.QUESTIONS:  # a town without enough checked information cannot switch it on
        assert client.put("/api/admin/quiz", json={"on": True}, headers=editor).status_code == 422
    _data(db)
    assert client.put("/api/admin/quiz", json={"on": True}, headers=editor).json()["on"] is True
    g = client.get("/api/games/quiz").json()
    assert g["enabled"] and len(g["questions"]) == quiz.QUESTIONS and g["stats"]["players"] == 0
    assert client.get("/api/sections").json()["quiz"] == 1
    with locations.using("pattikonda"):  # later edits do not change a week already started
        db.query(Holiday).delete()
        db.commit()
    assert client.get("/api/games/quiz").json()["questions"] == g["questions"]
    assert client.get("/api/games/quiz", headers={"X-Location": "bengaluru"}).json() == {"enabled": False}


def test_scores_are_anonymous_and_compared_with_the_town(client, db, editor):
    _data(db)
    client.put("/api/admin/quiz", json={"on": True}, headers=editor)
    week = client.get("/api/games/quiz").json()["week"]
    for score, secs in ((5, 60), (3, 40), (2, 90)):
        assert client.post("/api/games/quiz/result", json={"week": week, "score": score, "seconds": secs}).status_code == 200
    r = client.post("/api/games/quiz/result", json={"week": week, "score": 4, "seconds": 50}).json()
    assert r["players"] == 4 and r["better_than_pct"] == 67 and r["average"] == 3.5
    last = (svc.local_today() - timedelta(days=7)).isoformat()
    assert client.post("/api/games/quiz/result", json={"week": last, "score": 5, "seconds": 9}).status_code == 422
    assert client.post("/api/games/quiz/result", json={"week": week, "score": 6, "seconds": 9}).status_code == 422


def _temples(db):
    from app.models import Category, Place
    with locations.using("pattikonda"):
        cat = db.scalar(select(Category).where(Category.slug == "temples"))
        here = locations.here()
        for old in db.scalars(select(Place).where(Place.travel.is_not(None))):
            old.status = "draft"  # only the places below take part
        rows = [("mantralayam", "Mantralayam", "Sri Raghavendra Swamy (Brindavana)", "Kurnool", 0.6),
                ("ahobilam", "Ahobilam", "Sri Lakshmi Narasimha Swamy", "Nandyal", 1.0),
                ("urukunda", "Urukunda", "Sri Lakshmi Narasimha Swamy and Sri Eranna Swamy", "Kurnool", 0.3),
                ("lepakshi", "Lepakshi", "Sri Veerabhadra Swamy", "Sri Sathya Sai", 1.6),
                ("tadipatri", "Tadipatri", "Sri Ramalingeswara Swamy (Shiva)", "Anantapur", 0.9),
                ("avva", "Lakshmamma Avva, Adoni", "Sri Mahayogi Lakshmamma Avva (samadhi)", "Kurnool", 0.4)]
        for slug, name, god, district, dlat in rows:
            db.add(Place(slug=f"quiz-{slug}", category_id=cat.id, name_en=name, status="published", latitude=here.latitude + dlat,
                         longitude=here.longitude, travel={"deity_en": god, "district": district}))
        db.commit()
    return {name: (god, district, dlat) for _, name, god, district, dlat in rows}


def test_gives_away_catches_shared_words_and_stems():
    assert quiz._gives_away("Sri Mahanandeeswara Swamy (Shiva)", "Mahanandi")
    assert quiz._gives_away("Sri Raghavendra Swamy", "Raghavendra Swamy Mutt")
    assert not quiz._gives_away("Sri Raghavendra Swamy (Brindavana)", "Mantralayam")
    assert not quiz._gives_away("Sri Veerabhadra Swamy", "Sri Ramalingeswara Swamy (Shiva)")


def test_visit_questions_use_checked_travel_details(client, db):
    facts = _temples(db)
    seen = set()
    with locations.using("pattikonda"):
        start = quiz.week_of(svc.local_today())
        for k in range(20):
            for q in quiz._visit(db, random.Random(k)):
                seen.add(q["kind"])
                right = q["options"][q["answer"]]["en"]
                names = [o["en"] for o in q["options"]]
                assert len(set(names)) == 4
                if q["kind"] == "visit-deity":
                    place = q["en"].removeprefix("Who is worshipped at ").removesuffix("?")
                    assert right == facts[place][0]
                    assert place != "Lakshmamma Avva, Adoni"  # its name gives the answer away
                    assert not any(quiz._gives_away(n, right) for n in names if n != right)  # no near-copies
                if q["kind"] == "visit-district":
                    place = q["en"].removeprefix("In which district is ").removesuffix("?")
                    assert right == facts[place][1]
                if q["kind"] == "visit-far":
                    assert right == max(names, key=lambda n: facts[n][2])
        assert quiz.candidates(db, start)  # the new kinds join the weekly mix
    assert seen == {"visit-deity", "visit-district", "visit-far"}
