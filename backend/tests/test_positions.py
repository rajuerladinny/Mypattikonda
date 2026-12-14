"""'I'm at this shop': positions for the Kodigehalli local lists from phones standing there."""

import pytest

from app import services as svc

BLR = "bengaluru"
SHOP = "ChIJHzz7gF8RrjsRWqB2fPIMgJo"
AT = (13.00490, 77.73040)


@pytest.fixture
def nets(monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)


def _tip(client, n, lat=AT[0], lon=AT[1], acc=12, town=BLR, net=None, headers=None):
    h = {"X-Forwarded-For": f"10.0.1.{n if net is None else net}", "X-Location": town, **(headers or {})}
    return client.post(f"/api/local-positions/{SHOP}", json={"device": f"phone-{n:04d}", "lat": lat, "lon": lon, "accuracy": acc}, headers=h)


def _saved(client):
    return client.get("/api/local-positions", headers={"X-Location": BLR}).json()


def test_two_phones_on_two_connections_agree(client, nets):
    assert _tip(client, 1).json() == {"saved": False, "by": None, "needed": 1}
    assert _tip(client, 1).json()["saved"] is False  # the same phone twice counts once
    assert _tip(client, 2, net=1).json()["saved"] is False  # a second phone on the same connection is not enough
    assert _saved(client) == {}
    got = _tip(client, 3, lat=AT[0] + 0.0001).json()  # about 11 m away
    assert got["saved"] is True and got["by"] == "residents"
    lat, lon = _saved(client)[SHOP]
    assert abs(lat - (AT[0] + 0.00003)) < 0.0001 and abs(lon - AT[1]) < 0.00001


def test_far_apart_reports_do_not_agree(client, nets):
    _tip(client, 1)
    assert _tip(client, 2, lat=AT[0] + 0.001).json()["saved"] is False  # about 110 m away
    assert _saved(client) == {}


def test_poor_fix_far_away_and_other_towns_are_refused(client, nets):
    assert _tip(client, 1, acc=120).status_code == 422
    assert _tip(client, 1, lat=12.90, lon=77.60).status_code == 422  # central Bengaluru, not Kodigehalli
    assert _tip(client, 1, town="pattikonda").status_code == 404
    assert client.get("/api/local-positions").json() == {}


def test_editor_saves_at_once_residents_cannot_move_it_and_editor_can_remove(client, nets, editor):
    got = _tip(client, 9, headers=editor).json()
    assert got == {"saved": True, "by": "editor", "needed": 0}
    _tip(client, 1, lat=AT[0] + 0.002)
    _tip(client, 2, lat=AT[0] + 0.002)
    assert abs(_saved(client)[SHOP][0] - AT[0]) < 0.00001  # the editor's position stays
    changes = client.get("/api/admin/resident-changes", headers={**editor, "X-Location": BLR}).json()
    assert any(c["kind"] == "position" and c["slug"] == SHOP for c in changes)
    assert client.delete(f"/api/admin/local-positions/{SHOP}", headers={**editor, "X-Location": BLR}).status_code == 200
    assert _saved(client) == {}
