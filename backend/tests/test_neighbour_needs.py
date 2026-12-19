from datetime import timedelta

from app import services, retention

BLR = {"X-Location": "bengaluru"}
PATH = "/api/neighbour-needs"


def test_weekly_needs(client, db, monkeypatch):
    def read(radius=1):
        return client.get(PATH, params={"radius": radius}, headers=BLR).json()

    assert client.get(PATH + "?radius=1").status_code == 404
    week = read()["week"]
    data = dict(week=week, token="1"*32, radius=1, category="pharmacies")

    def vote(**kwargs):
        return client.post(PATH, json={**data, **kwargs}, headers=BLR)

    assert vote(radius=2).status_code == 422
    assert vote(category="raw name").status_code == 422
    assert vote(phone="private").status_code == 422
    for token in ("1", "1", "2"):
        assert vote(token=token*32).status_code == 200
    assert read()["needs"] == []
    assert vote(token="3"*32).status_code == 200
    assert read()["needs"] == [{"category": "pharmacies", "count": 3}]
    assert read(3)["needs"] == []
    assert vote(radius=3).status_code == 200
    assert read()["needs"] == []
    assert vote(category=None).status_code == 200
    future = services.local_today() + timedelta(days=7)
    monkeypatch.setattr(services, "local_today", lambda: future)
    assert vote().status_code == 409
    assert read()["week"] != week
    assert retention.run(db, future)["neighbour-needs"] == 2
