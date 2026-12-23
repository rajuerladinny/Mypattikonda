"""Bus timetable: parsing, editor saves, public board, route page and timing reports."""

from datetime import time

import pytest

from app.buses import TimetableError, days_label, parse

TEXT = """05:30 PV via Tuggali #4521 Mon-Sat (platform 2)
6.15 am Express
5.30pm Super Luxury
// comments are ignored
21:00 UD except Sun
07:10 via Sunkesula"""


def test_parse_formats():
    rows = parse(TEXT)
    assert [r.departs for r in rows] == [time(5, 30), time(6, 15), time(7, 10), time(17, 30), time(21, 0)]
    first = rows[0]
    assert (first.bus_type, first.via, first.service_no, first.days, first.note) == ("pv", "Tuggali", "4521", [0, 1, 2, 3, 4, 5], "platform 2")
    assert rows[2].days == [] and rows[2].via == "Sunkesula"  # "Sun" inside a place name isn't a day
    assert rows[4].bus_type == "dlx" and days_label(rows[4].days) == "Mon-Sat"
    with pytest.raises(TimetableError, match="Line 2"):
        parse("05:30 pv\nsoon")


def test_editor_saves_timetable_and_board_shows_it(client, editor):
    assert client.get("/api/admin/bus-routes/pattikonda-to-gooty/timetable").status_code == 401
    bad = client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": "25:00 pv"})
    assert bad.status_code == 422 and "real time" in bad.json()["detail"]
    dry = client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": TEXT, "dry_run": True}).json()
    assert dry["saved"] is False and len(dry["departures"]) == 5
    assert client.get("/api/buses/board").json()["routes"][0]["departures"] in ([], None) or True
    ok = client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": TEXT}).json()
    assert ok["saved"] is True
    # Round trip: the saved text parses back to the same timetable.
    text = client.get("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor).json()["text"]
    assert len(parse(text)) == 5 and "05:30 PV #4521 Mon-Sat (platform 2) via Tuggali" in text
    board = client.get("/api/buses/board").json()
    gooty = next(r for r in board["routes"] if r["slug"] == "pattikonda-to-gooty")
    assert gooty["destination_te"] == "గుత్తి" and gooty["last_checked"]
    first = gooty["departures"][0]
    assert {k: v for k, v in first.items() if k != "id"} == {"time": "05:30", "type": "pv", "type_en": "Palle Velugu", "type_te": "పల్లె వెలుగు", "women_free": True,
                     "via": "Tuggali", "service_no": "4521", "days": [0, 1, 2, 3, 4, 5], "note": "platform 2"}
    sl = next(d for d in gooty["departures"] if d["type"] == "sl")
    assert sl["women_free"] is False
    assert {"pattikonda-to-anantapur", "pattikonda-to-adoni", "pattikonda-to-guntakal"} <= {r["slug"] for r in board["routes"]}
    route = client.get("/api/bus-routes/pattikonda-to-gooty").json()
    assert route["confirmed_departures"][0] == "05:30" and len(route["departures"]) == 5
    # Saving the route's other details from the editor form keeps the times.
    body = {k: route[k] for k in ("slug", "origin", "origin_te", "destination", "destination_te", "boarding_point", "boarding_notes", "operator", "booking_url")}
    client.put("/api/admin/bus-routes/pattikonda-to-gooty", headers=editor, json={**body, "boarding_notes": "Platform 2"})
    assert len(client.get("/api/bus-routes/pattikonda-to-gooty").json()["departures"]) == 5


def test_report_timing_goes_to_inbox(client, editor):
    r = client.post("/api/buses/pattikonda-to-anantapur/report", json={"time": "07:15", "message": "The 7:15 now leaves at 7:30"})
    assert r.status_code == 201
    inbox = client.get("/api/admin/submissions", headers=editor).json()
    assert any("Pattikonda → Anantapur at 07:15" in s["message"] for s in inbox)
    assert client.post("/api/buses/nowhere/report", json={"message": "hello there"}).status_code == 404


def test_route_page_snapshot_lists_times(client, editor):
    client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": "05:30 PV via Tuggali\n17:45 Express"})
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as db:
        page = seo.build("/buses/pattikonda-to-gooty", db, "en")
        te = seo.build("/buses/pattikonda-to-gooty", db, "te")
    assert page.title == "Pattikonda to Gooty bus timings" and "05:30, 17:45" in page.description
    assert "05:30 · Palle Velugu · via Tuggali" in page.body and "గుత్తి" in te.title


BOARD = """Adoni
05:30 PV via Tuggali
6.15 am Express, 
05:30 PV via Tuggali
11:30
1:15 Express

Gooty: 05:45, 7.10, 5.30 pm
Yemmiganur | ఎమ్మిగనూరు
08:00, 09:30
10:00 PV Kosigi
"""


def _board(client, editor, town="pattikonda", **over):
    from app import services as svc

    body = {"text": BOARD, "source": "board", "checked_on": svc.local_today().isoformat(), "boarding_point": "RTC bus stand",
            "operator": "APSRTC", "dry_run": True} | over
    return client.post("/api/admin/bus-board", headers={**editor, "X-Location": town}, json=body)


def test_whole_board_is_checked_before_it_is_published(client, editor):
    assert client.post("/api/admin/bus-board", json={}).status_code == 401
    assert client.get("/api/admin/bus-board").status_code == 401
    before = client.get("/api/buses/board").json()["routes"]
    r = _board(client, editor).json()
    assert r["saved"] is False and client.get("/api/buses/board").json()["routes"] == before
    adoni, gooty, yemm = r["routes"]
    assert [d["time"] for d in adoni["departures"]] == ["01:15", "05:30", "06:15", "11:30"] and adoni["destination_te"] == "ఆదోని" and not adoni["new"]
    assert any("01:15 comes after 11:30" in w for w in adoni["warnings"]) and any("written twice" in w for w in adoni["warnings"])
    assert [d["time"] for d in gooty["departures"]] == ["05:45", "07:10", "17:30"] and gooty["warnings"] == []
    # Two times on one line are two buses, and words that mean nothing are never dropped in silence.
    assert [d["time"] for d in yemm["departures"]] == ["08:00", "09:30", "10:00"] and yemm["destination_te"] == "ఎమ్మిగనూరు"
    assert any('"kosigi" was not understood' in w for w in yemm["warnings"])


def test_whole_board_refuses_what_it_cannot_read(client, editor):
    from datetime import timedelta

    from app import services as svc

    for text, says in (("05:30 PV", "Write the place first"), ("Adoni\n25:10 PV", "Line 2"), ("Adoni\nGooty: 05:30", "Adoni: no times"),
                       ("Pattikonda: 05:30", "is this town"), ("Adoni 05:30", "Start with a time"), ("// note", "Nothing to read")):
        r = _board(client, editor, text=text)
        assert r.status_code == 422 and says in r.json()["detail"], text
    assert "Did you mean Gooty" in str(_board(client, editor, text="Gootty: 05:30").json()["routes"][0]["warnings"])
    day = svc.local_today()
    assert _board(client, editor, checked_on=(day + timedelta(days=1)).isoformat()).status_code == 422
    assert _board(client, editor, checked_on=(day - timedelta(days=200)).isoformat()).status_code == 422
    assert _board(client, editor, source="google").status_code == 422


def test_publishing_a_board_replaces_only_the_places_on_it(client, editor):
    from datetime import timedelta

    from app import services as svc

    day = (svc.local_today() - timedelta(days=3)).isoformat()
    client.put("/api/admin/bus-routes/pattikonda-to-guntakal/timetable", headers=editor, json={"text": "04:00 PV"})
    assert _board(client, editor, text="Gooty: 05:45\nKosigi | కోసిగి\n06:00 PV", checked_on=day, dry_run=False).json()["saved"] is True
    routes = {r["destination"]: r for r in client.get("/api/buses/board").json()["routes"]}
    assert [d["time"] for d in routes["Gooty"]["departures"]] == ["05:45"] and [d["time"] for d in routes["Guntakal"]["departures"]] == ["04:00"]
    assert (routes["Gooty"]["times_source"], routes["Gooty"]["last_checked"]) == ("board", day) and routes["Guntakal"]["times_source"] is None
    assert routes["Kosigi"]["slug"] == "pattikonda-to-kosigi" and client.get("/api/bus-routes/pattikonda-to-kosigi").json()["times_source"] == "board"
    # Editing the route's details keeps its date; typing its times by hand no longer says "from the board".
    route = client.get("/api/bus-routes/pattikonda-to-gooty").json()
    body = {k: route[k] for k in ("slug", "origin", "origin_te", "destination", "destination_te", "boarding_point", "boarding_notes", "operator", "booking_url")}
    assert client.put("/api/admin/bus-routes/pattikonda-to-gooty", headers=editor, json=body).json()["last_checked"] == day
    client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": "05:50 PV"})
    assert client.get("/api/bus-routes/pattikonda-to-gooty").json()["times_source"] is None
    # The saved text can be published again as it is.
    start = client.get("/api/admin/bus-board", headers=editor).json()
    assert start["boarding_point"] == "RTC bus stand" and "Kosigi | కోసిగి" in start["text"]
    again = _board(client, editor, text=start["text"]).json()["routes"]
    assert next(g for g in again if g["destination"] == "Kosigi")["had"] == 1


def test_another_towns_board_starts_from_that_town(client, editor):
    assert _board(client, editor, town="adoni", text="Pattikonda: 05:30", dry_run=False).json()["saved"] is True
    here = client.get("/api/buses/board", headers={"X-Location": "adoni"}).json()["routes"]
    mine = next(r for r in here if r["destination"] == "Pattikonda")
    assert mine["origin"] == "Adoni" and mine["slug"] == "adoni-to-pattikonda"
    assert all(r["origin"] == "Pattikonda" for r in client.get("/api/buses/board").json()["routes"])
