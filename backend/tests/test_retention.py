"""app/retention.py: data people send is deleted when its time is up, in every town, and the Privacy page says so."""

from datetime import timedelta

from sqlalchemy import select

from app import locations, retention
from app import services as svc
from app.models import AreaPlace, AreaPlaceCheck, PinLink, ShopPositionTip

BLR = "bengaluru"


def _tip(db, ref, voter, days_ago=0, used=False, town=BLR):
    today = svc.local_today()
    with locations.using(town):
        db.add(ShopPositionTip(ref_id=ref, lat=13.0049, lon=77.7304, accuracy=12, voter_hash=voter, ip_hash="n" + voter,
                               day=today - timedelta(days=days_ago), used_on=today if used else None))
        db.commit()


def _all(db, model):
    return db.execute(select(model.__table__)).all()  # every town, no per-town filter


def test_old_and_used_readings_and_spent_pin_links_are_deleted_in_every_town(db):
    today = svc.local_today()
    _tip(db, "shop-a", "fresh", days_ago=3)
    _tip(db, "shop-a", "old", days_ago=retention.TIP_DAYS + 1)
    _tip(db, "shop-b", "used", used=True)
    _tip(db, "shop-c", "other-town-old", days_ago=40, town="pattikonda")
    with locations.using(BLR):
        db.add_all([PinLink(key_hash="a" * 64, ref_id="shop-a", created_on=today, expires_on=today + timedelta(days=14)),
                    PinLink(key_hash="b" * 64, ref_id="shop-b", created_on=today - timedelta(days=60),
                            expires_on=today - timedelta(days=46), used_on=today - timedelta(days=50)),
                    PinLink(key_hash="c" * 64, ref_id="shop-c", created_on=today - timedelta(days=50),
                            expires_on=today - timedelta(days=36))])
        db.commit()
    assert retention.due_count(db, retention.RULES[0]) == 3
    assert retention.run(db) == {"im-here": 3, "pin-links": 2, "apartment-checks": 0, "closed-reports": 0, "area-requests": 0, "outage-answers": 0, "local-issues": 0, "enquiries": 0, "shop-reservations": 0, "stock-price-alerts": 0, "invites": 0, "neighbour-needs": 0, "pool-interest": 0, "pool-quotes": 0, "messages": 0, "posts": 0, "story-phones": 0, "missing-alerts": 0, "blood-requests": 0, "home-bookings": 0, "claims": 0, "removed-people": 0, "vote-marks": 0, "activity-log": 0}
    assert [r.voter_hash for r in _all(db, ShopPositionTip)] == ["fresh"]
    assert [r.key_hash for r in _all(db, PinLink)] == ["a" * 64]
    assert retention.run(db) == {"im-here": 0, "pin-links": 0, "apartment-checks": 0, "closed-reports": 0, "area-requests": 0, "outage-answers": 0, "local-issues": 0, "enquiries": 0, "shop-reservations": 0, "stock-price-alerts": 0, "invites": 0, "neighbour-needs": 0, "pool-interest": 0, "pool-quotes": 0, "messages": 0, "posts": 0, "story-phones": 0, "missing-alerts": 0, "blood-requests": 0, "home-bookings": 0, "claims": 0, "removed-people": 0, "vote-marks": 0, "activity-log": 0}  # nothing left to do
    assert retention.last_run["deleted"] == {"im-here": 0, "pin-links": 0, "apartment-checks": 0, "closed-reports": 0, "area-requests": 0, "outage-answers": 0, "local-issues": 0, "enquiries": 0, "shop-reservations": 0, "stock-price-alerts": 0, "invites": 0, "neighbour-needs": 0, "pool-interest": 0, "pool-quotes": 0, "messages": 0, "posts": 0, "story-phones": 0, "missing-alerts": 0, "blood-requests": 0, "home-bookings": 0, "claims": 0, "removed-people": 0, "vote-marks": 0, "activity-log": 0}


def test_apartment_answers_go_once_decided_or_after_a_year(db):
    today = svc.local_today()
    with locations.using(BLR):
        places = [AreaPlace(ref_id=f"test-{k}", area="kodigehalli", list="places", name=f"Test {k}", category="apartments",
                            type="apartment", locality="", band=500, check=True, decided=decided)
                  for k, decided in (("waiting", None), ("confirmed", "confirmed"), ("hidden", "hidden"))]
        db.add_all(places)
        db.flush()
        waiting, confirmed, hidden = places

        def vote(place, voter, days_ago=0):
            db.add(AreaPlaceCheck(area_place_id=place.id, answer="yes", voter_hash=voter, ip_hash="n" + voter,
                                  day=today - timedelta(days=days_ago)))

        vote(waiting, "recent", 10)
        vote(waiting, "stale", retention.VOTE_DAYS + 1)
        vote(confirmed, "c1")
        vote(confirmed, "c2")
        vote(hidden, "h1")
        db.commit()
    assert retention.run(db)["apartment-checks"] == 4
    assert [r.voter_hash for r in _all(db, AreaPlaceCheck)] == ["recent"]
    ap = AreaPlace.__table__
    assert db.scalar(select(ap.c.decided).where(ap.c.ref_id == "test-confirmed")) == "confirmed"  # the place stays


def test_privacy_page_lists_the_rules(client):
    got = client.get("/api/privacy/retention").json()
    assert [r["key"] for r in got["rules"]] == ["im-here", "pin-links", "apartment-checks", "closed-reports", "area-requests", "outage-answers", "local-issues", "enquiries", "shop-reservations", "stock-price-alerts", "invites", "neighbour-needs", "pool-interest", "pool-quotes",
                                               "messages", "posts", "story-phones", "missing-alerts", "blood-requests", "home-bookings", "claims", "removed-people", "vote-marks", "activity-log"]
    tip = got["rules"][0]
    assert tip["days"] == 30 and "11 m" in tip["what_en"] and "Deleted as soon as it has been used" in tip["why_en"]
    assert tip["what_kn"] and tip["why_kn"] and tip["what_te"] and tip["why_te"] and got["runs_every_hours"] == 6


def test_resident_readings_are_rounded_and_deleted_once_they_agree(client, db, monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)
    ref = "ChIJHzz7gF8RrjsRWqB2fPIMgJo"

    def tip(n, lat):
        return client.post(f"/api/local-positions/{ref}", json={"device": f"phone-{n:04d}", "lat": lat, "lon": 77.730423, "accuracy": 12},
                           headers={"X-Location": BLR, "X-Forwarded-For": f"10.0.0.{n}"}).json()

    assert tip(1, 13.004912)["saved"] is False
    with locations.using(BLR):
        (row,) = db.scalars(select(ShopPositionTip)).all()
        assert (row.lat, row.lon) == (13.0049, 77.7304)  # about 11 m, not the phone's full precision
    assert tip(2, 13.004951)["saved"] is True
    assert _all(db, ShopPositionTip) == []  # used, so deleted at once
