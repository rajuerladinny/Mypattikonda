"""The evening game reminder: only where a game is on, once a day, after 6:30 pm, with real numbers."""

from datetime import datetime

from app import game_reminder, locations
from app import services as svc
from app.models import GameResult


def test_reminder(client, db, editor, monkeypatch):
    sent = []
    monkeypatch.setattr("app.push.send_topic", lambda db, topic, title, body, url, tag: sent.append((topic, title, body, url)) or {"sent": 1})
    evening = datetime(2026, 12, 8, 19, 0, tzinfo=svc.local_now().tzinfo)  # a Tuesday
    monkeypatch.setattr(svc, "local_now", lambda: evening)
    monkeypatch.setattr(svc, "local_today", lambda: evening.date())
    with locations.using("pattikonda"):
        assert game_reminder.send_if_due(db) is None and not sent  # no game switched on: nothing
    assert "games" not in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]
    client.put("/api/admin/games", json={"on": True}, headers=editor)
    assert "games" in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]
    with locations.using("pattikonda"):
        for _ in range(4):
            db.add(GameResult(game="padham", day=evening.date(), seconds=40, hints=0))
        db.commit()
        assert game_reminder.send_if_due(db) == {"sent": 1}
        assert game_reminder.send_if_due(db) is None  # once a day
    topic, title, body, url = sent[0]
    assert topic == "games" and url == "/play" and "4 people from Pattikonda" in body["en"]
    monkeypatch.setattr(svc, "local_now", lambda: evening.replace(day=9, hour=17))
    with locations.using("pattikonda"):
        assert game_reminder.send_if_due(db) is None  # before 6:30 pm
