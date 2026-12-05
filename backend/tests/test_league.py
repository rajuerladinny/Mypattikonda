"""The town league: anonymous weekly numbers per town, a shared goal for one town, a league from two."""

from datetime import timedelta

from app import locations
from app import services as svc
from app.models import GameResult, Location
from app.routers import quiz


def _plays(db, slug, n, seconds, day):
    with locations.using(slug):
        for _ in range(n):
            db.add(GameResult(game="padham", day=day, seconds=seconds, hints=0))
        db.commit()


def test_goal_then_league(client, db, editor):
    monday = quiz.week_of(svc.local_today())
    assert client.get("/api/games/league").json() == {"enabled": False}  # no game on
    client.put("/api/admin/games", json={"on": True}, headers=editor)
    _plays(db, "pattikonda", 3, 40, monday)
    _plays(db, "pattikonda", 8, 50, monday - timedelta(days=7))
    d = client.get("/api/games/league").json()
    assert d["enabled"] and d["plays"] == 3 and d["last_plays"] == 8 and d["league"] is None

    # A second town goes live with the game on: still not ranked until it has 5 finishes this week
    db.query(Location).filter_by(slug="gooty").update({"status": "published"})
    db.commit()
    locations.refresh()
    client.put("/api/admin/games", json={"on": True}, headers={**editor, "X-Location": "gooty"})
    _plays(db, "pattikonda", 3, 40, monday)
    _plays(db, "gooty", 4, 20, monday)
    assert client.get("/api/games/league").json()["league"] is None
    _plays(db, "gooty", 3, 20, monday)
    lg = client.get("/api/games/league").json()["league"]
    assert lg["most_played"] == ["gooty", "pattikonda"]  # 7 against 6
    assert lg["sharpest"] == ["gooty", "pattikonda"]  # median 20 s against 40 s
    assert lg["towns"]["pattikonda"]["median_seconds"] == 40 and lg["last_week"] is None
    # Gooty sees the same league, with its own goal
    g = client.get("/api/games/league", headers={"X-Location": "gooty"}).json()
    assert g["here"] == "gooty" and g["plays"] == 7 and g["league"]["most_played"][0] == "gooty"
