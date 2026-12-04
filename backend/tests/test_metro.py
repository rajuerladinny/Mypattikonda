"""Namma Metro planner switch: Bengaluru only, off until an admin compares the stations with BMRCL's map."""

from app import locations
from app.routers.pages import _town_pages

BLR = {"X-Location": "bengaluru"}


def test_off_until_an_admin_compares_it(client, db, editor, writer):
    r = client.get("/api/metro", headers=BLR).json()
    assert r == {"available": True, "enabled": False, "on_since": None, "official": "https://english.bmrc.co.in/"}
    assert client.get("/api/sections", headers=BLR).json()["metro"] == 0
    assert client.get("/api/admin/metro", headers=writer).json()["available"] is False  # editors can look (their own town)
    assert client.put("/api/admin/metro", json={"on": True}, headers={**BLR, **writer}).status_code == 403  # another town's editor
    assert client.put("/api/admin/metro", json={"on": True}, headers={**BLR, **editor}).status_code == 422  # must say what was compared
    r = client.put("/api/admin/metro", json={"on": True, "compared_with": "BMRCL network map, 4 Dec 2026"}, headers={**BLR, **editor})
    assert r.status_code == 200 and r.json()["on"] and r.json()["compared_with"] == "BMRCL network map, 4 Dec 2026"
    assert client.get("/api/metro", headers=BLR).json()["enabled"] is True
    assert client.get("/api/sections", headers=BLR).json()["metro"] == 1
    with locations.using("bengaluru"):
        assert ("/metro", None) in _town_pages(db)
    client.put("/api/admin/metro", json={"on": False}, headers={**BLR, **editor})
    assert client.get("/api/metro", headers=BLR).json()["enabled"] is False


def test_a_new_station_list_hides_the_planner_until_compared_again(client, db, editor):
    import re
    from pathlib import Path

    from app.models import SiteSetting
    from app.routers import metro

    data = (Path(__file__).resolve().parents[2] / "wasm" / "metro" / "src" / "data.rs").read_text()
    assert re.search(r'pub const VERSION: &str = "([^"]+)"', data).group(1) == metro.NETWORK
    # switched on for the list before the Pink Line opened
    with locations.using("bengaluru"):
        db.add(SiteSetting(key=locations.key(metro.KEY), value={"on": True, "compared_with": "BMRCL map, Oct 2026",
                                                               "on_since": "2026-10-01", "network": "2025-08-10"}))
        db.commit()
    assert client.get("/api/metro", headers=BLR).json()["enabled"] is False
    assert client.get("/api/sections", headers=BLR).json()["metro"] == 0
    a = client.get("/api/admin/metro", headers={**BLR, **editor}).json()
    assert a["needs_recheck"] is True and a["on"] is False and a["network"] == metro.NETWORK
    client.put("/api/admin/metro", json={"on": True, "compared_with": "BMRCL map with Pink Line, 4 Dec 2026"}, headers={**BLR, **editor})
    a = client.get("/api/admin/metro", headers={**BLR, **editor}).json()
    assert a["on"] is True and a["needs_recheck"] is False and a["checked_network"] == metro.NETWORK


def test_other_towns_have_no_metro(client, db, editor):
    assert client.get("/api/metro").json()["available"] is False
    assert client.put("/api/admin/metro", json={"on": True, "compared_with": "x"}, headers=editor).status_code == 404
    assert client.get("/api/sections").json()["metro"] == 0
    assert ("/metro", None) not in _town_pages(db)


def test_page_allows_webassembly_only():
    from app.security import content_security_policy

    csp = content_security_policy()
    assert "'wasm-unsafe-eval'" in csp and "'unsafe-eval'" not in csp.replace("'wasm-unsafe-eval'", "")
